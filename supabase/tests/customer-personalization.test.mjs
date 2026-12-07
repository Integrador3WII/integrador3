import { PGlite } from '@electric-sql/pglite';
import { installWorkflowDatabase } from './fixtures/workflow-database.mjs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
const db = new PGlite();
const admin = randomUUID(), customer = randomUUID(), other = randomUUID(), inactive = randomUUID();
let product, variant, category;
const design = { renderer: 1, color: '#123456', image_path: 'catalog/polera.png', width: 2, height: 2, mask: 'Dw==' };
const address = { recipient_name: 'Ana Cliente', phone: '70000000', address_line: 'Calle Uno 123', city: 'La Paz', reference: 'Puerta azul' };
before(async () => {
  await installWorkflowDatabase(db);
  for (const [id, role, active] of [[admin, 'admin', true], [customer, 'customer', true], [other, 'customer', true], [inactive, 'customer', false]]) {
    await db.query('insert into auth.users values ($1)', [id]);
    await db.query('insert into profiles(id,role,is_active) values($1,$2,$3)', [id,role,active]);
  }
  category = (await db.query("insert into categories(name,slug) values('Poleras','poleras') returning id")).rows[0].id;
  product = (await db.query("insert into products(category_id,name,slug,status,image_path) values($1,'Polera','polera','active',$2) returning id", [category, design.image_path])).rows[0].id;
  variant = (await db.query("insert into product_variants(product_id,sku,color_name,size_code,base_price,status) values($1,'POLERA-M','Blanco','M',70,'active') returning id", [product])).rows[0].id;
  await db.query('update inventory set quantity_available=100 where product_variant_id=$1', [variant]);
});
after(() => db.close());
async function asUser(id) {
  await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? '']);
  await db.exec(id ? 'set role authenticated' : 'set role anon');
}
const rpc = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const request = (id, custom = design, delivery = 'pickup', addressId = null, quantity = 2) => rpc('select customer_request_quote($1,$2,$3,$4,$5) id',
  [id, JSON.stringify([{ variant_id: variant, quantity, ...(custom ? { customization: custom } : {}) }]), 'Color para mi prenda', delivery, addressId]);
