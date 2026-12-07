import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { portalDb } from '@textilflow/shared/portal';
import {
  decodeImageFile, garmentMask, loadGarment, packMask, recolorGarment, unpackMask,
  validateDesignFile, type ColorDesign, type CustomerAttachment, type GarmentDesign,
} from '@textilflow/shared/garment';
import { sizes, sizeName, units, type Batch } from './bulkDraft';
import type { Product } from './catalog';

export function StoreDialog({ children, label, onClose, small = false }: {
  children: ReactNode; label: string; onClose: () => void; small?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} aria-label={label} className={'order-window' + (small ? ' order-small' : '')}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <header className="order-top"><strong>{label}</strong><button type="button" aria-label="Cerrar ventana"
      className="order-close" onClick={onClose}>×</button></header>{children}
  </dialog>;
}
const palette = [['Negro','#20232a'],['Azul marino','#243b66'],['Verde','#34745e'],['Rojo','#ba3949'],['Arena','#d9c3a0']];
const isColorDesign = (d: GarmentDesign | null | undefined): d is ColorDesign => Boolean(d && 'renderer' in d && d.renderer === 1);
export function GarmentWindow({ product, batch, otherUnits, pendingFile, signedIn, onClose, onSave }: {
  product: Product; batch?: Batch; otherUnits: number; pendingFile?: File | null; signedIn?: boolean;
  onClose: () => void; onSave: (b: Batch, file?: File | null) => void;
}) {
  const existingColorDesign = isColorDesign(batch?.design) ? batch.design : null;
  const [counts, setCounts] = useState<Record<string, number>>(batch?.sizes ?? {});
  const [later, setLater] = useState(!!batch?.sizes.TALLER);
  const [color, setColor] = useState<string | null>(batch?.color ?? null);
  const [source, setSource] = useState<ImageData | null>(null);
  const [mask, setMask] = useState<Uint8Array | null>(null);
  const [failed, setFailed] = useState(false);
  const [original, setOriginal] = useState(false);
  const [tolerance, setTolerance] = useState(35);
  const [brush, setBrush] = useState('view');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [extra, setExtra] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(pendingFile ?? null);
  const [savedAttachment, setSavedAttachment] = useState<CustomerAttachment | null>(batch?.design?.attachment ?? null);
  const [fileError, setFileError] = useState('');
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const photo = product.image_path && portalDb?.storage.from('product-images').getPublicUrl(product.image_path).data.publicUrl;
  const hex = !!color && /^#[a-f0-9]{6}$/i.test(color);
  const colored = !!(!later && hex && product.allows_customization && source && mask && !original);
  useEffect(() => {
    if (!attachmentFile) { setFilePreview(null); return; }
    const url = URL.createObjectURL(attachmentFile);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [attachmentFile]);
  useEffect(() => {
    let active = true;
    if (photo && product.allows_customization) {
      setFailed(false);
      loadGarment(photo, existingColorDesign?.width, existingColorDesign?.height).then(data => {
        if (active) { setSource(data); setMask(existingColorDesign ? unpackMask(existingColorDesign) : garmentMask(data)); }
      }).catch(() => { if (active) setFailed(true); });
    }
    return () => { active = false; };
  }, [photo, product.allows_customization, existingColorDesign, retry]);
  useEffect(() => {
    if (colored && canvas.current && source && mask && color) {
      canvas.current.width = source.width; canvas.current.height = source.height;
      canvas.current.getContext('2d')?.putImageData(recolorGarment(source, mask, color), 0, 0);
    }
  }, [colored, source, mask, color]);
  function paint(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!source || !mask || brush === 'view' || !(e.buttons & 1)) return;
    const rect = e.currentTarget.getBoundingClientRect(), x = (e.clientX-rect.left)*source.width/rect.width,
      y = (e.clientY-rect.top)*source.height/rect.height, radius = source.width * .035;
    const next = mask.slice();
    for (let py=Math.max(0,Math.floor(y-radius)); py<Math.min(source.height,y+radius); py++)
      for (let px=Math.max(0,Math.floor(x-radius)); px<Math.min(source.width,x+radius); px++)
        if (Math.hypot(px-x,py-y)<=radius) next[py*source.width+px] = brush === 'add' ? 1 : 0;
    setMask(next);
  }
  const selected = Object.fromEntries(Object.entries(counts).filter(([s,n]) => (later === (s === 'TALLER')) && n > 0));
  const total = units(selected);
  function pick(value: string | null) { setColor(value); setOriginal(false); }
  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFileError('');
    if (!file) return;
    const problem = validateDesignFile(file);
    if (problem) {
      setFileError(problem);
      event.target.value = '';
      return;
    }
    try {
      await decodeImageFile(file);
    } catch {
      setFileError('No pudimos leer esta imagen. Selecciona un archivo PNG o JPEG válido.');
      event.target.value = '';
      return;
    }
    setAttachmentFile(file);
    setSavedAttachment(null);
  }
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (fileError) { setError(fileError); return; }
    const combined = total + otherUnits, max = Math.min(product.max_quantity ?? 100000, 100000);
    if (!total || combined > max) {
      setError('Agrega al menos una unidad y revisa el máximo de ' + max + ' unidades por prenda.'); return;
    }
    let design: GarmentDesign | null = null;
    if (!later && product.allows_customization && hex && color && mask?.some(Boolean) && source && product.image_path) {
      design = {
        renderer: 1, color, image_path: product.image_path, width: source.width, height: source.height,
        mask: packMask(mask), ...(savedAttachment ? { attachment: savedAttachment } : {}),
      };
    } else if (product.allows_customization && savedAttachment) {
      design = { attachment: savedAttachment };
    }
    onSave({ id: batch?.id ?? crypto.randomUUID(), productId: product.key, name: product.name,
      sizes: selected, color: later ? null : color, design, image: product.image_path },
      attachmentFile ? attachmentFile : (savedAttachment ? undefined : null));
  }
  const shownSizes = sizes.filter(s => extra || ['XS','S','M','L','XL','XXL'].includes(s) || counts[s] || product.variants.some(v => v.size === s));
  const input = (s: string) => <input aria-label={s === 'TALLER' ? 'Cantidad total' : 'Cantidad talla ' + sizeName(s)}
    type="number" inputMode="numeric" min="0" max="100000" step="1" placeholder="0" value={counts[s] || ''}
    onChange={e => { setCounts({ ...counts, [s]: Number(e.target.value) }); setError(''); }} />;
  return <StoreDialog label="Configurar prenda" onClose={onClose}>
    <form onSubmit={save}><div className="order-body">
      <section className="order-photo"><div className="order-image">
        {photo ? <><img src={photo} alt={product.name} hidden={colored}/><canvas hidden={!colored} ref={canvas}
          role="img" aria-label="Vista previa del color sobre la prenda" style={{touchAction:brush==='view'?'auto':'none'}}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);paint(e);}} onPointerMove={paint}/></> : <p>Fotografía pendiente</p>}
      </div>{hex && source && !later && <button type="button" className="portal-secondary" onClick={()=>setOriginal(!original)}>
        {original ? 'Ver personalización' : 'Comparar con original'}</button>}
      {failed && <p role="status">Vista previa no disponible. Puedes solicitar el color elegido. <button type="button" onClick={()=>setRetry(v=>v+1)}>Reintentar foto</button></p>}
      </section>
      <section className="order-options"><span className="portal-badge">{product.category}</span><h2>{product.name}</h2>
        <label className="order-check"><input type="checkbox" checked={later} onChange={e=>{setLater(e.target.checked);setOriginal(e.target.checked);}}/>
          Definir tallas y color con el taller</label>
        <fieldset><legend>{later ? 'Cantidad del pedido' : 'Unidades por talla'}</legend>
          {later ? input('TALLER') : <><div className="size-grid">{shownSizes.map(s=><label key={s}>{sizeName(s)}{input(s)}</label>)}</div>
            <button className="order-text" type="button" onClick={()=>setExtra(!extra)}>{extra ? 'Ver tallas frecuentes' : 'Ver todas las tallas'}</button></>}
        </fieldset>
        {!later && <fieldset><legend>Color de la prenda</legend>
          {product.variants.length>0 && <label>Colores del catálogo<select value={product.variants.some(v=>v.color===color)?color! : ''} onChange={e=>pick(e.target.value||null)}>
            <option value="">Elegir color</option>{[...new Set(product.variants.map(v=>v.color))].map(c=><option key={c}>{c}</option>)}</select></label>}
          <div className="order-colors">{palette.map(([label,value])=><button key={value} type="button" aria-label={'Color '+label}
            title={label} aria-pressed={color===value} style={{background:value}} onClick={()=>pick(value)}/>)}
            <label className="color-tool"><span>Otro color</span><input aria-label="Selector de color" type="color" value={hex?color!:'#204654'} onChange={e=>pick(e.target.value)}/></label>
          </div><div className="color-caption">{color ? <><strong>{color.toUpperCase()}</strong> <button type="button" className="order-text" onClick={()=>pick(null)}>Dejar por definir</button></> : 'El taller confirmará el color.'}</div>
          {hex && source && <details><summary>Ajustar zona de color</summary><label>Separación del fondo<input type="range" min="5" max="100" value={tolerance} onChange={e=>{const n=Number(e.target.value);setTolerance(n);setMask(garmentMask(source,n));setOriginal(false);}}/></label>
            <label>Pincel<select value={brush} onChange={e=>{setBrush(e.target.value);setOriginal(false);}}><option value="view">Ver resultado</option><option value="add">Incluir tela</option><option value="remove">Proteger detalles</option></select></label></details>}
        </fieldset>}
        {product.allows_customization && <fieldset><legend>Diseño propio (opcional)</legend>
          <label>Adjuntar imagen PNG o JPEG (máx. 5 MB)
            <input type="file" accept="image/png,image/jpeg" onChange={handleFileSelect} />
          </label>
          {fileError && <p role="alert" className="portal-error">{fileError}</p>}
          {batch?.pendingAttachment && !attachmentFile && !savedAttachment &&
            <p className="portal-muted">Si quieres conservar «{batch.pendingAttachment}», selecciónalo nuevamente. Guardar sin seleccionarlo lo quita del borrador.</p>}
          {filePreview && <div>
            <img src={filePreview} alt="Vista previa de diseño propio" style={{ maxWidth: '140px', maxHeight: '140px', objectFit: 'contain' }} />
            <p className="portal-muted">
              {attachmentFile?.name}
              {!signedIn && ' · Listo en esta pestaña; si recargas antes de iniciar sesión, deberás seleccionarlo de nuevo.'}
            </p>
            <button type="button" className="order-text" onClick={() => { setAttachmentFile(null); setFileError(''); }}>Quitar diseño</button>
          </div>}
          {!filePreview && savedAttachment && <div>
            <p className="portal-muted">Diseño propio cargado y listo para enviar.</p>
            <button type="button" className="order-text" onClick={() => setSavedAttachment(null)}>Quitar diseño</button>
          </div>}
        </fieldset>}
      </section></div>
      <footer className="order-bottom"><div aria-live="polite"><strong>{total} {total===1?'unidad':'unidades'}</strong><small> Mínimo por prenda · {product.min_quantity}</small></div>
        {error && <p role="alert">{error}</p>}<button type="submit">{batch?'Guardar cambios':'Agregar a mi selección'}</button></footer>
    </form>
  </StoreDialog>;
}
