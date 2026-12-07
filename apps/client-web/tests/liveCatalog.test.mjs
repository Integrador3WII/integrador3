import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import { loadEnv } from 'vite';
import { loadPublicCatalog } from '../src/publicCatalog.mjs';

const clientDirectory = fileURLToPath(new URL('../', import.meta.url));
const env = loadEnv('development', clientDirectory, 'VITE_');
const browserUrl = process.env.TEXTILFLOW_CLIENT_URL ?? 'http://localhost:5175/';

test('Supabase entrega productos cargados y la tienda los muestra sin iniciar sesión', { timeout: 60000 }, async () => {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  assert.ok(url && key, 'Configura la URL y la clave pública en apps/client-web/.env.local.');
  assert.ok(!key.startsWith('sb_secret_'), 'Usa una clave pública del proyecto.');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const catalog = await loadPublicCatalog(db, AbortSignal.timeout(15000));
  assert.ok(catalog.length, 'El catálogo público no contiene productos publicados.');
  const expectedName = process.env.TEXTILFLOW_EXPECTED_PRODUCT ?? catalog[0].name;
  const expected = catalog.find(p => p.name === expectedName);
  assert.ok(expected, 'La API pública no devolvió el producto esperado.');
  console.log('Producto publicado:', expected.name, 'Variantes:', expected.variants.length);

  const browser = await chromium.launch({ channel: process.env.TEXTILFLOW_BROWSER ?? 'msedge' });
  try {
    const page = await browser.newPage();
    await page.goto(browserUrl);
    await page.getByRole('heading', { name: 'Prendas para tu equipo y tu marca.' }).waitFor();
    await page.getByRole('navigation').getByRole('button', { name: 'Contacto' }).click();
    await page.getByRole('heading', { name: 'Hablemos de tu pedido' }).waitFor();
    await page.getByRole('navigation').getByRole('button', { name: 'Catálogo' }).click();
    const product = page.locator('.client-product').filter({
      has: page.getByRole('heading', { name: expectedName, exact: true }),
    }).first();
    await product.waitFor({ state: 'visible', timeout: 15000 });
    await product.getByRole('button', { name: 'Cotizar prenda' }).click();
    const dialog = page.getByRole('dialog', { name: 'Configurar prenda' });
    await dialog.getByRole('spinbutton', { name: 'Cantidad talla M', exact:true }).fill(String(expected.min_quantity));
    await dialog.getByLabel('Selector de color').fill('#284a69');
    await dialog.getByRole('button',{name:'Agregar a mi selección'}).click();
    await page.getByLabel('Detalles de personalización').fill('Bordado en el pecho');
    await page.reload();
    assert.equal(await page.getByLabel('Detalles de personalización').inputValue(),'Bordado en el pecho');
    await page.getByRole('button',{name:'Enviar cotización'}).click();
    await page.getByRole('button',{name:'Crear una cuenta',exact:true}).click();
    await page.getByRole('heading', { name: 'Crear cuenta', exact: true }).waitFor();
  } finally {
    await browser.close();
  }
});
