import type { SupabaseClient } from '@supabase/supabase-js';
import type { Product } from './catalog';

export function loadPublicCatalog(db: SupabaseClient, signal?: AbortSignal): Promise<Product[]>;