test('storefront shows a published garment without sizes and excludes drafts and inactive categories', async () => {
  await db.exec('begin');
  try {
    await db.exec('reset role');
    await db.query("update product_variants set status='inactive' where id=$1", [variant]);
    await asUser();
    const row = await rpc('select * from storefront_products()');
    assert.equal(row.product_id, product);
    assert.deepEqual(row.variants, []);
    await db.exec('reset role');
    await db.query("update products set status='draft' where id=$1", [product]);
    await asUser();
    assert.equal((await db.query('select * from storefront_products()')).rows.length, 0);
    await db.exec('reset role');
    await db.query("update products set status='active' where id=$1", [product]);
    await db.query('update categories set is_active=false where id=$1', [category]);
    await asUser();
    assert.equal((await db.query('select * from storefront_products()')).rows.length, 0);
  } finally {
    await db.exec('rollback');
  }
});
test('prepares a make-to-order variant before sending an offer for a new garment', async () => {
  await db.exec('begin');
  async function rejectTransaction(promise, code) {
    await db.exec('savepoint expected_rejection');
    try {
      await assert.rejects(promise(), { code });
    } finally {
      await db.exec('rollback to savepoint expected_rejection; release savepoint expected_rejection');
    }
  }
  try {
    await db.exec('reset role');
    const item = await rpc("insert into products(category_id,name,slug,status) values($1,'A medida','a-medida','active') returning id", [category]);
    const id = randomUUID();
    const args = [id, item.id, 2, 'M', 'Negro', 'Bordado', 'pickup', null];
    const submit = 'select customer_request_product_quote($1,$2,$3,$4,$5,$6,$7,$8) id';
    const offer = "select admin_send_product_quote($1,'M','Negro',75,0,0,current_date+7)";
    await asUser();
    await rejectTransaction(() => rpc(submit, args), '42501');
    await asUser(customer);
    assert.equal((await rpc(submit, args)).id, id);
    assert.equal((await rpc(submit, args)).id, id);
    await rejectTransaction(() => rpc(submit, [id, item.id, 3, ...args.slice(3)]), '22023');
    assert.equal((await rpc('select product_name from quote_product_requests where quote_id=$1', [id])).product_name, 'A medida');
    await rejectTransaction(() => rpc(offer, [id]), '42501');
    await asUser(other);
    assert.equal((await db.query('select * from quote_product_requests where quote_id=$1', [id])).rows.length, 0);
    await asUser(admin);
    await rejectTransaction(() => rpc(offer, [id]), '22023');
    const prepared = await rpc("select admin_prepare_quote_variant($1,null,'M','Negro',75) result", [id]);
    assert.equal(prepared.result.mode, 'made_to_order');
    const material = await rpc("select admin_create_material('PRUEBA-01','Tela','m') id");
    const preparedVariant = await rpc('select id from product_variants where sku=$1', [prepared.result.sku]);
    await rpc('select admin_save_recipe($1,$2)', [preparedVariant.id, JSON.stringify([{ material_id: material.id, quantity_per_unit: 1 }])]);
    await rejectTransaction(() => rpc(offer, [id]), '22023');
    await rpc("select admin_receive_material($1,$2,20,'Recepción para la oferta')", [material.id, randomUUID()]);
    await rpc(offer, [id]);
    await asUser(customer);
    const quote = (await rpc('select customer_activity() data')).data.quotes.find(q => q.id === id);
    assert.equal(quote.status, 'sent');
    assert.equal(quote.total, 150);
    assert.equal(quote.items[0].name, 'A medida');
    await asUser();
    assert.deepEqual((await rpc('select variants from storefront_products() where product_id=$1', [item.id])).variants, []);
  } finally {
    await db.exec('rollback');
  }
});
test('public catalog reflects admin edits and hides unpublished products', async () => {
  await asUser(); assert.equal((await db.query('select * from customer_catalog()')).rows[0].image_path, design.image_path);
  await db.exec('reset role'); await db.query("update products set name='Polera nueva' where id=$1", [product]);
  await asUser(); assert.equal((await db.query('select * from customer_catalog()')).rows[0].product_name, 'Polera nueva');
  for (const status of ['draft','inactive','archived']) {
    await db.exec('reset role'); await db.query('update products set status=$1 where id=$2', [status, product]);
    await asUser(); assert.equal((await db.query('select * from customer_catalog()')).rows.length, 0);
  }
  await db.exec('reset role'); await db.query("update products set status='active' where id=$1", [product]);
});
test('profiles are scoped to owner; delivery addresses are preserved when changed', async () => {
  for (const id of [undefined, admin, inactive]) {
    await asUser(id); await assert.rejects(rpc('select customer_profile()'), { code: '42501' });
  }
  await asUser(customer);
  const saved = (await rpc('select customer_save_profile($1,$2,$3) data', ['Ana Cliente','70000000',JSON.stringify({...address, customer_id: other, role:'admin'})])).data;
  assert.equal(saved.full_name, 'Ana Cliente'); assert.equal(saved.address.city, 'La Paz');
  const id = randomUUID(); await request(id, null, 'delivery', saved.address.id);
  const updated = (await rpc('select customer_save_profile($1,$2,$3) data', ['Ana Cliente','70000000',JSON.stringify({...address,address_line:'Calle Dos 456'})])).data;
  assert.notEqual(saved.address.id, updated.address.id);
  await asUser(other); assert.equal((await rpc('select customer_profile() data')).data.address, null);
  await assert.rejects(request(randomUUID(),null,'delivery',saved.address.id), { code:'22023' });
  assert.equal((await rpc('select customer_activity() data')).data.quotes.length, 0);
  await db.exec('reset role');
  assert.equal((await rpc('select role from profiles where id=$1',[customer])).role, 'customer');
  assert.equal((await rpc('select address_line from customer_addresses where id=$1',[saved.address.id])).address_line,address.address_line);
});
test('color designs are validated, idempotent, private and survive conversion unchanged', async () => {
  await asUser(customer);
  for (const invalid of [{...design,color:'red'}, {...design,mask:'AA==',width:512}, {...design,image_path:'another.png'}, {...design,width:0}, {...design,renderer:2}])
    await assert.rejects(request(randomUUID(),invalid), { code:'22023' });
  await assert.rejects(request(randomUUID(),design,'pickup',null,1.5), {code:'22023'});
  const id = randomUUID(); await request(id); await request(id);
  await assert.rejects(request(id,{...design,color:'#ffffff'}), {code:'22023'});
  let activity = (await rpc('select customer_activity() data')).data;
  assert.deepEqual(activity.quotes.find(q => q.id === id).items[0].customization, design);
  await asUser(other); await assert.rejects(request(id), {code:'42501'});
  await db.exec('reset role');
  const item = await rpc('select id,design_id from quote_items where quote_id=$1',[id]);
  assert.equal((await rpc('select count(*)::int n from quote_items where quote_id=$1',[id])).n,1);
  await assert.rejects(db.query("update designs set design_data='{}' where id=$1",[item.design_id]), {code:'22023'});
  await asUser(admin);
  await rpc("select admin_send_quote($1,$2,0,0,current_date+7)",[id,JSON.stringify([{id:item.id,unit_price:70}])]);
  await asUser(customer); await rpc('select respond_to_quote($1,true)',[id]);
  await asUser(admin); const order = (await rpc('select convert_quote_to_order($1) id',[id])).id;
  await asUser(customer); activity = (await rpc('select customer_activity() data')).data;
  const received = activity.orders.find(o => o.id === order);
  assert.deepEqual(received.items[0].customization,design); assert.equal(received.total,140);
  assert.ok(received.history.length); assert.ok(!('admin_notes' in received));
  await asUser(other); assert.equal((await rpc('select customer_activity() data')).data.orders.length,0);
});
test('disabled personalization and out-of-range pagination are rejected',async()=>{
  await db.exec('reset role'); await db.query('update products set allows_customization=false where id=$1',[product]);
  await asUser(customer); await assert.rejects(request(randomUUID()),{code:'22023'});
  await request(randomUUID(),null);
  await assert.rejects(rpc('select customer_activity(100,0)'),{code:'22023'});
  const page=(await rpc('select customer_activity(1,0) data')).data;
  assert.equal(page.quotes.length,1); assert.equal(page.has_more,true);
});

