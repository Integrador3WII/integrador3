import { useEffect, useState, type FormEvent } from 'react';
import { createMaterial, getActiveRecipe, listMaterialMovements, listMaterialVariants, listMaterials, receiveMaterial, saveRecipe, setFulfillment, type Material, type MaterialMovement, type MaterialVariant } from '../lib/materials';
import { Modal } from './CatalogShared';
import './materials.css';

const units = [{id:'m',name:'Metros'},{id:'m2',name:'Metros cuadrados'},{id:'kg',name:'Kilogramos'},{id:'g',name:'Gramos'},{id:'l',name:'Litros'},{id:'ml',name:'Mililitros'},{id:'unit',name:'Unidades'}];
type DraftLine = { materialId:string; quantity:string; waste:string };
export default function MaterialsProduction() {
  const [materials,setMaterials]=useState<Material[]>([]); const [variants,setVariants]=useState<MaterialVariant[]>([]);
  const [busy,setBusy]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState(''); const [refresh,setRefresh]=useState(0);
  const [showMaterial,setShowMaterial]=useState(false); const [receipt,setReceipt]=useState<Material|null>(null); const [receiptOperation,setReceiptOperation]=useState(''); const [history,setHistory]=useState<Material|null>(null); const [recipe,setRecipe]=useState<MaterialVariant|null>(null);
  const [code,setCode]=useState(''); const [name,setName]=useState(''); const [unit,setUnit]=useState('m'); const [reorder,setReorder]=useState(''); const [description,setDescription]=useState('');
  useEffect(()=>{let active=true; setBusy(true); setError(''); Promise.all([listMaterials(),listMaterialVariants()]).then(([m,v])=>{if(active){setMaterials(m);setVariants(v);}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se pudieron cargar materiales.');}).finally(()=>{if(active)setBusy(false);}); return()=>{active=false;};},[refresh]);
  async function submitMaterial(event:FormEvent){event.preventDefault();setSaving(true);setError('');try{await createMaterial({code,name,unit,reorderPoint:Number(reorder||0),description});setShowMaterial(false);setCode('');setName('');setReorder('');setDescription('');setNotice('Material creado. Registra una recepción para ingresar su saldo inicial.');setRefresh(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'No se pudo crear el material.');}finally{setSaving(false);}}
  async function submitReceipt(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!receipt)return;const form=new FormData(event.currentTarget);setSaving(true);setError('');try{await receiveMaterial(receipt.id,receiptOperation,Number(form.get('quantity')),String(form.get('reason')||''));setReceipt(null);setReceiptOperation('');setNotice(`Recepción registrada para ${receipt.name}.`);setRefresh(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'No se pudo registrar la recepción.');}finally{setSaving(false);}}
  async function toggleVariant(v:MaterialVariant){setSaving(true);setError('');try{const next=v.fulfillment_mode==='made_to_order'?'stock':'made_to_order';await setFulfillment(v.id,next);setNotice(next==='made_to_order'?'Variante configurada para fabricación bajo pedido.':'Variante configurada para salida desde prendas terminadas.');setRefresh(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'No se pudo cambiar el modo de cumplimiento.');}finally{setSaving(false);}}
  const activeMaterials = materials.filter(material => material.is_active);
  const available=(m:Material)=>Number(m.quantity_on_hand)-Number(m.quantity_reserved);
  return <section className="materials-workspace" aria-labelledby="materials-title">
    <header className="materials-heading"><div><p className="eyebrow">PRODUCCIÓN · MATERIA PRIMA</p><h1 id="materials-title">Materiales y producción</h1><p>Controla telas e insumos, recetas por variante y material reservado para fabricar pedidos.</p></div><button className="add-user-button" onClick={()=>setShowMaterial(true)}>＋ Nuevo material</button></header>
    {notice&&<p role="status" className="users-message success">{notice}</p>}{error&&<p role="alert" className="users-message error">{error}<button className="catalog-button" onClick={()=>setRefresh(n=>n+1)}>Reintentar</button></p>}
    <div className="materials-summary"><article><small>Tipos de material</small><strong>{busy?'—':materials.length}</strong></article><article><small>Con nivel de reposición</small><strong>{busy?'—':materials.filter(m=>available(m)<=Number(m.reorder_point)).length}</strong></article><article><small>Variantes bajo pedido</small><strong>{busy?'—':variants.filter(v=>v.fulfillment_mode==='made_to_order').length}</strong></article></div>
    <section className="materials-section"><div className="materials-section-title"><div><p className="eyebrow">ALMACÉN DE INSUMOS</p><h2>Materiales disponibles</h2></div><button className="catalog-button" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Actualizar</button></div>
      <div className="materials-grid">{materials.map(m=><article className="material-card" key={m.id}><div className="material-card-top"><span className="material-icon" aria-hidden="true">◌</span><span className={`catalog-status ${available(m)>Number(m.reorder_point)?'active':'inactive'}`}>{available(m)<=Number(m.reorder_point)?'Reponer':'Disponible'}</span></div><h3>{m.name}</h3><p>{m.code} · {units.find(u=>u.id===m.unit)?.name??m.unit}</p><div className="material-balance"><strong>{available(m).toLocaleString('es-BO')} <small>{m.unit}</small></strong><span>disponibles</span></div><div className="material-reserved">{Number(m.quantity_reserved).toLocaleString('es-BO')} {m.unit} reservados · Reposición: {Number(m.reorder_point).toLocaleString('es-BO')}</div><div className="catalog-row-actions"><button className="catalog-button" onClick={()=>{setReceipt(m);setReceiptOperation(crypto.randomUUID());}}>＋ Recepción</button><button className="catalog-button" onClick={()=>setHistory(m)}>Historial</button></div></article>)}
        {!busy&&materials.length===0&&<p className="materials-empty">Todavía no hay materiales. Crea uno para registrar telas, hilos y otros insumos.</p>}{busy&&<p role="status" className="materials-empty">Cargando datos de producción…</p>}</div>
    </section>
    <section className="materials-section"><div className="materials-section-title"><div><p className="eyebrow">FICHA TÉCNICA</p><h2>Recetas por variante</h2><p>Define cuántas unidades de cada material consume una prenda y su porcentaje de merma.</p></div></div>
      <div className="materials-list">{!busy && !activeMaterials.length && <p className="materials-empty">Crea un material activo antes de añadir una receta.</p>}{variants.map(v=><article className="variant-recipe-row" key={v.id}><div><strong>{v.products?.name??'Prenda'}</strong><span>{v.sku} · {v.color_name} · {v.size_code}</span></div><span className={`catalog-status ${v.fulfillment_mode==='made_to_order'?'active':''}`}>{v.fulfillment_mode==='made_to_order'?'Fabricación bajo pedido':'Prenda terminada'}</span><div className="catalog-row-actions"><button disabled={saving||activeMaterials.length===0} onClick={()=>setRecipe(v)}>Añadir o editar receta</button><button disabled={saving} onClick={()=>toggleVariant(v)}>{v.fulfillment_mode==='made_to_order'?'Usar prendas terminadas':'Fabricar bajo pedido'}</button></div></article>)}{!busy&&!variants.length&&<p className="materials-empty">Crea variantes de prendas en Catálogo para definir sus recetas.</p>}</div>
    </section>
    {showMaterial&&<div className="materials-backdrop"><section className="catalog-dialog" role="dialog" aria-modal="true" aria-labelledby="new-material-title"><div className="catalog-dialog-heading"><h2 id="new-material-title">Nuevo material</h2><button onClick={()=>setShowMaterial(false)} aria-label="Cerrar">×</button></div><form className="catalog-form" onSubmit={submitMaterial}><label>Código<input required minLength={2} maxLength={40} value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="TEL-ALG-01" /></label><label>Nombre<input required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="Tela de algodón" /></label><label>Unidad de medida<select value={unit} onChange={e=>setUnit(e.target.value)}>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label><label>Nivel para reponer<input type="number" min="0" step="0.001" value={reorder} onChange={e=>setReorder(e.target.value)} /></label><label>Descripción<textarea maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} /></label><div className="catalog-actions"><button type="button" className="catalog-button" onClick={()=>setShowMaterial(false)}>Cancelar</button><button className="add-user-button" disabled={saving}>{saving?'Guardando…':'Crear material'}</button></div></form></section></div>}
    {receipt&&<div className="materials-backdrop"><section className="catalog-dialog" role="dialog" aria-modal="true" aria-labelledby="receipt-title"><div className="catalog-dialog-heading"><h2 id="receipt-title">Recepción · {receipt.name}</h2><button onClick={()=>setReceipt(null)} aria-label="Cerrar">×</button></div><form className="catalog-form" onSubmit={submitReceipt}><p className="catalog-help">Saldo disponible: {available(receipt)} {receipt.unit}. La recepción quedará en el historial inmutable.</p><label>Cantidad recibida<input name="quantity" type="number" min="0.001" max="1000000" step="0.001" required /></label><label>Motivo / referencia<textarea name="reason" minLength={5} maxLength={250} required placeholder="Compra recibida · factura o referencia" /></label><div className="catalog-actions"><button type="button" className="catalog-button" onClick={()=>setReceipt(null)}>Cancelar</button><button className="add-user-button" disabled={saving}>{saving?'Registrando…':'Confirmar recepción'}</button></div></form></section></div>}
    {history&&<MaterialHistory material={history} onClose={()=>setHistory(null)} />}
    {recipe&&<RecipeEditor variant={recipe} materials={activeMaterials} saving={saving} setSaving={setSaving} onClose={()=>setRecipe(null)} onSaved={()=>{setRecipe(null);setNotice('Nueva versión de receta publicada.');setRefresh(n=>n+1);}} />}
  </section>;
}

function MaterialHistory({material,onClose}:{material:Material;onClose:()=>void}) {
 const [rows,setRows]=useState<MaterialMovement[]|null>(null); const [error,setError]=useState('');
 useEffect(()=>{let active=true;listMaterialMovements(material.id).then(value=>{if(active)setRows(value);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se pudo cargar el historial.');});return()=>{active=false;};},[material.id]);
 const labels:Record<string,string>={receipt:'Recepción',reserve:'Reserva para pedido',release:'Liberación',consume:'Consumo al iniciar producción',adjustment_in:'Ajuste de entrada',adjustment_out:'Ajuste de salida',waste:'Merma'};
 return <div className="materials-backdrop"><section className="catalog-dialog" role="dialog" aria-modal="true" aria-labelledby="material-history-title"><div className="catalog-dialog-heading"><h2 id="material-history-title">Historial · {material.name}</h2><button onClick={onClose} aria-label="Cerrar">×</button></div>{error?<p role="alert" className="users-message error">{error}</p>:!rows?<p role="status">Cargando movimientos…</p>:rows.length===0?<p className="materials-empty">No hay movimientos registrados.</p>:<ol className="movement-history">{rows.map(row=><li key={row.id}><div><strong>{labels[row.movement_type]??row.movement_type}</strong><time>{new Intl.DateTimeFormat('es-BO',{dateStyle:'short',timeStyle:'short'}).format(new Date(row.created_at))}</time></div><p>{row.reason}</p><small>{row.quantity_delta>0?'+':''}{row.quantity_delta} {material.unit} · Disponible después: {row.quantity_after} {material.unit}{row.order_id?` · Pedido ${row.order_id.slice(0,8)}`:''}</small></li>)}</ol>}</section></div>;
}

function RecipeEditor({ variant, materials, saving, setSaving, onClose, onSaved }: {
  variant: MaterialVariant;
  materials: Material[];
  saving: boolean;
  setSaving: (value: boolean) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [lines, setLines] = useState<DraftLine[]>([{ materialId: '', quantity: '', waste: '0' }]);
  const [notes, setNotes] = useState('');
  const [versionExists, setVersionExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    getActiveRecipe(variant.id).then(current => {
      if (!active) return;
      setVersionExists(Boolean(current));
      if (current) {
        setNotes(current.notes ?? '');
        setLines(current.lines.map(line => ({
          materialId: line.material_id,
          quantity: String(line.quantity_per_unit),
          waste: String(line.waste_percent),
        })));
      }
    }).catch(error => {
      if (active) setLoadError(error instanceof Error ? error.message : 'No se pudo cargar la receta.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [variant.id, retry]);

  function update(index: number, key: keyof DraftLine, value: string) {
    setError('');
    setLines(current => current.map((line, row) => row === index ? { ...line, [key]: value } : line));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (lines.some(line => !materials.some(material => material.id === line.materialId))) {
      setError('Selecciona un material activo en cada fila.');
      return;
    }
    if (new Set(lines.map(line => line.materialId)).size !== lines.length) {
      setError('Cada material debe aparecer una sola vez. Ajusta su consumo en la misma fila.');
      return;
    }
    setSaving(true);
    try {
      await saveRecipe(variant.id, lines.map(line => ({
        material_id: line.materialId,
        quantity_per_unit: Number(line.quantity),
        waste_percent: Number(line.waste),
      })), notes);
      onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo guardar la receta.');
    } finally {
      setSaving(false);
    }
  }

  return <Modal title={versionExists ? 'Editar receta' : 'Añadir receta'} onClose={onClose} busy={saving} workspace>
    <div className="order-work-card">
      <h3>{variant.products?.name ?? 'Prenda'}</h3>
      <p>{variant.sku} · {variant.color_name} · Talla {variant.size_code}</p>
    </div>
    {loading ? <p role="status">Cargando receta actual.</p>
      : loadError ? <p role="alert">{loadError}{' '}
        <button type="button" className="catalog-button" onClick={() => setRetry(value => value + 1)}>Reintentar</button>
      </p>
      : <form className="catalog-form" onSubmit={submit}>
        <p>Elige los materiales y cuánto consume una prenda. Ejemplo: 0,75 m de tela por polera.</p>
        {lines.map((line, index) => {
          const material = materials.find(item => item.id === line.materialId);
          const alreadyUsed = new Set(lines.filter((_, row) => row !== index).map(item => item.materialId));
          return <fieldset className="recipe-line" key={index} disabled={saving}>
            <legend>Material {index + 1}</legend>
            <label>Material<select required value={line.materialId} onChange={event => update(index, 'materialId', event.target.value)}>
              <option value="">Seleccionar</option>
              {line.materialId && !material && <option value={line.materialId}>Material inactivo</option>}
              {materials.map(item => <option key={item.id} value={item.id} disabled={alreadyUsed.has(item.id)}>{item.name} ({item.unit})</option>)}
            </select></label>
            <label>Consumo por prenda{material ? ` (${material.unit})` : ''}
              <input required type="number" min="0.0001" step="0.0001" value={line.quantity} onChange={event => update(index, 'quantity', event.target.value)} />
            </label>
            <label>Merma (%)<input type="number" min="0" max="100" step="0.1" value={line.waste} onChange={event => update(index, 'waste', event.target.value)} /></label>
            <button type="button" className="catalog-button" disabled={lines.length === 1} onClick={() => {
              setError('');
              setLines(current => current.filter((_, row) => row !== index));
            }}>Quitar</button>
          </fieldset>;
        })}
        <button type="button" className="catalog-button" disabled={saving || lines.length >= Math.min(50, materials.length) || lines.some(line => !line.materialId)}
          onClick={() => setLines(current => [...current, { materialId: '', quantity: '', waste: '0' }])}>+ Añadir otro material</button>
        <label>Notas de la receta<textarea maxLength={500} disabled={saving} value={notes} onChange={event => setNotes(event.target.value)} /></label>
        {error && <p role="alert" className="users-message error">{error}</p>}
        <p className="catalog-help">Guardar crea una versión nueva. Los pedidos existentes conservan su receta.</p>
        <div className="catalog-actions">
          <button type="button" className="catalog-button" disabled={saving} onClick={onClose}>Cancelar</button>
          <button className="add-user-button" disabled={saving || !materials.length}>{saving ? 'Guardando.' : 'Guardar receta'}</button>
        </div>
      </form>}
  </Modal>;
}
