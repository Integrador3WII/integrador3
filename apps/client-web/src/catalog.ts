import { portalDb } from '@textilflow/shared/portal';

export type Variant = {
  variant_id: string; product_name: string; description: string | null; category: string;
  color: string; size: string; base_price: number; min_quantity: number;
  max_quantity: number | null; allows_customization: boolean; image_path?: string | null;
};

type PublicVariant = {
  id: string; color_name: string; size_code: string; base_price: number;
  products: {
    name: string; description: string | null; min_order_quantity: number; max_order_quantity: number | null;
    allows_customization: boolean; image_path: string | null;
    categories: { name: string };
  };
};

export async function loadCatalog(): Promise<Variant[]> {
  if (!portalDb) throw new Error('El catálogo está temporalmente fuera de servicio.');
  const current = await portalDb.rpc('customer_catalog');
  if (!current.error) return current.data as Variant[];
  if (current.error.code !== 'PGRST202') throw new Error('No se pudo consultar el catálogo. Inténtalo nuevamente.');

  // Support the existing public catalog while the portal migration is pending.
  const variants: Variant[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await portalDb.from('product_variants')
      .select('id,color_name,size_code,base_price,products!inner(name,description,min_order_quantity,max_order_quantity,allows_customization,image_path,categories!inner(name))')
      .eq('status', 'active').eq('products.status', 'active').eq('products.categories.is_active', true)
      .order('id').range(offset, offset + 199);
    if (error) throw new Error('No se pudo consultar el catálogo. Inténtalo nuevamente.');
    for (const row of (data ?? []) as unknown as PublicVariant[]) {
      variants.push({
        variant_id: row.id, product_name: row.products.name, description: row.products.description,
        category: row.products.categories.name, color: row.color_name, size: row.size_code,
        base_price: row.base_price, min_quantity: row.products.min_order_quantity,
        max_quantity: row.products.max_order_quantity, allows_customization: row.products.allows_customization,
        image_path: row.products.image_path,
      });
    }
    if (!data || data.length < 200) return variants;
  }
}
