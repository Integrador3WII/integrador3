import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';

const db = new PGlite();
const admin = randomUUID();
const customer = randomUUID();
const operator = randomUUID();
const inactive = randomUUID();
let variant;

before(async () => {
  await db.exec(await readFile(
    new URL('./fixtures/order-quote-baseline.sql', import.meta.url), 'utf8'
  ));

  await db.exec(await readFile(
    new URL('../migrations/20261101184030_admin_order_quote_workflows.sql', import.meta.url), 'utf8'
  ));

  await db.exec(await readFile(
    new URL('../migrations/20261101185431_admin_inventory_movement_api.sql', import.meta.url), 'utf8'
  ));

  const migrations = new URL('../migrations/', import.meta.url);

  for (const file of (await readdir(migrations)).filter(name =>
    /^(20261102|20261110183[012]00).*\.sql$/.test(name)
  ).sort()) {
    await db.exec(await readFile(new URL(file, migrations), 'utf8'));
  }

  await db.query(
    'insert into auth.users values ($1),($2),($3),($4)',
    [admin, customer, operator, inactive]
  );

  await db.query(
    "insert into profiles(id,role,is_active) values " +
    "($1,'admin',true),($2,'customer',true),($3,'operator',true),($4,'admin',false)",
    [admin, customer, operator, inactive]
  );

  const category = (await db.query(
    "insert into categories(name,slug) values ('QA Materiales','qa-materiales') returning id"
  )).rows[0].id;

  const product = (await db.query(
    "insert into products(category_id,name,slug,status) values ($1,'Producto QA','producto-qa','active') returning id",
    [category]
  )).rows[0].id;

  variant = (await db.query(
    "insert into product_variants(product_id,sku,color_name,size_code,base_price,status) " +
    "values ($1,'QA-MAT-01','Azul','M',50,'active') returning id",
    [product]
  )).rows[0].id;
});

after(async () => {
  await db.close();
});

async function asUser(id = admin) {
  await db.exec('reset role');
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,false)",
    [id]
  );
  await db.exec('set role authenticated');
}

async function createMaterial(code = `MAT-${randomUUID().slice(0, 8)}`) {
  await asUser(admin);
  return (await db.query(
    "select admin_create_material($1,'Tela de prueba','m',0,null) id",
    [code]
  )).rows[0].id;
}

function recipeLine(materialId, quantity = 1, waste = 0) {
  return [{
    material_id: materialId,
    quantity_per_unit: quantity,
    waste_percent: waste
  }];
}

test('normalizes material code and name when creating a material', async () => {
  await asUser();
  const id = (await db.query(
    "select admin_create_material('  mat-normal  ','  Tela normal  ','m',5,null) id"
  )).rows[0].id;

  const material = (await db.query(
    'select code,name,reorder_point from materials where id=$1',
    [id]
  )).rows[0];

  assert.equal(material.code, 'MAT-NORMAL');
  assert.equal(material.name, 'Tela normal');
  assert.equal(Number(material.reorder_point), 5);
});

test('rejects invalid material codes, names and units', async () => {
  await asUser();

  for (const code of ['A B', 'MAT@01', 'X']) {
    await assert.rejects(
      db.query(
        "select admin_create_material($1,'Tela válida','m',0,null)",
        [code]
      ),
      { code: '23514' }
    );
  }

  await assert.rejects(
    db.query("select admin_create_material('MAT-NAME','A','m',0,null)"),
    { code: '23514' }
  );

  await assert.rejects(
    db.query("select admin_create_material('MAT-UNIT','Tela válida','box',0,null)"),
    { code: '23514' }
  );

  await assert.rejects(
    db.query("select admin_create_material('MAT-POINT','Tela válida','m',-1,null)"),
    { code: '23514' }
  );
});

test('only active administrators can create materials', async () => {
  for (const actor of [customer, operator, inactive]) {
    await asUser(actor);

    await assert.rejects(
      db.query(
        "select admin_create_material('MAT-DENIED','Tela denegada','m',0,null)"
      ),
      { code: '42501' }
    );
  }
});

