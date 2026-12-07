// Browser contract checks using intercepted HTTP. SQL integration is tested separately.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { launchBrowser, serveBuiltPortal } = require('./portal-browser.cjs');

const id = randomUUID();
const variant = {
  variant_id: randomUUID(), product_name: 'Polera de algodón', category: 'Básicos',
  color: 'Azul', size: 'M', base_price: 45, min_quantity: 1, max_quantity: 20,
  allows_customization: true,
};
const task = {
  id: randomUUID(), status: 'pending', priority: 3, name: variant.product_name,
  size: variant.size, color: variant.color, quantity: 2, can_update: true,
};
const order = { id, order_number: 'ORD-000042', status: 'confirmed', tasks: [task], latest_quality: null };
const quote = { id: '', quote_number: 'COT-000042', status: 'submitted', total: null, items: [] };
const errors = [];
const jacket = { ...variant, variant_id: randomUUID(), product_name: 'Chaqueta Oliva', category: 'Chaquetas', size: 'L', base_price: 200 };
let attempt = null;
let singleProductCatalog = false;
const uploads = [];
const attachmentPaths = ['fixture/first.png', 'fixture/second.png'];

function session(email) {
  const user = { id: randomUUID(), email, role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} };
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return {
    user, access_token: `${encode({ alg: 'HS256' })}.${encode({ sub: user.id, exp: now + 3600 })}.fixture`,
    refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600,
  };
}

