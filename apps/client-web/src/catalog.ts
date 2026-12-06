import { portalDb } from '@textilflow/shared/portal';
import { loadPublicCatalog } from './publicCatalog.mjs';

export type Variant = {
  variant_id: string; product_id?: string; product_name: string; description: string | null; category: string;
  color: string; size: string; base_price: number; min_quantity: number;
  max_quantity: number | null; allows_customization: boolean; image_path?: string | null;
};

export type Product = { allows_customization: boolean; key: string; name: string; description: string | null; image_path: string | null; category: string;
  min_quantity: number; max_quantity: number | null; variants: Variant[] };

export async function loadCatalog(signal: AbortSignal): Promise<Product[]> {
  if (!portalDb) throw new Error('El catálogo está temporalmente fuera de servicio.');
  return loadPublicCatalog(portalDb, signal);
}
