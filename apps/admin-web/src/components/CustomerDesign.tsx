import { useState } from 'react';
import { GarmentPreview } from '@textilflow/shared/GarmentPreview';
import type { ColorDesign, GarmentDesign } from '@textilflow/shared/garment';
import { supabase } from '../lib/supabase';

function PrivateCustomerAttachment({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function loadAttachment() {
    if (!supabase || loading) return;
    setLoading(true);
    setFailed(false);
    const { data, error } = await supabase.storage.from('customer-designs').createSignedUrl(path, 60);
    setLoading(false);
    if (error || !data?.signedUrl) {
      setFailed(true);
      return;
    }
    setUrl(data.signedUrl);
  }

  return <div>
    <small>Adjunto del cliente</small>{' '}
    {!url && <button type="button" className="catalog-button" disabled={loading} onClick={loadAttachment}>
      {loading ? 'Cargando adjunto…' : 'Ver adjunto del cliente'}
    </button>}
    {failed && <small role="alert">No se pudo cargar el adjunto del cliente.</small>}
    {url && <div><img src={url} alt="Adjunto del cliente" style={{ maxWidth: '140px', maxHeight: '140px', objectFit: 'contain' }} /></div>}
  </div>;
}

export function CustomerDesign({ value, offeredColor }: { value: unknown; offeredColor?: string }) {
  const raw = value as GarmentDesign | null;
  if (!raw || !supabase) return null;
  const colorDesign = 'renderer' in raw && raw.renderer === 1 && /^#[0-9a-f]{6}$/i.test(raw.color)
    ? (raw as ColorDesign)
    : null;
  const attachmentPath = raw.attachment?.path ?? null;
  if (!colorDesign && !attachmentPath) return null;
  return <div>
    {colorDesign && <>
      {offeredColor && offeredColor.toLowerCase() !== colorDesign.color.toLowerCase() && <small>Vista previa del diseño de referencia</small>}
      <GarmentPreview design={colorDesign} imageUrl={supabase.storage.from('product-images').getPublicUrl(colorDesign.image_path).data.publicUrl} />
    </>}
    {attachmentPath && <PrivateCustomerAttachment path={attachmentPath} />}
  </div>;
}
