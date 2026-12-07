import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { installWorkflowDatabase } from './fixtures/workflow-database.mjs';

const db = new PGlite();
const admin = randomUUID();
const customer = randomUUID();
const operator = randomUUID();
const day = '2026-12-05';
let order;

before(async () => {
  await installWorkflowDatabase(db);
  await db.query('insert into auth.users values ($1),($2),($3)', [admin, customer, operator]);
  await db.query(`insert into profiles (id,role,is_active)
    values ($1,'admin',true),($2,'customer',true),($3,'operator',true)`, [admin, customer, operator]);
  const { rows } = await db.query(`insert into orders (customer_id,status,created_at,delivered_at,subtotal,total)
    values ($1,'delivered','2026-12-05 04:00Z','2026-12-05 04:00Z',100,100),
      ($1,'delivered','2026-12-04 08:00Z','2026-12-06 03:59:59Z',200,200),
      ($1,'delivered','2026-12-05 03:59Z','2026-12-06 04:00Z',300,300),
      ($1,'confirmed','2026-12-05 04:00Z',null,500,500)
    returning id`, [customer]);
  order = rows[0].id;
});

after(async () => db.close());

async function identity(id, role = 'authenticated') {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec(role === 'anon' ? 'set role anon' : 'set role authenticated');
}

const overview = () => db.query('select admin_report_overview($1,$1) as report', [day]).then(result => result.rows[0].report);
const cost = (amount, expected = null) => db.query('select admin_record_order_cost($1,$2,$3)', [order, amount, expected]);
const movements = kind => db.query('select admin_report_movements($1,$1,$2) as report', [day, kind]).then(result => result.rows[0].report);

test('uses Bolivia dates and distinguishes when orders were created from when they were delivered', async () => {
  await identity(admin);
  const report = await overview();
  assert.deepEqual(report.orders, { confirmed: 1, delivered: 1 });
  assert.equal(report.delivered, 2);
  assert.equal(report.delivered_total, 300);
  assert.equal(report.costed, 0);
  assert.equal(report.estimated_margin, null);
  assert.deepEqual(await movements('materials'), { total: 0, types: {}, rows: [] });
  await assert.rejects(movements('invalid'), { code: '22023' });
});

test('records explicit zero, excludes pending costs and protects against stale writes', async () => {
  await identity(admin);
  await assert.rejects(cost(-1), { code: '22023' });
  await assert.rejects(cost(1.234), { code: '22023' });
  await cost(0);
  const withZero = await overview();
  assert.equal(withZero.costed, 1);
  assert.equal(withZero.estimated_margin, 100);
  await assert.rejects(cost(15), { code: '40001' });
  await cost(125.50, withZero.rows.find(row => row.id === order).cost_updated_at);
  const report = await overview();
  assert.equal(report.costed_total, 100);
  assert.equal(report.direct_costs, 125.50);
  assert.equal(report.estimated_margin, -25.50);
});

test('limits reads and writes to active administrators and blocks direct cost-table reads', async () => {
  await identity(admin);
  await assert.rejects(db.query('select * from private.order_direct_costs'), { code: '42501' });
  for (const id of [customer, operator]) {
    await identity(id);
    await assert.rejects(overview(), { code: '42501' });
    await assert.rejects(movements('stock'), { code: '42501' });
    await assert.rejects(cost(0), { code: '42501' });
  }
  await identity(admin, 'anon');
  await assert.rejects(overview(), { code: '42501' });
});
