import { once } from 'node:events';
import { createServer } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { installWorkflowDatabase } from '../../supabase/tests/fixtures/workflow-database.mjs';
import { fixtureIds, fixtureTokens } from './scenarios.mjs';

const host = '127.0.0.1';
const identities = new Map(Object.entries(fixtureTokens).map(([name, token]) => [token, fixtureIds[name]]));
const rpcs = {
  storefront_products: async tx => (await tx.query('select * from public.storefront_products() order by product_id')).rows,
  customer_activity: async tx => (await tx.query('select public.customer_activity(20, 0) as result')).rows[0].result,
  staff_work_orders: async tx => (await tx.query('select public.staff_work_orders(0) as result')).rows[0].result,
  customer_request_bulk_quote: async (tx, request) => {
    const { p_request_id, p_lines, p_notes, p_delivery_method, p_delivery_address_id } = request;
    const { rows } = await tx.query(
      'select public.customer_request_bulk_quote($1, $2::jsonb, $3, $4, $5) as result',
      [p_request_id, JSON.stringify(p_lines), p_notes, p_delivery_method, p_delivery_address_id],
    );
    return rows[0].result;
  },
};

async function installFixture(db) {
  await installWorkflowDatabase(db);
  const { buyer, otherBuyer, operator, product, draft, buyerQuote, otherQuote, order } = fixtureIds;
  await db.query('insert into auth.users values ($1), ($2), ($3)', [buyer, otherBuyer, operator]);
  await db.query(
    "insert into profiles (id, role, is_active) values ($1, 'customer', true), ($2, 'customer', true), ($3, 'operator', true)",
    [buyer, otherBuyer, operator],
  );
  const { rows: [category] } = await db.query("insert into categories (name, slug) values ('Ropa QA', 'ropa-qa') returning id");
  await db.query(
    `insert into products (id, category_id, name, slug, status)
     values ($1, $3, 'Polera pública', 'polera-qa', 'active'), ($2, $3, 'Borrador QA', 'borrador-qa', 'draft')`,
    [product, draft, category.id],
  );
  await db.query(
    "insert into product_variants (product_id, sku, color_name, size_code, base_price, status) values ($1, 'QA-M', 'Azul', 'M', 45, 'active')",
    [product],
  );
  await db.query(
    "insert into quotes (id, customer_id, status, submitted_at) values ($1, $2, 'submitted', now()), ($3, $4, 'submitted', now())",
    [buyerQuote, buyer, otherQuote, otherBuyer],
  );
  await db.query(
    "insert into orders (id, customer_id, status, subtotal, total) values ($1, $2, 'confirmed', 90, 90)",
    [order, buyer],
  );
  await db.query(`insert into order_items
    (order_id, product_variant_id, product_name_snapshot, sku_snapshot, color_snapshot, size_snapshot, quantity, unit_price)
    select $1, id, 'Polera pública', sku, color_name, size_code, 2, 45
    from product_variants where product_id = $2`, [order, product]);
  await db.query('update production_tasks set assigned_to = $1 where order_id = $2', [operator, order]);
}

export async function createContractFixture() {
  const db = await PGlite.create();
  try {
    await installFixture(db);
  } catch (error) {
    await db.close();
    throw error;
  }
  return {
    async reset() {
      // Only the synthetic quote written by the idempotency test can be removed.
      await db.query('delete from quotes where id = $1', [fixtureIds.request]);
      return null;
    },
    async request({ rpc, token, body = {} }) {
      if (!Object.hasOwn(rpcs, rpc)) return { status: 404, body: { code: 'FIXTURE_ROUTE' } };
      const user = token ? identities.get(token) : null;
      if (token && !user) return { status: 401, body: { code: 'FIXTURE_SESSION' } };
      try {
        const result = await db.transaction(async tx => {
          await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? '']);
          await tx.exec(user ? 'set local role authenticated' : 'set local role anon');
          return rpcs[rpc](tx, body);
        });
        return { status: 200, body: result };
      } catch (error) {
        const status = error.code === '42501' ? (user ? 403 : 401) : error.code === '22023' ? 400 : 500;
        return { status, body: { code: error.code, message: error.message } };
      }
    },
    close: () => db.close(),
  };
}

export async function startContractServer() {
  const fixture = await createContractFixture();
  const server = createServer(async (request, response) => {
    const route = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(request.url);
    let result;
    if (request.method !== 'POST' || !route) {
      result = { status: 404, body: { code: 'FIXTURE_ROUTE' } };
    } else {
      let body;
      try {
        request.setEncoding('utf8');
        let raw = '';
        for await (const chunk of request) {
          raw += chunk;
          if (raw.length > 16_384) throw new Error('Fixture payload exceeded');
        }
        body = JSON.parse(raw || '{}');
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
      } catch {
        response.writeHead(400, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ code: 'FIXTURE_BODY' }));
        return;
      }
      const token = request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
      result = await fixture.request({ rpc: route[1], token, body });
    }
    response.writeHead(result.status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(result.body));
  });
  try {
    server.listen(0, host);
    await once(server, 'listening');
  } catch (error) {
    await fixture.close();
    throw error;
  }
  return {
    origin: `http://${host}:${server.address().port}`,
    reset: fixture.reset,
    async close() {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
      await fixture.close();
    },
  };
}