async function login(page, email) {
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

async function fitViewport(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}

(async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const clientUrl = process.env.CLIENT_URL || 'http://127.0.0.1:5175';
    const mobileUrl = process.env.MOBILE_URL || 'http://127.0.0.1:5176';
    await serveBuiltPortal(context, clientUrl, 'client-web');
    await serveBuiltPortal(context, mobileUrl, 'mobile');
    await context.route('https://textilflow-fixture.supabase.co/**', async route => {
      const request = route.request();
      const name = new URL(request.url()).pathname.split('/').at(-1);
      const body = name === 'customer-design-upload' ? null : request.postDataJSON();
      let data = null;
      if (name === 'token') data = session(body.email);
      else if (name === 'customer_profile') data = { full_name: 'Cliente', phone: null, address: null };
      else if (name === 'quote_batches' || name === 'quote_product_requests') data = [];
      else if (name === 'storefront_products') {
        data = (singleProductCatalog ? [variant] : [variant, jacket]).map(v => ({
          ...v, product_id: v.variant_id, variants: [v],
        }));
      }
      else if (name === 'customer-design-upload') {
        uploads.push(request.headers()['x-upload-id']);
        if (uploads.length === 2) return route.fulfill({ status: 503, json: { error: 'No pudimos subir el segundo diseño.' } });
        data = { path: attachmentPaths[uploads.length === 1 ? 0 : 1],
          mime: 'image/png', size: request.postDataBuffer().length };
      } else if (name === 'customer_request_bulk_quote' && body.p_notes === 'Dos diseños') {
        assert.deepEqual(body.p_lines.map(line => line.design.attachment.path), attachmentPaths);
        quote.id = body.p_request_id;
        data = quote.id;
      } else if (name === 'customer_request_bulk_quote') {
        assert.deepEqual(body.p_lines, [{product_id:variant.variant_id,sizes:{M:2},color:null,design:null}]);
        assert.equal(body.p_notes, 'Bordado al frente');
        if (!attempt) {
          attempt = body.p_request_id;
          return route.fulfill({ status: 503, json: { message: 'Fixture temporal' } });
        }
        assert.equal(body.p_request_id, attempt);
        quote.id = body.p_request_id;
        quote.items = [{ name: variant.product_name, color: variant.color, size: variant.size, quantity: 2 }];
        data = quote.id;
      } else if (name === 'customer_activity') data = { quotes: quote.id ? [quote] : [], orders: [] };
      else if (name === 'respond_to_quote') {
        assert.equal(body.p_quote_id, quote.id);
        assert.equal(body.p_approve, true);
        quote.status = 'approved';
      } else if (name === 'customer_order_detail') {
        assert.equal(body.p_order_id, id);
        data = { id, order_number: order.order_number, status: order.status,
          total: quote.total, items: quote.items, history: [] };
      } else if (name === 'staff_work_orders') data = order.status === 'delivered' ? [] : [order];
      else if (name === 'transition_order_status') {
        assert.equal(body.p_order_id, id);
        order.status = body.p_new_status;
      } else if (name === 'staff_update_production_task') {
        assert.equal(body.p_task_id, task.id);
        task.status = body.p_status;
      } else if (name === 'staff_record_quality') {
        assert.equal(body.p_order_id, id);
        if (body.p_result === 'rework') {
          assert.equal(body.p_rework_task_id, task.id);
          assert.equal(body.p_notes, 'Corregir costuras.');
          task.status = 'pending';
          order.status = 'in_production';
          order.latest_quality = { result: 'rework', notes: body.p_notes };
        } else {
          assert.equal(body.p_result, 'approved');
          assert.deepEqual(body.p_checklist, { medidas: true, acabados: true, personalizacion: true });
          order.status = 'ready';
          order.latest_quality = { result: 'approved', notes: null };
        }
      } else {
        errors.push(name);
        return route.fulfill({ status: 400, json: { message: 'Ruta sin fixture' } });
      }
      await route.fulfill({ status: 200, json: data });
    });

    const client = await context.newPage();
    client.on('pageerror', error => errors.push(error.message));
    await client.goto(clientUrl);
    await client.getByRole('button',{name:'Catálogo',exact:true}).click();
    await client.getByRole('heading', { name: variant.product_name, exact: true }).waitFor();
    await client.getByRole('button', { name: 'Chaquetas', exact: true }).click();
    assert.equal(await client.locator('.client-product').count(), 1);
    await client.getByLabel('Talla publicada', { exact: true }).selectOption('M');
    await client.getByText('No encontramos prendas para esta selección.').waitFor();
    await client.getByRole('button', { name: 'Limpiar filtros' }).click();
    await client.getByLabel('Ordenar por').selectOption('high');
    assert.equal(await client.locator('.client-product h3').first().textContent(), jacket.product_name);
    await client.getByLabel('Buscar prendas').fill('algodón');
    assert.equal(await client.locator('.client-product').count(), 1);
    await client.getByRole('button',{name:'Cotizar prenda'}).click();
    await client.getByLabel('Cantidad talla M',{exact:true}).fill('2');
    await client.getByRole('button',{name:'Agregar a mi selección'}).click();
    assert.equal(await client.locator('.client-estimate strong').textContent(),'2');
    await client.getByLabel('Detalles de personalización').fill('Bordado al frente');
    await client.getByRole('button',{name:'Enviar cotización'}).click();
    const firstSubmission = client.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith('/customer_request_bulk_quote'));
    const [firstResponse] = await Promise.all([firstSubmission, login(client, 'cliente@example.test')]);
    assert.equal(firstResponse.status(), 503);
    await client.getByRole('alert').filter({ hasText: 'No se pudo completar' }).waitFor({ timeout: 12000 }).catch(async error => {
      const result = await client.locator('[role="alert"], [role="status"]').allTextContents();
      throw new Error(`La interfaz no mostró el rechazo de la cotización. Mensajes: ${JSON.stringify(result)}.`, { cause: error });
    });
    await client.getByRole('button', { name: 'Enviar cotización' }).click();
    await client.getByRole('heading', { name: 'COT-000042' }).waitFor();
    quote.status = 'sent';
    quote.total = 95.5;
    quote.valid_until = '2000-01-01';
    await client.getByRole('button', { name: 'Actualizar actividad' }).click();
    await client.getByText('Vencida', { exact: true }).waitFor();
    assert.equal(await client.getByRole('button', { name: 'Aprobar oferta' }).count(), 0);
    quote.valid_until = '2099-12-31';
    await client.getByRole('button', { name: 'Actualizar actividad' }).click();
    await client.getByRole('button', { name: 'Aprobar oferta' }).click();
    await client.getByRole('status').filter({ hasText: 'Oferta aprobada.' }).waitFor();
    quote.order_id = id;
    quote.order_number = order.order_number;
    await client.getByRole('button', { name: 'Actualizar actividad' }).click();
    await client.getByRole('button', { name: 'Ver pedido ' + order.order_number }).click();
    const detail = client.getByRole('region', { name: 'Detalle del pedido' });
    await detail.getByRole('heading', { name: order.order_number }).waitFor();
    await detail.getByRole('button', { name: 'Cerrar detalle' }).click();
    await fitViewport(client);

    const staff = await context.newPage();
    staff.on('pageerror', error => errors.push(error.message));
    await staff.goto(mobileUrl);
    await login(staff, 'operador@example.test');
    await staff.getByRole('button', { name: 'Iniciar producción' }).click();
    await staff.getByRole('button', { name: 'Iniciar tarea' }).click();
    await staff.getByRole('button', { name: 'Completar tarea' }).click();
    await staff.getByRole('button', { name: 'Enviar a calidad' }).click();
    await staff.getByLabel('Resultado').selectOption('rework');
    await staff.getByLabel('Observaciones').fill('Corregir costuras.');
    await staff.getByRole('button', { name: 'Registrar control' }).click();
    await staff.getByText(/Corregir costuras/).waitFor();
    await staff.getByRole('button', { name: 'Iniciar tarea' }).click();
    await staff.getByRole('button', { name: 'Completar tarea' }).click();
    await staff.getByRole('button', { name: 'Enviar a calidad' }).click();
    await staff.getByRole('checkbox').first().waitFor();
    for (const checkbox of await staff.getByRole('checkbox').all()) await checkbox.check();
    await staff.getByRole('button', { name: 'Registrar control' }).click();
    await staff.getByRole('button', { name: 'Marcar como entregado' }).click();
    await staff.getByText('No hay pedidos en esta página.').waitFor();
    await fitViewport(staff);
    await client.getByRole('button', { name: 'Ver pedido ' + order.order_number }).click();
    await detail.getByText('Entregado', { exact: true }).waitFor();
    singleProductCatalog = true;
    await client.getByRole('button',{name:'Catálogo',exact:true}).click();
    await client.reload();
    await client.getByRole('heading', { name: variant.product_name, exact: true }).waitFor();
    assert.equal(await client.locator('.client-product').count(), 1);
    const png = await client.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 2; canvas.height = 2;
      canvas.getContext('2d').fillRect(0, 0, 2, 2);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    for (const name of ['logo-a.png', 'logo-b.png']) {
      await client.getByRole('button', { name: 'Cotizar prenda' }).click();
      await client.getByLabel('Cantidad talla M', { exact: true }).fill('2');
      await client.getByLabel(/Adjuntar imagen PNG o JPEG/).setInputFiles({
        name, mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
      });
      await client.getByText(name, { exact: true }).waitFor();
      await client.getByRole('button', { name: 'Agregar a mi selección' }).click();
    }
    await client.getByRole('button', { name: /^Mi selección/ }).click();
    await client.getByLabel('Detalles de personalización').fill('Dos diseños');
    await client.getByRole('button', { name: 'Enviar cotización' }).click();
    await client.getByRole('alert').filter({ hasText: 'No pudimos subir el segundo diseño.' }).waitFor();
    await client.getByRole('button', { name: 'Enviar cotización' }).click();
    await client.getByText('Solicitud enviada al taller.', { exact: false }).waitFor();
    assert.equal(uploads.length, 3);
    assert.equal(uploads[1], uploads[2]);
    assert.notEqual(uploads[0], uploads[1]);
    assert.deepEqual(errors, []);
    console.log('Portales verificados: solicitud, reintento, oferta, tareas, calidad y entrega.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