test('bulk quote retains size split and color, retries once and prices every size together', async () => {
  const id=randomUUID(), otherProduct=randomUUID();
  await db.exec('reset role');
  await db.query("insert into products(id,category_id,name,slug,status) values($1,$2,'Buzo','buzo','active')",[otherProduct,category]);
  await db.query('update products set allows_customization=true,image_path=$2 where id=$1',[product,design.image_path]);
  const lines=[{product_id:product,sizes:{M:10,L:15},color:design.color,design},
    {product_id:otherProduct,sizes:{TALLER:3},color:null,design:null}];
  const sql="select customer_request_bulk_quote($1,$2,'Bordado','pickup',null) id";
  await asUser(customer);
  assert.equal((await rpc(sql,[id,JSON.stringify(lines)])).id,id);
  assert.equal((await rpc(sql,[id,JSON.stringify(lines)])).id,id);
  await assert.rejects(rpc(sql,[id,JSON.stringify(lines.slice(0,1))]),{code:'22023'});
  await assert.rejects(rpc(sql,[randomUUID(),JSON.stringify([{...lines[0],sizes:{M:-2}}])]),{code:'22023'});
  const saved=await db.query('select sizes from quote_batches where quote_id=$1 order by position',[id]);
  assert.deepEqual(saved.rows.map(b=>b.sizes),lines.map(b=>b.sizes));
  await asUser(other);
  assert.equal((await db.query('select * from quote_batches where quote_id=$1',[id])).rows.length,0);
  const offers = [{ position: 1, requested: 'M', size: 'M', color: '#234567', price: 70 },
    { position: 1, requested: 'L', size: 'L', color: '#234567', price: 75 },
    { position: 2, requested: 'TALLER', size: 'XL', color: 'Gris', quantity: 1, price: 100 },
    { position: 2, requested: 'TALLER', size: 'L', color: 'Gris', quantity: 2, price: 100 }];
  const offer='select admin_send_bulk_offer($1,$2,0,0,current_date+3)';
  await assert.rejects(rpc(offer,[id,JSON.stringify(offers)]),{code:'42501'});
  await asUser(admin);
  await assert.rejects(rpc(offer, [id, JSON.stringify(offers.slice(0, 3))]), /suma por talla/);
  await assert.rejects(rpc(offer, [id, JSON.stringify(offers)]), /receta activa/);
  assert.equal((await rpc('select count(*)::integer as total from quote_items where quote_id=$1', [id])).total, 0);
  const material = await rpc("select admin_create_material('PRUEBA-02','Algodón','m') id");
  await rpc("select admin_receive_material($1,$2,100,'Recepción para el pedido')", [material.id, randomUUID()]);
  for (const line of offers) {
    const { result } = await rpc('select admin_prepare_quote_variant($1,$2,$3,$4,$5) result',
      [id, line.position, line.size, line.color, line.price]);
    const prepared = await rpc('select id from product_variants where sku=$1', [result.sku]);
    await rpc('select admin_save_recipe($1,$2)', [prepared.id, JSON.stringify([{ material_id: material.id, quantity_per_unit: 1 }])]);
  }
  await rpc(offer, [id, JSON.stringify(offers)]);
  await asUser(customer);
  const quote=(await rpc('select customer_activity() data')).data.quotes.find(q=>q.id===id);
  assert.equal(quote.total, 2125);
  assert.equal(quote.items.length, 4);
  assert.equal(quote.status, 'sent');
  assert.ok(quote.items.find(item => item.size === 'M' && item.quantity === 10
    && item.customization.color === '#234567' && item.color === '#234567'));
  assert.ok(quote.items.find(item => item.size === 'XL' && item.quantity === 1 && item.customization === null));
  assert.equal((await rpc('select design from quote_batches where quote_id=$1 and position=1', [id])).design.color, design.color);
});

