export async function loadPublicCatalog(db, signal = new AbortController().signal) {
  const products = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.rpc('storefront_products')
      .order('product_id').range(offset, offset + pageSize - 1).abortSignal(signal);
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42501') {
        throw new Error('El catálogo público no está disponible en este momento.');
      }
      throw new Error('No se pudo conectar con el catálogo. Intenta nuevamente.');
    }
    for (const { variants, ...product } of data) {
      products.push({
        allows_customization: product.allows_customization, key: product.product_id, name: product.product_name, description: product.description,
        category: product.category, image_path: product.image_path,
        min_quantity: product.min_quantity, max_quantity: product.max_quantity,
        variants: variants.map(v => ({ ...product, ...v, base_price: Number(v.base_price) })),
      });
    }
    if (data.length < pageSize) return products;
  }
}
