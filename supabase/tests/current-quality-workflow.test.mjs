import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { installWorkflowDatabase } from './fixtures/workflow-database.mjs';

const db = new PGlite();
const [admin, customer, operator, replacement] = Array.from({ length: 4 }, randomUUID);
let orderId, taskId, orderNumber, evidencePath, inspectionId;
const asUser = async id => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]); await db.exec('set role authenticated'); };
before(async () => {
  await installWorkflowDatabase(db, { currentQuality: true });
  await db.query('insert into auth.users(id) values($1),($2),($3),($4)', [admin, customer, operator, replacement]);
  await db.query("insert into profiles(id,full_name,role,is_active) values ($1,'Admin','admin',true),($2,'Cliente','customer',true),($3,'Operador A','operator',true),($4,'Operador B','operator',true)",[admin, customer, operator, replacement]);
  const cat=(await db.query("insert into categories(name,slug) values('QA','quality-qa') returning id")).rows[0].id;
  const product=(await db.query("insert into products(category_id,name,slug,status) values($1,'Polera','quality-qa','active') returning id",[cat])).rows[0].id;
  const variant=(await db.query("insert into product_variants(product_id,sku,color_name,size_code,base_price,status) values($1,'QA-CURRENT','Azul','M',50,'active') returning id",[product])).rows[0].id;
  const order=(await db.query("insert into orders(customer_id,status) values($1,'confirmed') returning id,order_number",[customer])).rows[0];
  orderId=order.id; orderNumber=order.order_number;
  const item=(await db.query("insert into order_items(order_id,product_variant_id,product_name_snapshot,sku_snapshot,color_snapshot,size_snapshot,quantity,unit_price) values($1,$2,'Polera','QA-CURRENT','Azul','M',1,50) returning id",[orderId,variant])).rows[0].id;
  taskId=(await db.query('select id from production_tasks where order_id=$1 and order_item_id=$2',[orderId,item])).rows[0].id;
  evidencePath=`${orderId}/${randomUUID()}.jpg`;
  inspectionId=randomUUID();
});
after(async()=>db.close());

test('asignación y QR solo permiten al operador asignado', async()=>{
  await asUser(admin); await db.query('select admin_assign_production_task($1,$2,$3,null)',[orderId,taskId,operator]);
  await asUser(operator); assert.equal((await db.query('select staff_order_by_number($1) as order_data',[orderNumber])).rows[0].order_data.id,orderId);
  await asUser(replacement); await assert.rejects(db.query('select staff_order_by_number($1)',[orderNumber]));
});
test('reasignación revoca al anterior y permite iniciar la tarea al nuevo operador', async()=>{
  await asUser(admin); await db.query('select admin_assign_production_task($1,$2,$3,$4)',[orderId,taskId,replacement,operator]);
  await asUser(operator); await assert.rejects(db.query("select staff_update_production_task($1,'in_progress')",[taskId]),{code:'42501'});
  await asUser(replacement); await db.query("select staff_update_production_task($1,'in_progress')",[taskId]);
  await db.query("select staff_update_production_task($1,'completed')",[taskId]);
  assert.equal((await db.query('select status from orders where id=$1',[orderId])).rows[0].status,'in_production');
});
test('la inspección exige una fotografía propia y registra estado pendiente', async()=>{
  await asUser(replacement); await assert.rejects(db.query('select submit_quality_inspection($1,$2,$3,$4)',[taskId,inspectionId,'Costuras revisadas',[evidencePath]]));
  await db.exec('reset role'); await db.query("insert into storage.objects(bucket_id,name,owner) values('quality-evidence',$1,$2)",[evidencePath,operator]);
  await asUser(replacement); await assert.rejects(db.query('select submit_quality_inspection($1,$2,$3,$4)',[taskId,inspectionId,'Costuras revisadas',[evidencePath]]));
  await db.exec('reset role'); await db.query("delete from storage.objects where bucket_id='quality-evidence' and name=$1",[evidencePath]);
  await db.exec('reset role'); await db.query("insert into storage.objects(bucket_id,name,owner) values('quality-evidence',$1,$2)",[evidencePath,replacement]);
  await asUser(replacement); await db.query('select submit_quality_inspection($1,$2,$3,$4)',[taskId,inspectionId,'Costuras revisadas',[evidencePath]]);
  await db.query('select submit_quality_inspection($1,$2,$3,$4)',[taskId,inspectionId,'Costuras revisadas',[evidencePath]]);
  await db.exec('reset role'); const row=(await db.query('select result,evidence_paths from quality_checks where id=$1',[inspectionId])).rows[0];
  assert.equal(row.result,'pending'); assert.deepEqual(row.evidence_paths,[evidencePath]);
});
test('el operador no decide calidad y el administrador aprueba una sola vez', async()=>{
  const decision=randomUUID(); await asUser(replacement);
  await assert.rejects(db.query('select admin_review_quality_inspection($1,$2,true,$3)',[inspectionId,decision,'Revisado']),{code:'42501'});
  await asUser(admin); await db.query('select admin_review_quality_inspection($1,$2,true,$3)',[inspectionId,decision,'Revisado']);
  await db.query('select admin_review_quality_inspection($1,$2,true,$3)',[inspectionId,decision,'Revisado']);
  await assert.rejects(db.query('select admin_review_quality_inspection($1,$2,false,$3)',[inspectionId,randomUUID(),'Corregir costuras']));
  await db.exec('reset role'); assert.equal((await db.query('select status from orders where id=$1',[orderId])).rows[0].status,'ready');
  assert.equal((await db.query('select count(*)::int n from quality_checks where id=$1',[decision])).rows[0].n,1);
});