test('freezes offered attributes, rejects pickup shipping, and links the converted order', async () => {
  await db.exec('reset role');
  const id = randomUUID();
  const initialProduct = await rpc('select name from products where id=$1', [product]);
  await asUser(customer);
  await request(id, null);
  await asUser(admin);
  const item = await rpc('select id from quote_items where quote_id=$1', [id]);
  const send = shipping => rpc("select admin_send_quote($1,$2,5,$3,(now() at time zone 'America/La_Paz')::date + 5)",
    [id, JSON.stringify([{ id: item.id, unit_price: 75 }]), shipping]);
  await assert.rejects(send(12), /recojo en taller/);
  await send(0);
  await db.exec('reset role');
  await rpc("update products set name='Polera editada' where id=$1", [product]);
  const editVariant = () => rpc("update product_variants set sku='SKU-NUEVO',color_name='Rojo',size_code='L' where id=$1", [variant]);
  await assert.rejects(editVariant(), /oferta pendiente/);
  await asUser(customer);
  const sent = (await rpc('select customer_activity() data')).data.quotes.find(quote => quote.id === id);
  assert.deepEqual(sent.items[0], { name: initialProduct.name, size: 'M', color: 'Blanco', quantity: 2, customization: null });
  assert.deepEqual([sent.subtotal, sent.discount_amount, sent.shipping_amount, sent.total], [150, 5, 0, 145]);
  await rpc('select respond_to_quote($1,true)', [id]);
  await asUser(admin);
  const order = await rpc('select convert_quote_to_order($1) id', [id]);
  const saved = await rpc('select product_name_snapshot,sku_snapshot,color_snapshot,size_snapshot from order_items where order_id=$1', [order.id]);
  assert.deepEqual(saved, { product_name_snapshot: initialProduct.name, sku_snapshot: 'POLERA-M', color_snapshot: 'Blanco', size_snapshot: 'M' });
  await editVariant();
  await asUser(customer);
  const converted = (await rpc('select customer_activity() data')).data.quotes.find(quote => quote.id === id);
  assert.deepEqual(converted.items, sent.items);
  assert.equal(converted.order_id, order.id);
  assert.match(converted.order_number, /^ORD-/);
});

