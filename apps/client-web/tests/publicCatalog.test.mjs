import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPublicCatalog } from '../src/publicCatalog.mjs';

function client(...pages) {
  let page = 0;
  return { rpc(name) {
    assert.equal(name, 'storefront_products');
    return {
      order(column) { assert.equal(column, 'product_id'); return this; },
      range(start, end) { assert.deepEqual([start,end], [page * 200, page * 200 + 199]); return this; },
      async abortSignal() { return pages[page++]; },
    };
  } };
}
const product = { product_id: 'p1', product_name: 'Polera', category: 'Poleras',
  description: null, image_path: 'polera.jpg', min_quantity: 1, max_quantity: null, allows_customization: true };

test('una prenda publicada conserva su foto aunque todavía no tenga variantes', async () => {
  const [card] = await loadPublicCatalog(client({ data: [{ ...product, variants: [] }] }));
  assert.equal(card.name, 'Polera');
  assert.equal(card.image_path, 'polera.jpg');
  assert.deepEqual(card.variants, []);
});

test('las variantes conservan el identificador y el precio para cotizar', async () => {
  const variant = { variant_id: 'v1', size: 'M', color: 'Azul', base_price: '42.50' };
  const [card] = await loadPublicCatalog(client({ data: [{ ...product, variants: [variant] }] }));
  assert.deepEqual(card.variants[0], { ...product, ...variant, base_price: 42.5 });
});

test('pagina los productos y propaga un fallo de red sin entregar resultados parciales', async () => {
  const page = { data: Array.from({ length: 200 }, (_, i) => ({ ...product, product_id: String(i), variants: [] })) };
  assert.equal((await loadPublicCatalog(client(page, { data: [] }))).length, 200);
  await assert.rejects(loadPublicCatalog(client(page, { error: { code: '' } })), /conectar/);
});

test('distingue un catálogo vacío de una función ausente', async () => {
  assert.deepEqual(await loadPublicCatalog(client({ data: [] })), []);
  await assert.rejects(loadPublicCatalog(client({ error: { code: 'PGRST202' } })), /disponible/);
});
