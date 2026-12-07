import { deliveryDescription, type ShippingDetails } from '@textilflow/shared/commerce';
import { formatOrderQrPayload, parseOrderQrPayload, renderQrSvgDataUri } from '@textilflow/shared/qr';
import { CustomerDesign } from './CustomerDesign';
import { useEffect, useState, type FormEvent } from 'react';
import { CatalogGate, Modal, Pagination } from './CatalogShared';
import { assignOrderTask, displayAmount, displayStatus, getAdminOrder, getOrderWork, listAdminOrders, listOrderHistory, listOrderQuality, orderStates, allowedOrderTransitions, transitionOrder, type OrderRow, type OrderFilters } from '../lib/adminOrders';
import { reviewOrderQuality } from '../lib/adminOrders';
import { supabase } from '../lib/supabase';
import PrintButton from './PrintButton';
import { collectPrintRows, printDate, printDocument } from '@textilflow/shared/printDocument';

const customerName = (row: OrderRow) => (row.customer as { full_name?: string } | null)?.full_name;

const message = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la consulta.';
function date(value: unknown) {
  const parsed = typeof value === 'string' ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? parsed.toLocaleString('es-BO', { timeZone: 'America/La_Paz' }) : 'No disponible';
}
export default function OrderManagement({ initialOrderId }: { initialOrderId?: string } = {}) {
  return <CatalogGate><Orders initialOrderId={initialOrderId} /></CatalogGate>;
}
function Orders({ initialOrderId }: { initialOrderId?: string }) {
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [filters, setFilters] = useState<OrderFilters>({});
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(initialOrderId ?? null);
  useEffect(() => {
    let active = true; setBusy(true); setError('');
    listAdminOrders(page, filter, filters).then(result => { if (active) { setRows(result.rows); setCount(result.count); } })
      .catch(e => { if (active) setError(message(e)); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [page, filter, filters, refresh]);
  function searchOrders(e: FormEvent) { e.preventDefault(); setPage(0); setFilter(search); setRefresh(v => v + 1); }
  return <section className="catalog-workspace" aria-labelledby="orders-title">
    <div className="users-header"><div><p className="eyebrow">ADMIN WEB · PEDIDOS</p><h1 id="orders-title">Pedidos del taller</h1><p>Consulta las prendas y los importes registrados de cada pedido.</p></div><button className="catalog-button" disabled={busy} onClick={() => setRefresh(v => v + 1)}>Actualizar</button></div>
    <form className="catalog-toolbar" onSubmit={searchOrders}><label>Número o identificador del pedido<input value={search} onChange={e => setSearch(e.target.value)} placeholder="ORD-000012 o UUID" /></label><button className="catalog-button" type="submit" disabled={busy}>Buscar</button><button className="catalog-button" type="button" onClick={() => { setSearch(''); setFilter(''); setPage(0); }}>Limpiar</button></form>
    <div className="catalog-toolbar"><label>Estado<select value={filters.status ?? ''} onChange={e => { setPage(0); setFilters(f => ({ ...f, status: e.target.value })); }}><option value="">Todos</option>{Object.entries(orderStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Desde (Bolivia)<input type="date" value={filters.from ?? ''} onChange={e => { setPage(0); setFilters(f => ({ ...f, from: e.target.value })); }} /></label><label>Hasta (Bolivia)<input type="date" value={filters.until ?? ''} onChange={e => { setPage(0); setFilters(f => ({ ...f, until: e.target.value })); }} /></label><button className="catalog-button" onClick={() => { setFilters({}); setPage(0); }}>Quitar filtros</button></div>
    <div className="catalog-toolbar"><label>Cliente<input value={filters.customer ?? ''} placeholder="Buscar por nombre" onChange={e => { setPage(0); setFilters(f => ({ ...f, customer: e.target.value })); }} /></label></div>
    {!busy && !error && count > 0 && <PrintButton label="Imprimir listado filtrado" run={async () => {
      const printable = await collectPrintRows(p => listAdminOrders(p, filter, filters));
      await printDocument({ title: 'Listado de pedidos', facts: [
        ['Pedido', filter || 'Todos'], ['Estado', filters.status ? displayStatus(filters.status) : 'Todos'],
        ['Desde', filters.from || 'Todas las fechas'], ['Hasta', filters.until || 'Todas las fechas'],
        ['Cliente', filters.customer || 'Todos'], ['Resultados', printable.length],
      ], tables: [{ title: 'Pedidos', columns: ['Número', 'Fecha', 'Cliente', 'Estado', 'Total'],
        rows: printable.map(row => [row.order_number, printDate(row.created_at), customerName(row), displayStatus(row.status), displayAmount(row.total)]) }] });
    }} />}
    {error && <p className="users-message error" role="alert">{error} <button className="catalog-button" onClick={() => setRefresh(v => v + 1)}>Reintentar</button></p>}
    <div className="catalog-card"><div className="catalog-table-scroll"><table><caption className="sr-only">Listado de pedidos</caption><thead><tr><th>Pedido</th><th>Fecha</th><th>Estado</th><th>Total</th><th>Detalle</th></tr></thead><tbody>
      {!busy && !error && rows.map(row => <tr key={row.id}><td data-label="Pedido"><strong>{String(row.order_number ?? row.id)}</strong><small>{row.id}</small></td><td data-label="Fecha">{date(row.created_at)}</td><td data-label="Estado">{displayStatus(row.status)}</td><td data-label="Total">{displayAmount(row.total)}</td><td data-label="Detalle"><button className="catalog-button" onClick={() => setSelected(row.id)}>Ver pedido</button></td></tr>)}
    </tbody></table>{busy ? <p className="catalog-empty" role="status">Consultando pedidos…</p> : !error && rows.length === 0 && <p className="catalog-empty">No hay pedidos para esta consulta.</p>}</div><Pagination page={page} count={count} onPage={setPage} busy={busy || Boolean(error)} /></div>
    {selected && <OrderDetail id={selected} onChanged={() => setRefresh(v => v + 1)} onClose={() => setSelected(null)} />}
  </section>;
}
function OrderDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getAdminOrder>> | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');
  async function changeStatus(e: FormEvent) {
    e.preventDefault(); if (saving || !status) return;
    setSaving(true); setActionError(''); setSuccess('');
    try { await transitionOrder(id, status, note); setStatus(''); setNote(''); setSuccess('Estado actualizado.'); setRetry(v => v + 1); onChanged(); }
    catch (e) { setActionError(message(e)); }
    finally { setSaving(false); }
  }
  useEffect(() => {
    let active = true; setError(''); setDetail(null);
    getAdminOrder(id).then(value => { if (active) setDetail(value); }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [id, retry]);
  const orderNumber = detail ? String(detail.order.order_number ?? '') : '';
  const qrPayload = parseOrderQrPayload(orderNumber);
  const orderStatus = String(detail?.order.status ?? '');
  return <Modal title={orderNumber || 'Detalle del pedido'} onClose={onClose} busy={saving} workspace>
    {error ? <p role="alert" className="users-message error">{error} <button className="catalog-button" onClick={() => setRetry(v => v + 1)}>Reintentar detalle</button></p> : !detail ? <p role="status">Cargando detalle…</p> : <>
      <div className="order-work-summary">
        <div>
          <h3>Resumen del pedido</h3>
          <span className="catalog-status active">{displayStatus(orderStatus)}</span>
          <p>Cliente: {String((detail.order.customer as { full_name?: string } | null)?.full_name ?? 'No disponible')}</p>
          <p>Entrega: {deliveryDescription(String(detail.order.delivery_method ?? ''), detail.order as ShippingDetails)}</p>
          <p>Subtotal: {displayAmount(detail.order.subtotal)} · Descuento: {displayAmount(detail.order.discount_amount)} · Envío: {displayAmount(detail.order.shipping_amount)} · Total: {displayAmount(detail.order.total)}</p>
          <PrintButton label="Imprimir pedido e historial" run={async () => {
            const history = await collectPrintRows(p => listOrderHistory(id, p));
            const order = detail.order;
            await printDocument({ title: `Pedido ${orderNumber}`, facts: [
              ['Cliente', customerName(order)], ['Fecha', printDate(order.created_at)], ['Estado', displayStatus(order.status)],
              ['Entrega', deliveryDescription(String(order.delivery_method ?? ''), order as ShippingDetails)],
              ['Subtotal', displayAmount(order.subtotal)], ['Descuento', displayAmount(order.discount_amount)],
              ['Envío', displayAmount(order.shipping_amount)], ['Total', displayAmount(order.total)],
            ], notes: ['Documento de uso interno.'], tables: [
              { title: 'Prendas', columns: ['Prenda', 'SKU', 'Color', 'Talla', 'Cantidad', 'Precio unitario', 'Personalización', 'Subtotal'],
                rows: detail.items.map(item => [item.product_name_snapshot, item.sku_snapshot, item.color_snapshot,
                  item.size_snapshot, item.quantity, displayAmount(item.unit_price), displayAmount(item.customization_total), displayAmount(item.line_subtotal)]) },
              { title: 'Historial de estados', columns: ['Fecha', 'Estado anterior', 'Estado nuevo', 'Observación'],
                rows: history.map(row => [printDate(row.created_at), displayStatus(row.from_status), displayStatus(row.to_status), row.note]) },
            ] });
          }} />
        </div>
        {qrPayload && <div>
          <img src={renderQrSvgDataUri(formatOrderQrPayload(qrPayload))} alt={`Código QR ${orderNumber}`} width={198} height={198} />
          <p><strong>QR para el operario</strong></p>
          <small>Escanear en la app de Taller con el operador asignado</small>
        </div>}
      </div>
      <nav className="order-work-navigation" aria-label="Secciones del pedido">
        {[
          ['order-tasks', 'Tareas y operadores'], ['order-quality', 'Calidad'],
          ...((allowedOrderTransitions[orderStatus] ?? []).length ? [['order-status', 'Cambiar estado']] : []),
          ['order-items', 'Prendas e importes'], ['order-history', 'Historial'],
        ].map(([section, label]) => <button type="button" className={section === 'order-status' ? 'catalog-button order-status-button' : 'catalog-button'} key={section}
          onClick={() => document.getElementById(section)?.focus()}>{label}</button>)}
      </nav>
      <OrderTasks key={`tasks-${retry}`} orderId={id} />
      <div id="order-quality" tabIndex={-1} className="order-work-card"><QualityHistory key={`q-${retry}`} id={id} pending={orderStatus === 'quality_check'}
        onReviewed={() => { setStatus(''); setRetry(v => v + 1); onChanged(); }} /></div>
      <section id="order-items" tabIndex={-1} className="order-work-card" aria-label="Prendas e importes">
        <h3>Prendas</h3>
      <p className="catalog-help">Precios registrados en el pedido.</p>
      {detail.items.length === 0 ? <p>El pedido no tiene prendas registradas.</p> : <ol className="movement-history">{detail.items.map(item => <li key={item.id}><strong>{String(item.product_name_snapshot ?? 'Prenda')}</strong><p>{String(item.sku_snapshot ?? 'Sin SKU')} · {String(item.color_snapshot ?? '')} · {String(item.size_snapshot ?? '')}</p><small>Cantidad: {String(item.quantity ?? '—')} · Precio unitario: {displayAmount(item.unit_price)}</small><CustomerDesign value={item.design_data_snapshot} offeredColor={String(item.color_snapshot ?? '')} /></li>)}</ol>}
      {detail.materials.length > 0 && <section aria-label="Materiales de producción"><h3>Materiales para producción</h3><ol className="movement-history">{detail.materials.map((material,index)=><li key={`${String(material.order_item_id)}-${index}`}><strong>{String(material.material_name_snapshot)}</strong><p>Planificado: {String(material.planned_quantity)} {String(material.unit_snapshot)}</p><small>{Number(material.reserved_quantity)>0?`Reservado: ${String(material.reserved_quantity)} ${String(material.unit_snapshot)}`:`Consumido: ${String(material.consumed_quantity)} ${String(material.unit_snapshot)}`}</small></li>)}</ol></section>}
      </section>
      {success && <p role="status">{success}</p>}
      {orderStatus === 'quality_check' && <p className="catalog-help">El pedido puede pasar a Listo cuando tenga una inspección aprobada.</p>}
      {(allowedOrderTransitions[String(detail.order.status)] ?? []).length > 0 && <form id="order-status" tabIndex={-1} className="catalog-form order-work-card" onSubmit={changeStatus}>
        <h3>Cambiar estado</h3><label>Nuevo estado<select required disabled={saving} value={status} onChange={e => setStatus(e.target.value)}><option value="">Seleccionar…</option>{(allowedOrderTransitions[String(detail.order.status)] ?? []).map(value => <option key={value} value={value}>{displayStatus(value)}</option>)}</select></label>
        <label>Observación{status === 'cancelled' ? ' (obligatoria)' : ''}<textarea disabled={saving} required={status === 'cancelled'} minLength={status === 'cancelled' ? 5 : undefined} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
        {status === 'cancelled' && <p>Se liberará la materia prima reservada y se devolverán las prendas terminadas que correspondan.</p>}
        {actionError && <p role="alert">{actionError}</p>}<button className="catalog-button" disabled={saving || !status}>{saving ? 'Guardando…' : 'Confirmar cambio'}</button>
      </form>}
      <div id="order-history" tabIndex={-1} className="order-work-card"><History key={retry} id={id} /></div>
    </>}
  </Modal>;
}

const qualityResultLabels: Record<string, string> = {
  pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado', rework: 'Requiere corrección',
};

const taskLabels: Record<string, string> = {
  pending: 'Pendiente', assigned: 'Asignada', in_progress: 'En curso',
  completed: 'Completada', blocked: 'Bloqueada',
};

function OrderTasks({ orderId }: { orderId: string }) {
  const [work, setWork] = useState<Awaited<ReturnType<typeof getOrderWork>> | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    setError(''); setWork(null);
    getOrderWork(orderId).then(value => { if (active) setWork(value); })
      .catch(error => { if (active) setError(message(error)); });
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      getOrderWork(orderId).then(value => { if (active) { setWork(value); setError(''); } })
        .catch(() => { if (active) setError('No se pudieron actualizar las tareas.'); });
    };
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 20000);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [orderId, retry]);
  async function assign(event: FormEvent<HTMLFormElement>, taskId: string, assignee: string | null) {
    event.preventDefault();
    const selected = String(new FormData(event.currentTarget).get('operator') ?? '');
    if (!selected || saving) return;
    if (selected === assignee) { setError('Selecciona un operador diferente para reasignar la tarea.'); return; }
    setSaving(true); setError(''); setNote('');
    try {
      await assignOrderTask(orderId, taskId, selected, assignee);
      setNote('Asignación guardada.'); setRetry(value => value + 1);
    } catch (error) {
      setError(message(error));
    } finally {
      setSaving(false);
    }
  }
  return <section id="order-tasks" tabIndex={-1} className="order-work-card" aria-label="Tareas de producción">
    <h3>Tareas y operadores</h3>
    <p>El operario asignado puede abrir el pedido con el QR de la cabecera.</p>
    <button className="catalog-button" disabled={saving} onClick={() => setRetry(value => value + 1)}>Actualizar tareas</button>
    {error && <p role="alert">{error}</p>}
    {note && <p role="status">{note}</p>}
    {!work && !error && <p role="status">Consultando tareas.</p>}
    {work?.read_only && <p className="catalog-help">La asignación desde este panel requiere actualizar la base de datos.</p>}
    {work && (!work.tasks.length ? <p>Sin tareas registradas.</p> : <ol className="movement-history">
      {work.tasks.map(task => <li key={task.id}>
        <strong>{task.quantity} · {task.name} · {task.color} · {task.size}</strong>
        <div className="order-task-meta"><span className="catalog-status">{taskLabels[task.status] ?? task.status}</span>
          <p><strong>{task.status === 'completed' ? 'Operador que completó la tarea:' : 'Operador asignado:'}</strong> {task.assignee ?? 'Sin asignar'}</p>
        </div>
        {task.started_at && <small>Inicio {date(task.started_at)} </small>}
        {task.completed_at && <small>Fin {date(task.completed_at)} </small>}
        {task.changed_at && <small>Último cambio {date(task.changed_at)} · {task.actor ?? 'Sistema'}</small>}
        {work.can_assign && task.status !== 'completed' && work.operators.length > 0 && (
          <form onSubmit={event => assign(event, task.id, task.assigned_to)} className="catalog-form order-task-actions">
            <label>Operador<select key={String(task.assigned_to)} name="operator"
              defaultValue={work.operators.some(operator => operator.id === task.assigned_to) ? task.assigned_to ?? '' : ''}
              required disabled={saving}>
              <option value="">Seleccionar operador</option>
              {work.operators.map(operator => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
            </select></label>
            <button className="catalog-button" disabled={saving}>{task.assigned_to ? 'Reasignar' : 'Asignar'}</button>
          </form>
        )}
      </li>)}
    </ol>)}
    {work?.can_assign && work.tasks.some(task => task.status !== 'completed') && !work.operators.length &&
      <p>No hay operadores activos disponibles.</p>}
  </section>;
}

function QualityEvidenceButton({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load() {
    if (!supabase || loading) return;
    setLoading(true); setFailed(false);
    const { data, error } = await supabase.storage.from('quality-evidence').createSignedUrl(path, 60);
    setLoading(false);
    if (error || !data?.signedUrl) { setFailed(true); return; }
    setUrl(data.signedUrl);
  }
  return <div>
    {!url && <button type="button" className="catalog-button" disabled={loading} onClick={load}>
      {loading ? 'Cargando evidencia…' : 'Ver evidencia de calidad'}
    </button>}
    {failed && <small role="alert">No se pudo cargar la evidencia.</small>}
    {url && <div><img src={url} alt="Evidencia de control de calidad" style={{ maxWidth: '160px', maxHeight: '160px', objectFit: 'contain' }} /></div>}
  </div>;
}

function QualityHistory({ id, pending, onReviewed }: { id: string; pending: boolean; onReviewed: () => void }) {
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setRows(null);
    listOrderQuality(id).then(data => { if (active) setRows(data); })
      .catch(error => { if (active) setError(message(error)); });
    return () => { active = false; };
  }, [id, retry]);
  if (error) return <p role="alert">{error}{' '}
    <button className="catalog-button" onClick={() => setRetry(value => value + 1)}>Reintentar calidad</button>
  </p>;
  return <section aria-label="Control de calidad"><h3>Control de calidad</h3>
    <button type="button" className="catalog-button" onClick={() => setRetry(value => value + 1)}>Actualizar inspecciones</button>
    {!rows ? <p role="status">Consultando controles.</p> : rows.length === 0
      ? <p>{pending ? 'Inspección pendiente. El operario asignado puede registrarla en Taller.' : 'Aún no hay una inspección registrada.'}</p>
      : <ol className="movement-history">{rows.map(row => <li key={row.id}>
      <strong>{row.result === 'pending' && row.decision_id ? 'Inspección resuelta' : qualityResultLabels[String(row.result)] ?? String(row.result)}</strong>
      <p>{String(row.notes ?? 'Sin observaciones')}</p>
      {typeof row.rework_task_id === 'string' && <small>Tarea devuelta {row.rework_task_id}</small>}
      <small>{date(row.checked_at)} · {String(row.performed_by ?? 'Taller')}</small>
      {(Array.isArray(row.evidence_paths) && row.evidence_paths.length
        ? row.evidence_paths : [row.evidence_path]).filter((path): path is string => typeof path === 'string' && path !== '')
        .map(path => <QualityEvidenceButton key={path} path={path} />)}
      {pending && row.result === 'pending' && row.decision_id === null && <QualityDecision id={row.id} onReviewed={onReviewed} />}
    </li>)}</ol>}
  </section>;
}

function QualityDecision({ id, onReviewed }: { id: string; onReviewed: () => void }) {
  const [notes, setNotes] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [decisionId] = useState(() => crypto.randomUUID());
  async function review(approve: boolean) {
    if (busy) return;
    setBusy(true); setError('');
    try { await reviewOrderQuality(id, decisionId, approve, notes.trim()); onReviewed(); }
    catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  }
  return <div className="catalog-form">
    <label><input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)} />
      Confirmo que revisé medidas, acabados y personalización</label>
    <label>Observación de Administración<textarea maxLength={500} value={notes} disabled={busy}
      onChange={e => setNotes(e.target.value)} /></label>
    <div className="catalog-toolbar">
      <button type="button" className="catalog-button" disabled={busy || !checked} onClick={() => void review(true)}>Aprobar y marcar listo</button>
      <button type="button" className="catalog-button" disabled={busy || notes.trim().length < 5} onClick={() => void review(false)}>Rechazar y devolver a producción</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </div>;
}

function History({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ rows: OrderRow[]; count: number } | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true; setResult(null); setError('');
    listOrderHistory(id, page).then(data => { if (active) setResult(data); }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [id, page, retry]);
  return <section aria-label="Historial de estados"><h3>Historial de estados</h3>{error ? <p role="alert">{error} <button className="catalog-button" onClick={() => setRetry(v => v + 1)}>Reintentar historial</button></p> : !result ? <p role="status">Cargando historial…</p> : <>{!result.rows.length && <p>Sin cambios registrados.</p>}<ol className="movement-history">{result.rows.map(row => <li key={row.id}><strong>{displayStatus(row.from_status)} → {displayStatus(row.to_status)}</strong><p>{String(row.note ?? 'Sin observación')}</p><small>{date(row.created_at)} · {String(row.changed_by ?? 'Sistema')}</small></li>)}</ol><Pagination page={page} count={result.count} onPage={setPage} /></>}</section>;
}