test('rejects invalid material receipts without changing balances', async () => {
  const material = await createMaterial();
  const operation = randomUUID();

  await asUser();

  const receive = (id, op, quantity, reason) => db.query(
    'select admin_receive_material($1,$2,$3,$4)',
    [id, op, quantity, reason]
  );

  await assert.rejects(
    receive(material, null, 5, 'Compra válida'),
    { code: '22023' }
  );

  for (const quantity of [0, -1, 1000001]) {
    await assert.rejects(
      receive(material, randomUUID(), quantity, 'Compra válida'),
      { code: '22023' }
    );
  }

  for (const reason of ['', 'abc', '    ']) {
    await assert.rejects(
      receive(material, randomUUID(), 5, reason),
      { code: '22023' }
    );
  }

  const balance = (await db.query(
    'select quantity_on_hand from materials where id=$1',
    [material]
  )).rows[0];

  assert.equal(Number(balance.quantity_on_hand), 0);

  await receive(material, operation, 5, 'Compra válida');

  await assert.rejects(
    receive(material, operation, 6, 'Compra diferente'),
    { code: '22023' }
  );

  assert.equal(
    Number((await db.query(
      'select quantity_on_hand from materials where id=$1',
      [material]
    )).rows[0].quantity_on_hand),
    5
  );
});

test('rejects receipts for inactive materials', async () => {
  const material = await createMaterial();

  await db.exec('reset role');
  await db.query(
    'update materials set is_active=false where id=$1',
    [material]
  );

  await asUser();

  await assert.rejects(
    db.query(
      "select admin_receive_material($1,$2,5,'Compra válida')",
      [material, randomUUID()]
    ),
    { code: '22023' }
  );
});

test('rejects recipes with empty, oversized or invalid lines', async () => {
  const material = await createMaterial();
  await asUser();

  const save = lines => db.query(
    'select admin_save_recipe($1,$2)',
    [variant, JSON.stringify(lines)]
  );

  await assert.rejects(save([]), { code: '22023' });

  await assert.rejects(
    save(Array.from({ length: 51 }, () => recipeLine(material)[0])),
    { code: '22023' }
  );

  await assert.rejects(
    save(recipeLine(material, 0)),
    { code: '22023' }
  );

  await assert.rejects(
    save(recipeLine(material, 1, -1)),
    { code: '22023' }
  );

  await assert.rejects(
    save(recipeLine(material, 1, 101)),
    { code: '22023' }
  );

  await assert.rejects(
    save(recipeLine(randomUUID())),
    { code: '22023' }
  );
});

test('recipe updates retire the previous version and activate the new one', async () => {
  const material = await createMaterial();
  await asUser();

  const lines = JSON.stringify(recipeLine(material, 1.5, 10));

  const first = (await db.query(
    'select admin_save_recipe($1,$2) id',
    [variant, lines]
  )).rows[0].id;

  const second = (await db.query(
    'select admin_save_recipe($1,$2) id',
    [variant, lines]
  )).rows[0].id;

  assert.notEqual(first, second);

  const recipes = (await db.query(
    'select version,status from product_recipes where product_variant_id=$1 order by version',
    [variant]
  )).rows;

  assert.equal(recipes.length, 2);
  assert.equal(recipes[0].version, 1);
  assert.equal(recipes[0].status, 'retired');
  assert.equal(recipes[1].version, 2);
  assert.equal(recipes[1].status, 'active');
});

test('made-to-order requires an active recipe and rejects invalid modes', async () => {
  await asUser();

  const isolatedVariant = (await db.query(
    "insert into product_variants(product_id,sku,color_name,size_code,base_price,status) " +
    "select product_id,$2,'Rojo','L',50,'active' from product_variants where id=$1 returning id",
    [variant, `QA-ISOLATED-${randomUUID().slice(0, 8)}`]
  )).rows[0].id;

  await assert.rejects(
    db.query(
      "select admin_set_variant_fulfillment($1,'made_to_order')",
      [isolatedVariant]
    ),
    { code: '22023' }
  );

  await assert.rejects(
    db.query(
      "select admin_set_variant_fulfillment($1,'invalid')",
      [isolatedVariant]
    ),
    { code: '22023' }
  );

  const material = await createMaterial();

  await db.query(
    'select admin_save_recipe($1,$2)',
    [isolatedVariant, JSON.stringify(recipeLine(material))]
  );

  await db.query(
    "select admin_set_variant_fulfillment($1,'made_to_order')",
    [isolatedVariant]
  );

  assert.equal(
    (await db.query(
      'select fulfillment_mode from product_variants where id=$1',
      [isolatedVariant]
    )).rows[0].fulfillment_mode,
    'made_to_order'
  );
});
test('customers, operators and inactive admins cannot register material receipts', async () => {
  const material = await createMaterial();

  for (const actor of [customer, operator, inactive]) {
    await asUser(actor);

    await assert.rejects(
      db.query(
        "select admin_receive_material($1,$2,5,'Compra válida')",
        [material, randomUUID()]
      ),
      { code: '42501' }
    );
  }
});

