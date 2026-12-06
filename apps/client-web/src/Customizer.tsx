import { useEffect, useRef, useState } from 'react';
import { portalDb } from '@textilflow/shared/portal';
import { garmentMask, loadGarment, packMask, recolorGarment, unpackMask, type ColorDesign } from '@textilflow/shared/garment';
import type { Variant } from './catalog';

export function Customizer({ variant, initial, onSave, onClose }: {
  variant: Variant; initial?: ColorDesign; onSave: (design: ColorDesign) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<ImageData | null>(null);
  const [mask, setMask] = useState<Uint8Array | null>(null);
  const [color, setColor] = useState(initial?.color ?? '#204654');
  const [tolerance, setTolerance] = useState(35);
  const [brush, setBrush] = useState<'view' | 'add' | 'remove'>('view');
  const [original, setOriginal] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let active = true;
    setError(''); setSource(null); setMask(null);
    if (!variant.image_path || !portalDb) return;
    const url = portalDb.storage.from('product-images').getPublicUrl(variant.image_path).data.publicUrl;
    loadGarment(url, initial?.width, initial?.height).then(data => {
      if (active) { setSource(data); setMask(initial ? unpackMask(initial) : garmentMask(data)); }
    }).catch(() => { if (active) setError('No se pudo procesar la foto. Intenta cargarla nuevamente.'); });
    return () => { active = false; };
  }, [variant.image_path, initial, retry]);
  useEffect(() => {
    if (!source || !mask || !canvas.current) return;
    canvas.current.width = source.width; canvas.current.height = source.height;
    canvas.current.getContext('2d')?.putImageData(original ? source : recolorGarment(source, mask, color), 0, 0);
  }, [source, mask, color, original]);
  function paint(event: React.PointerEvent<HTMLCanvasElement>) {
    if (brush === 'view' || original || !mask || !source || !(event.buttons & 1)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * source.width / rect.width;
    const y = (event.clientY - rect.top) * source.height / rect.height;
    const next = mask.slice(), radius = source.width * .035;
    for (let py = Math.max(0, Math.floor(y - radius)); py < Math.min(source.height, y + radius); py++)
      for (let px = Math.max(0, Math.floor(x - radius)); px < Math.min(source.width, x + radius); px++)
        if (Math.hypot(px - x, py - y) <= radius) next[py * source.width + px] = brush === 'add' ? 1 : 0;
    setMask(next);
  }
  return <dialog ref={dialog} className="client-customizer" onCancel={onClose} aria-labelledby="custom-title">
    <header><div><p className="portal-kicker">Hazla tuya</p><h2 id="custom-title">Personalizar {variant.product_name}</h2></div>
      <button className="portal-secondary" onClick={onClose} aria-label="Cerrar personalización">Cerrar</button></header>
    {error ? <p role="alert">{error} <button onClick={() => setRetry(v => v + 1)}>Reintentar foto</button></p>
      : !source ? <p role="status">Preparando la prenda…</p> : null}
    <div className="client-customizer-body"><div>
      <canvas ref={canvas} role="img" aria-label="Vista previa del color sobre la prenda" style={{ touchAction: brush === 'view' ? 'auto' : 'none' }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); paint(e); }} onPointerMove={paint} />
      <button type="button" className="portal-secondary" onClick={() => setOriginal(v => !v)} disabled={!source}>
        {original ? 'Ver personalización' : 'Comparar con original'}</button>
    </div><div className="portal-stack">
      <p>{variant.color} · Talla {variant.size}</p>
      <label>Color de la prenda<input type="color" value={color} onChange={e => { setColor(e.target.value); setOriginal(false); }} /></label>
      <strong>{color.toUpperCase()}</strong>
      <p className="portal-muted">Vista orientativa del color, conservando las luces y sombras de la fotografía. El taller confirmará el acabado y la disponibilidad.</p>
      <details><summary>Ajustar la zona de color</summary><div className="portal-stack">
        <p>Para fotos sobre un fondo liso, ajusta la separación. Usa el pincel si necesitas incluir tela o proteger detalles.</p>
        <label>Separación del fondo<input type="range" min={5} max={100} value={tolerance} onChange={e => {
          const value = Number(e.target.value); setTolerance(value); if (source) setMask(garmentMask(source, value)); setOriginal(false);
        }} /></label>
        <label>Herramienta<select value={brush} onChange={e => { setBrush(e.target.value as typeof brush); setOriginal(false); }}>
          <option value="view">Ver resultado</option><option value="add">Pintar zona de tela</option><option value="remove">Proteger zona</option>
        </select></label>
        <button className="portal-secondary" onClick={() => { if (source) setMask(garmentMask(source, tolerance)); }}>Restablecer zona</button>
      </div></details>
      <button disabled={!source || !mask?.some(Boolean) || !!error} onClick={() => {
        if (source && mask && variant.image_path) onSave({ renderer: 1, color, image_path: variant.image_path,
          width: source.width, height: source.height, mask: packMask(mask) });
      }}>Guardar personalización</button>
    </div></div>
  </dialog>;
}
