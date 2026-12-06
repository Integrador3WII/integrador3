import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';
import { installWorkflowDatabase } from '../../supabase/tests/fixtures/workflow-database.mjs';

const customer = '00000000-0000-4000-8000-000000000001';
const operator = '00000000-0000-4000-8000-000000000002';
const operations = {
  '/catalogo': {
    user: '', sql: 'select * from storefront_products() limit 50',
    validate: rows => Array.isArray(rows) && rows.length === 50 && typeof rows[0].product_id === 'string',
  },
  '/actividad': {
    user: customer, sql: 'select customer_activity(20,0) as activity',
    validate: rows => rows[0]?.activity?.orders?.length === 20 && rows[0].activity.quotes.length === 20,
  },
  '/taller': {
    user: operator, sql: 'select staff_work_orders(0) as queue',
    validate: rows => rows[0]?.queue?.length === 20 && typeof rows[0].queue[0].order_number === 'string',
  },
};

export function validResponse(path, body) {
  return operations[path].validate(body);
}

async function seed(db, size) {
  await db.query('insert into auth.users values ($1),($2)', [customer, operator]);
  await db.query("insert into profiles(id,role,is_active) values($1,'customer',true),($2,'operator',true)", [customer, operator]);
  await db.query("insert into categories(name,slug) values('Prendas de prueba','prendas-qa')");
  await db.query(`insert into products(category_id,name,slug,status)
    select c.id, 'Prenda ' || n, 'prenda-' || n, 'active'
    from categories c cross join generate_series(1,$1::int) n`, [size]);
  await db.exec(`insert into product_variants(product_id,sku,color_name,size_code,base_price,status)
    select id,upper(slug),'Azul','M',70,'active' from products`);
  await db.query(`insert into orders(customer_id,status,subtotal,total,created_at)
    select $1,'confirmed',140,140,now() - n * interval '1 second' from generate_series(1,$2::int) n`, [customer, size]);
  await db.exec(`insert into order_items
    (order_id, product_variant_id, product_name_snapshot, sku_snapshot, color_snapshot, size_snapshot, quantity, unit_price)
    select o.id, v.id, 'Prenda de prueba', v.sku, v.color_name, v.size_code, 2, 70 from orders o
    cross join (select * from product_variants order by id limit 1) v`);
  await db.query('update production_tasks set assigned_to = $1', [operator]);
  await db.query(`insert into quotes(customer_id,status,submitted_at,created_at)
    select $1,'submitted',now(),now() - n * interval '1 second' from generate_series(1,$2::int) n`, [customer, size]);
  await db.exec('analyze products; analyze product_variants; analyze orders; analyze quotes');
}

export async function startLocalApi(size, transport) {
  const db = await PGlite.create();
  try {
    await installWorkflowDatabase(db);
    await seed(db, size);

    async function execute(pathname, fault) {
      const operation = operations[pathname];
      if (pathname === '/actividad' && fault === 'unavailable') return { status: 503, body: { error: 'Fallo simulado' } };
      if (pathname === '/actividad' && fault === 'slow') await delay(150);
      try {
        const rows = await db.transaction(async tx => {
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [operation.user]);
          await tx.exec(operation.user ? 'set local role authenticated' : 'set local role anon');
          return (await tx.query(operation.sql)).rows;
        });
        return { status: 200, body: rows };
      } catch (error) {
        return { status: 500, body: { error: error.code ?? 'Local SQL failed' } };
      }
    }

    if (transport === 'direct') return { request: execute, close: () => db.close() };

    const server = createServer(async (request, response) => {
      const { pathname, searchParams } = new URL(request.url, 'http://127.0.0.1');
      const result = request.method === 'GET' && Object.hasOwn(operations, pathname)
        ? await execute(pathname, searchParams.get('fault'))
        : { status: 404, body: { error: 'Ruta fuera de la prueba' } };
      response.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(result.body));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    return {
      async request(path, fault) {
        const url = new URL(path, origin);
        if (fault) url.searchParams.set('fault', fault);
        const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
        return { status: response.status, body: await response.json() };
      },
      async close() {
        const closed = once(server, 'close');
        server.close();
        server.closeAllConnections();
        await closed;
        await db.close();
      },
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}