test('SCRUM-28 private customer attachments are validated, isolated, and preserved through conversion', async () => {
  await db.exec('reset role');
  const quoteId = randomUUID();
  const fileUuid = randomUUID();
  const validPath = `${customer}/${fileUuid}.png`;
  const otherPath = `${other}/${fileUuid}.png`;

  // Missing storage object is rejected
  await asUser(customer);
  const attachOnly = path => ({ attachment: { path, mime: 'image/png', size: 12345 } });
  await assert.rejects(
    rpc("select customer_request_bulk_quote($1,$2,'Con logo','pickup',null) id", [
      quoteId, JSON.stringify([{ product_id: product, sizes: { M: 2 }, color: null, design: attachOnly(validPath) }]),
    ]),
    /Sube nuevamente/,
  );

  // Wrong owner path, invalid MIME, and >5MB size are rejected
  await assert.rejects(
    rpc("select customer_request_bulk_quote($1,$2,'Con logo','pickup',null) id", [
      quoteId, JSON.stringify([{ product_id: product, sizes: { M: 2 }, color: null, design: attachOnly(otherPath) }]),
    ]),
    /PNG o JPEG/,
  );
  await assert.rejects(
    rpc("select customer_request_bulk_quote($1,$2,'Con logo','pickup',null) id", [
      quoteId, JSON.stringify([{ product_id: product, sizes: { M: 2 }, color: null, design: { attachment: { path: validPath, mime: 'image/svg+xml', size: 100 } } }]),
    ]),
    /PNG o JPEG/,
  );
  await assert.rejects(
    rpc("select customer_request_bulk_quote($1,$2,'Con logo','pickup',null) id", [
      quoteId, JSON.stringify([{ product_id: product, sizes: { M: 2 }, color: null, design: { attachment: { path: validPath, mime: 'image/png', size: 5242881 } } }]),
    ]),
    /5 MB/,
  );

  // Register uploaded object in storage.objects and submit bulk quote
  await db.exec('reset role');
  await db.query("insert into storage.objects(bucket_id, name, owner, user_metadata) values('customer-designs', $1, $2, jsonb_build_object('validated_image', true, 'size', $3::integer, 'mime', 'image/png'))",
    [validPath, customer, 12345]);

  await asUser(customer);
  await rpc("select customer_request_bulk_quote($1,$2,'Con logo','pickup',null) id", [
    quoteId, JSON.stringify([{ product_id: product, sizes: { M: 2 }, color: null, design: attachOnly(validPath) }]),
  ]);

  // Customer B cannot read quote_batches of customer A
  await asUser(other);
  assert.equal((await db.query('select * from quote_batches where quote_id=$1', [quoteId])).rows.length, 0);

  // Admin prepares variant with active recipe, sends offer, and converts to order; attachment survives into order_items.design_data_snapshot
  await asUser(admin);
  const offers = [{ position: 1, requested: 'M', size: 'M', color: 'Blanco', price: 80 }];
  const mat = await rpc("select admin_create_material('MAT-SCRUM28','Tela','m') id");
  await rpc("select admin_receive_material($1,$2,50,'Stock para prueba')", [mat.id, randomUUID()]);
  const { result: prep } = await rpc('select admin_prepare_quote_variant($1,$2,$3,$4,$5) result', [quoteId, 1, 'M', 'Blanco', 80]);
  const prepVar = await rpc('select id from product_variants where sku=$1', [prep.sku]);
  await rpc('select admin_save_recipe($1,$2)', [prepVar.id, JSON.stringify([{ material_id: mat.id, quantity_per_unit: 1 }])]);
  await rpc('select admin_send_bulk_offer($1,$2,0,0,(now() at time zone \'America/La_Paz\')::date + 5)', [quoteId, JSON.stringify(offers)]);

  await asUser(customer);
  await rpc('select respond_to_quote($1,true)', [quoteId]);

  await asUser(admin);
  const order = await rpc('select convert_quote_to_order($1) id', [quoteId]);
  const orderItem = await rpc('select design_data_snapshot from order_items where order_id=$1', [order.id]);
  assert.equal(orderItem.design_data_snapshot.attachment.path, validPath);
});
