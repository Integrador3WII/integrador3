import type { GarmentDesign } from '@textilflow/shared/garment';

export const sizes = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'UNICA'];
export type Batch = {
  id: string; productId: string; name: string; sizes: Record<string, number>; color: string | null;
  design: GarmentDesign | null; image: string | null;
  pendingAttachment?: string;
};
export type Draft = { id: string; batches: Batch[]; notes: string; delivery: 'pickup' | 'delivery'; pending: boolean };
export const draftKey = 'textilflow.bulk-quote.v1';
export const emptyDraft = (): Draft => ({ id: crypto.randomUUID(), batches: [], notes: '', delivery: 'pickup', pending: false });
export const units = (values: Record<string, number>) => Object.values(values).reduce((sum, value) => sum + value, 0);
export const sizeName = (size: string) => size === 'TALLER' ? 'Por definir' : size === 'UNICA' ? 'Única' : size;
export const breakdown = (values: Record<string, number>) => Object.entries(values).map(([s, q]) => q + ' ' + sizeName(s)).join(' · ');
export function readDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey) ?? 'null') as Draft | null;
    if (d && typeof d.id === 'string' && Array.isArray(d.batches) && d.batches.length <= 30
      && d.batches.every(b => b && typeof b.id === 'string' && typeof b.productId === 'string' && typeof b.name === 'string'
        && b.sizes && Object.keys(b.sizes).length && Object.entries(b.sizes).every(([s,q]) =>
          (s === 'TALLER' || sizes.includes(s)) && Number.isInteger(q) && q > 0 && q <= 100000))
      && typeof d.notes === 'string' && ['pickup','delivery'].includes(d.delivery)) return d;
  } catch { /* Start a fresh draft when storage is unavailable or obsolete. */ }
  return emptyDraft();
}
