const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { launchBrowser, serveBuiltPortal } = require('./portal-browser.cjs');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');

(async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const clientUrl = process.env.CLIENT_URL || 'http://127.0.0.1:5178';
    await serveBuiltPortal(context, clientUrl, 'client-web');
    const page = await context.newPage();
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,64,64);
      ctx.fillStyle = '#666666'; ctx.fillRect(16,8,32,48);
      ctx.fillStyle = '#999999'; ctx.fillRect(32,8,16,48);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const variant = { variant_id: randomUUID(), product_name:'Polera del administrador', description:'Prenda publicada', category:'Poleras',
      color:'Gris', size:'M', min_quantity:1, max_quantity:20, base_price:70, allows_customization:true, image_path:'test/polera.png' };
    let profile = { full_name:'Ana Cliente', phone:null, address:null }, submitted = null, registered = false, missingImage = false;
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await context.route('https://textilflow-fixture.supabase.co/**', async route => {
      const req = route.request(), name = new URL(req.url()).pathname.split('/').at(-1);
      if (name === 'polera.png') return route.fulfill({ status:200, contentType:'image/png', body:Buffer.from(png,'base64') });
      if (name === 'foto-ausente.png') return route.fulfill({ status:404, body:'Imagen de prueba ausente' });
      const body = req.postDataJSON(); let data;
      if (name === 'storefront_products') data = [{
        ...variant, product_id: variant.variant_id, variants: [],
        image_path: missingImage ? 'test/foto-ausente.png' : variant.image_path,
      }];
      else if (name === 'signup') {
        assert.equal(body.data.full_name,'Ana Cliente'); registered = true;
        const now = Math.floor(Date.now()/1000), user = {id:randomUUID(),email:body.email,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:body.data};
        const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url');
        data = {user,access_token:`${encode({alg:'HS256'})}.${encode({sub:user.id,exp:now+3600})}.fixture`,refresh_token:'fixture',token_type:'bearer',expires_in:3600};
      } else if (name === 'customer_profile') data = profile;
      else if (name === 'customer_save_profile') {
        assert.equal(body.p_full_name,'Ana Cliente'); assert.equal(body.p_address.city,'La Paz');
        profile = {full_name:body.p_full_name,phone:body.p_phone,address:{...body.p_address,id:randomUUID()}}; data = profile;
      } else if (name === 'customer_request_bulk_quote') {
        assert.equal(body.p_lines[0].design.color,'#e02040');
        assert.equal(body.p_lines[0].design.image_path,variant.image_path);
        assert.equal(body.p_lines[0].design.mask.length,684);
        assert.equal(body.p_delivery_method,'pickup'); assert.equal(body.p_delivery_address_id,null);
        assert.deepEqual(body.p_lines[0].sizes,{M:10,L:5});
        submitted = body; data = body.p_request_id;
      } else if (name === 'customer_activity') {
        data = {quotes:submitted ? [{id:submitted.p_request_id,quote_number:'COT-000123',status:'submitted',total:null,
          items:[{name:variant.product_name,color:variant.color,size:variant.size,quantity:1,customization:submitted.p_lines[0].design}],
          delivery_method:'pickup',history:[{status:'submitted',created_at:'2026-11-14T12:00:00Z'}]}] : [],orders:[],has_more:false};
      } else if (name === 'quote_batches' || name === 'quote_product_requests') data = [];
      else { errors.push(name); return route.fulfill({status:400,json:{message:'Ruta sin fixture'}}); }
      return route.fulfill({status:200,json:data});
    });
    await page.goto(clientUrl);
    await page.getByRole('button',{name:'Catálogo',exact:true}).click();
    const quoteButton = page.getByRole('button', { name: 'Cotizar prenda' });
    const dialog = page.getByRole('dialog', { name: 'Configurar prenda' });
    await quoteButton.focus();
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    await page.keyboard.press('Tab');
    assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'TF-CP-411: el foco permanece dentro del diálogo');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await quoteButton.evaluate(node => node === document.activeElement), 'TF-CP-411: Escape devuelve el foco al botón');
    await quoteButton.click();
    await page.getByLabel('Cantidad talla M',{exact:true}).fill('10');
    await page.getByLabel('Cantidad talla L',{exact:true}).fill('5');
    const canvas = page.locator('dialog canvas');
    await page.getByLabel('Selector de color').fill('#e02040');
    await page.waitForFunction(() => document.querySelector('dialog canvas')?.width === 64);
    await page.waitForFunction(() => {
      const c = document.querySelector('dialog canvas'), d = c.getContext('2d').getImageData(24,24,1,1).data;
      return d[0] > d[1]*2;
    });
    const samples = await canvas.evaluate(c => {
      const ctx=c.getContext('2d'); return [Array.from(ctx.getImageData(0,0,1,1).data),Array.from(ctx.getImageData(24,24,1,1).data),Array.from(ctx.getImageData(40,24,1,1).data)];
    });
    assert.deepEqual(samples[0],[255,255,255,255]); assert.ok(samples[2][0] > samples[1][0], 'Preserves shading');
    await page.getByRole('button',{name:'Comparar con original'}).click();
    assert.ok(await page.locator('dialog .order-image img').isVisible());
    await page.getByRole('button',{name:'Ver personalización'}).click();
    const evidence = join('e2e/artifacts/client-web', process.env.QA_BROWSER || '');
    await mkdir(evidence, { recursive: true });
    await page.screenshot({ path: join(evidence, 'personalizacion-movil.png'), fullPage: true });
    await page.getByRole('button',{name:'Agregar a mi selección'}).click();
    await page.reload();
    await page.getByRole('button',{name:'Mi selección 15'}).click();
    await page.getByRole('button',{name:'Enviar cotización'}).click();
    await page.getByRole('button',{name:'Crear una cuenta'}).click();
    await page.getByLabel('Nombre completo').fill('Ana Cliente');
    await page.getByLabel('Correo electrónico').fill('ana@example.test');
    await page.getByLabel('Contraseña',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Registrarme'}).click();
    await page.getByRole('heading',{name:'COT-000123'}).waitFor();
    await page.getByRole('button',{name:'Mi perfil',exact:true}).click();
    await page.getByLabel('Teléfono',{exact:true}).fill('70000000');
    await page.getByLabel('Agregar dirección de entrega').check();
    await page.getByLabel('Destinatario').fill('Ana Cliente');
    await page.getByLabel('Teléfono de entrega').fill('70000000');
    await page.getByLabel('Dirección',{exact:true}).fill('Calle Uno 123');
    await page.getByLabel('Ciudad',{exact:true}).fill('La Paz');
    await page.getByRole('button',{name:'Guardar perfil'}).click();
    await page.getByText('Tu perfil está guardado.').waitFor();
    await page.getByRole('button',{name:'Mis cotizaciones y pedidos'}).click();
    await page.getByRole('heading',{name:'COT-000123'}).waitFor();
    await page.getByText('Ver historial',{exact:true}).click();
    assert.ok(registered); assert.ok(submitted);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
    await page.reload();
    await page.getByRole('button',{name:'Mis cotizaciones y pedidos',exact:true}).click();
    await page.getByRole('heading',{name:'COT-000123'}).waitFor();
    await page.getByRole('img',{name:'Prenda personalizada en #e02040'}).waitFor();
    await page.getByRole('button',{name:'Mi perfil',exact:true}).click();
    await page.getByLabel('Ciudad',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('Ciudad',{exact:true}).inputValue(),'La Paz');
    missingImage = true;
    await page.reload();
    await page.getByRole('button',{name:'Catálogo',exact:true}).click();
    await page.getByRole('button',{name:'Cotizar prenda'}).click();
    await page.getByText('Vista previa no disponible.',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Agregar a mi selección'}).isEnabled(),true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Cliente verificado: color por píxel, fondo, sombras, registro, perfil, entrega y personalización persistida; error de foto y móvil.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
