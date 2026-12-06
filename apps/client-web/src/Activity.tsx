import { useEffect, useState } from 'react';
import { orderLabels, portalDb, portalRpc } from '@textilflow/shared/portal';
import { deliveryDescription, effectiveQuoteStatus, type ShippingDetails } from '@textilflow/shared/commerce';
import { GarmentPreview } from '@textilflow/shared/GarmentPreview';
import type { ColorDesign, GarmentDesign } from '@textilflow/shared/garment';
import { printDate, printDocument } from '@textilflow/shared/printDocument';

import { breakdown } from './bulkDraft';
type BatchRow = { quote_id: string; product_name: string; sizes: Record<string,number>; color: string|null; design: GarmentDesign|null };
type Item = { name: string; color: string; size: string; quantity: number; customization?: GarmentDesign | null };
const isColorDesign = (d: GarmentDesign | null | undefined): d is ColorDesign => Boolean(d && 'renderer' in d && d.renderer === 1);

function PrivateAttachment({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  async function open() {
    if (!portalDb || loading) return;
    setLoading(true); setFailed(false);
    const { data, error } = await portalDb.storage.from('customer-designs').createSignedUrl(path, 60);
    setLoading(false);
    if (error || !data?.signedUrl) { setFailed(true); return; }
    setUrl(data.signedUrl);
  }
  return <div>
    <small>Adjunto del cliente</small>{' '}
    {!url && <button type="button" className="order-text" disabled={loading} onClick={open}>{loading ? 'Cargando…' : 'Ver adjunto'}</button>}
    {failed && <small role="alert">No se pudo cargar el adjunto.</small>}
    {url && <div><img src={url} alt="Adjunto del cliente" style={{ maxWidth: '120px', maxHeight: '120px', objectFit: 'contain' }} /></div>}
  </div>;
}
type History = { status: string; created_at: string };
type RequestedProduct = { quote_id: string; product_name: string; quantity: number;
  requested_size: string | null; requested_color: string | null };
type Quote = { id: string; quote_number: string; status: string; total: number | null; valid_until: string | null;
  created_at?: string; customer_notes: string | null; items: Item[] | null; history?: History[]; delivery_method?: string;
  effective_status?: string; order_number?: string | null; order_id?: string | null;
  subtotal?: number | null; discount_amount?: number | null; shipping_amount?: number | null;
  batches?: BatchRow[]; request?: RequestedProduct };
type Order = { id: string; order_number: string; quote_id?: string; status: string; total: number; subtotal?: number;
  discount_amount?: number; shipping_amount?: number; items: Item[] | null; created_at?: string; history?: History[];
  delivery_method?: string } & ShippingDetails;
type Activity = { quotes: Quote[]; orders: Order[]; has_more?: boolean };
const amounts = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' });
const date = (value: string) => new Date(value).toLocaleString('es-BO', { timeZone: 'America/La_Paz' });
const quoteLabels: Record<string, string> = { submitted: 'Recibida', under_review: 'En revisión', sent: 'Oferta disponible',
  approved: 'Aprobada', rejected: 'Rechazada', expired: 'Vencida', cancelled: 'Cancelada' };
const quoteGuidance: Record<string, string> = {
  submitted: 'El taller recibió tu solicitud y pronto la revisará.',
  under_review: 'El taller está preparando tu oferta.',
  sent: 'Revisa el detalle y el precio. Luego puedes aprobar o rechazar la oferta.',
  approved: 'Aprobaste la oferta. El taller puede convertirla en pedido.',
  rejected: 'Rechazaste esta oferta. Puedes preparar una nueva solicitud.',
  expired: 'La oferta venció. Puedes solicitar una nueva cotización.',
  cancelled: 'Esta solicitud fue cancelada.',
};
const printItemColumns = ['Prenda', 'Color', 'Talla', 'Cantidad'];
const printableItems = (items: Item[] | null) => (items ?? []).map(item => [item.name, item.color, item.size, item.quantity]);

function ActivityPrint({ label, run }: { label: string; run: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div><button type="button" className="portal-secondary" aria-disabled={busy} onClick={async () => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try { await run(); }
    catch { setError(true); }
    finally { setBusy(false); }
  }}>{busy ? 'Preparando impresión…' : label}</button>
    {error && <p role="alert">No se pudo abrir la impresión. Intenta de nuevo.</p>}
  </div>;
}

function activityHistory(history: History[] | undefined, labels: Record<string, string>) {
  return { title: 'Historial de estados', columns: ['Fecha', 'Estado'], rows: (history ?? []).map(event =>
    [printDate(event.created_at), labels[event.status] ?? event.status]) };
}

function printCustomerQuote(quote: Quote, status: string) {
  const rows = printableItems(quote.items);
  if (!rows.length) {
    rows.push(...(quote.batches ?? []).flatMap(batch => Object.entries(batch.sizes).map(([size, units]) =>
      [batch.product_name, batch.color ?? 'Por definir', size === 'TALLER' ? 'Por definir' : size, units])));
    if (!rows.length && quote.request) rows.push([quote.request.product_name, quote.request.requested_color ?? 'Por definir',
      quote.request.requested_size ?? 'Por definir', quote.request.quantity]);
  }
  const facts: [string, unknown][] = [['Fecha', printDate(quote.created_at)], ['Estado', quoteLabels[status] ?? status],
    ['Entrega', deliveryDescription(quote.delivery_method)]];
  if (quote.order_number) facts.push(['Pedido', quote.order_number]);
  if (quote.total !== null) {
    if (quote.subtotal != null) facts.push(['Subtotal', amounts.format(quote.subtotal)],
      ['Descuento', amounts.format(quote.discount_amount ?? 0)], ['Envío', amounts.format(quote.shipping_amount ?? 0)]);
    facts.push(['Total', amounts.format(quote.total)], ['Vigencia', quote.valid_until]);
  }
  return printDocument({
    title: `${quote.total === null ? 'Solicitud de cotización' : 'Cotización'} ${quote.quote_number}`,
    facts, notes: quote.customer_notes ? [quote.customer_notes] : [],
    tables: [{ title: 'Prendas', columns: printItemColumns, rows }, activityHistory(quote.history, quoteLabels)],
  });
}
function ItemList({ items, previewLabel }: { items: Item[] | null; previewLabel: string }) {
  return items?.length ? <ul className="client-activity-items">{items.map((item, index) => <li key={index}>
    {item.quantity} × {item.name} · {item.color} · {item.size}
    {isColorDesign(item.customization) && portalDb && <div><small>{item.customization.color.toLowerCase() === item.color.toLowerCase()
      ? previewLabel : 'Vista previa del diseño de referencia'}</small><GarmentPreview design={item.customization}
      imageUrl={portalDb.storage.from('product-images').getPublicUrl(item.customization.image_path).data.publicUrl} /></div>}
    {item.customization?.attachment?.path && <PrivateAttachment path={item.customization.attachment.path} />}
  </li>)}</ul> : null;
}
function Timeline({ history, labels }: { history?: History[]; labels: Record<string, string> }) {
  return history?.length ? <details><summary>Ver historial</summary><ol className="client-timeline">
    {history.map((event, index) => <li key={index}><strong>{labels[event.status] ?? event.status}</strong><time dateTime={event.created_at}>{date(event.created_at)}</time></li>)}
  </ol></details> : null;
}

function OrderSummary({ order }: { order: Order }) {
  const stages = ['confirmed', 'in_production', 'quality_check', 'ready', 'delivered'];
  return <>
    <div className="activity-card-header"><div><span className="activity-card-type">PEDIDO</span><h3>{order.order_number}</h3>
      {order.created_at && <time dateTime={order.created_at}>{date(order.created_at)}</time>}</div>
      <span className="activity-status" data-status={order.status}>{orderLabels[order.status] ?? order.status}</span></div>
    {stages.includes(order.status) && <div className="order-stage"><span>Etapa actual</span><ol aria-label="Etapas del pedido">{stages.map(stage => <li key={stage} aria-current={stage === order.status ? 'step' : undefined}><span aria-hidden="true" />{orderLabels[stage] ?? stage}</li>)}</ol></div>}
    <div className="activity-card-overview"><div><span>Total del pedido</span><strong>{amounts.format(order.total)}</strong></div>
      <div><span>Entrega</span><strong>{deliveryDescription(order.delivery_method, order)}</strong></div></div>
    <details className="activity-details"><summary>Ver detalle del pedido</summary><div className="activity-details-content">
    <ItemList items={order.items} previewLabel="Vista previa del pedido" />
    {order.subtotal !== undefined && <p>Prendas y personalización: {amounts.format(order.subtotal)}<br />
      Descuento: {amounts.format(order.discount_amount ?? 0)} · Envío: {amounts.format(order.shipping_amount ?? 0)}</p>}
    <Timeline history={order.history} labels={orderLabels} />
    <ActivityPrint label="Imprimir pedido e historial" run={() => printDocument({
      title: `Pedido ${order.order_number}`,
      facts: [['Fecha', printDate(order.created_at)], ['Estado', orderLabels[order.status] ?? order.status],
        ['Entrega', deliveryDescription(order.delivery_method, order)],
        ...(order.subtotal === undefined ? [] : [
          ['Subtotal', amounts.format(order.subtotal)], ['Descuento', amounts.format(order.discount_amount ?? 0)],
          ['Envío', amounts.format(order.shipping_amount ?? 0)],
        ] as [string, string][]), ['Total', amounts.format(order.total)]],
      tables: [{ title: 'Prendas', columns: printItemColumns, rows: printableItems(order.items) },
        activityHistory(order.history, orderLabels)],
    })} /></div></details>
  </>;
}
export function CustomerActivity({ onSelectCatalog }: { onSelectCatalog: () => void }) {
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState('');
  const [orderDetail, setOrderDetail] = useState<Order | null>(null);
  const [orderError, setOrderError] = useState('');
  const [orderRetry, setOrderRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setOrderDetail(null); setOrderError('');
    if (selectedOrder) {
      portalRpc<Order>('customer_order_detail', { p_order_id: selectedOrder })
        .then(order => { if (active) setOrderDetail(order); })
        .catch(error => { if (active) setOrderError(error.message); });
    }
    return () => { active = false; };
  }, [selectedOrder, orderRetry, refresh]);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setBusy(true); setError('');
    portalRpc<Activity>('customer_activity', { p_limit: 20, p_offset: offset }).then(async data => {
      const pending = data.quotes.filter(quote => !quote.items?.length);
      if (data.quotes.length && portalDb) {
        const ids = data.quotes.map(quote => quote.id);
        const [legacy, bulk] = await Promise.all([
          pending.length ? portalDb.from('quote_product_requests')
            .select('quote_id,product_name,quantity,requested_size,requested_color')
            .in('quote_id', pending.map(quote => quote.id)) : null,
          portalDb.from('quote_batches').select('quote_id,product_name,sizes,color,design')
            .in('quote_id', ids).order('position'),
        ]);
        const byQuote = new Map((legacy?.data ?? []).map(request => [request.quote_id, request]));
        for (const quote of data.quotes) {
          quote.batches = (bulk.data ?? []).filter(batch => batch.quote_id === quote.id);
          quote.request = byQuote.get(quote.id);
        }
        if (active && (legacy?.error || bulk.error)) setError('No pudimos cargar la selección original. Intenta nuevamente.');
      }
      if (active) setActivity(current => offset && current ? { ...data,
        quotes: [...current.quotes.filter(q => !data.quotes.some(n => n.id === q.id)), ...data.quotes],
        orders: [...current.orders.filter(o => !data.orders.some(n => n.id === o.id)), ...data.orders] } : data);
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [refresh, offset]);
  async function respond(id: string, approve: boolean) {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await portalRpc('respond_to_quote', { p_quote_id: id, p_approve: approve });
      setMessage(approve ? 'Oferta aprobada. El taller puede convertirla en pedido.' : 'Oferta rechazada.');
      setOffset(0); setRefresh(v => v + 1);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <section className="portal-stack client-activity" aria-label="Mi actividad">
    <div className="activity-intro"><p className="portal-kicker">TU ESPACIO</p><h1>Mis cotizaciones y pedidos</h1><p>Consulta tus solicitudes, responde a las ofertas y sigue el avance de tus pedidos.</p></div>
    <div className="portal-actions"><button className="portal-secondary" disabled={busy} onClick={() => { setOffset(0); setRefresh(v => v + 1); }}>Actualizar actividad</button>
      <button onClick={onSelectCatalog}>Ver catálogo</button></div>
    {activity && <nav className="activity-jump" aria-label="Secciones de mi actividad"><button type="button" onClick={() => document.getElementById('mis-cotizaciones')?.scrollIntoView({ block: 'start' })}>Cotizaciones <span>{activity.quotes.length}</span></button><button type="button" onClick={() => document.getElementById('mis-pedidos')?.scrollIntoView({ block: 'start' })}>Pedidos <span>{activity.orders.length}</span></button></nav>}
    {busy && <p role="status">Consultando tu actividad…</p>}
    {error && <p role="alert" className="portal-error">{error} <button disabled={busy} onClick={() => setRefresh(v => v + 1)}>Reintentar actividad</button></p>}
    {message && <p role="status">{message}</p>}
    {activity && <><div className="activity-section-heading" id="mis-cotizaciones"><div><p className="portal-kicker">SOLICITUDES Y OFERTAS</p><h2>Mis cotizaciones</h2><p>Revisa el estado de tus solicitudes y las ofertas del taller.</p></div><span>{activity.quotes.length} {activity.quotes.length === 1 ? 'cotización' : 'cotizaciones'}</span></div>
      {!activity.quotes.length && <p>Aún no tienes solicitudes. Elige una prenda para comenzar.</p>}
      <div className="activity-list">{activity.quotes.map(quote => {
        const status = effectiveQuoteStatus(quote.effective_status ?? quote.status, quote.valid_until);
        const order = activity.orders.find(row => row.id === quote.order_id || row.quote_id === quote.id);
        const orderNumber = quote.order_number ?? order?.order_number;
        return <article className="portal-card activity-card" key={quote.id}>
        <div className="activity-card-header"><div><span className="activity-card-type">COTIZACIÓN</span><h3>{quote.quote_number}</h3>
          {quote.created_at && <time dateTime={quote.created_at}>{date(quote.created_at)}</time>}</div>
          <span className="activity-status" data-status={orderNumber ? 'converted' : status}>{orderNumber ? 'Convertida en pedido' : quoteLabels[status] ?? status}</span></div>
        <p className="activity-guidance">{orderNumber ? 'Tu oferta se convirtió en pedido. Consulta su avance a continuación.' : (quoteGuidance[status] ?? 'Consulta el detalle y el historial de tu solicitud.')}</p>
        <div className="activity-card-overview"><div><span>Importe de la oferta</span><strong>{quote.total !== null && quote.total !== undefined ? amounts.format(quote.total) : 'Por confirmar'}</strong></div>
          <div><span>Entrega</span><strong>{deliveryDescription(quote.delivery_method)}</strong></div>
          {quote.total != null && quote.valid_until && <div><span>Válida hasta</span><strong>{quote.valid_until}</strong></div>}</div>
        {orderNumber && (order ? <button className="portal-secondary" onClick={() => {
          const card = document.getElementById('pedido-' + order.id);
          card?.focus({ preventScroll: true });
          card?.scrollIntoView({ block: 'start' });
        }}>Ver pedido {orderNumber}</button> : quote.order_id
          ? <button className="portal-secondary" onClick={() => {
            setSelectedOrder(quote.order_id!); setOrderRetry(value => value + 1);
          }}>Ver pedido {orderNumber}</button> : <p>Pedido {orderNumber}</p>)}
        {selectedOrder && selectedOrder === quote.order_id && <section aria-label="Detalle del pedido" className="portal-card">
          <button className="portal-secondary" onClick={() => setSelectedOrder('')}>Cerrar detalle</button>
          {orderError ? <p role="alert">{orderError}{' '}
            <button className="portal-secondary" onClick={() => setOrderRetry(value => value + 1)}>Reintentar pedido</button>
          </p> : orderDetail?.id === selectedOrder ? <OrderSummary order={orderDetail} /> : <p role="status">Consultando pedido.</p>}
        </section>}
        {status === 'sent' && <div className="activity-response"><p>¿La oferta se ajusta a lo que necesitas?</p><div className="portal-actions">
          <button disabled={busy} onClick={() => respond(quote.id, true)}>Aprobar oferta</button>
          <button disabled={busy} className="portal-secondary" onClick={() => respond(quote.id, false)}>Rechazar oferta</button>
        </div></div>}
        <details className="activity-details"><summary>Ver detalle de la cotización</summary><div className="activity-details-content">
        <ItemList items={quote.items} previewLabel="Vista previa de la oferta" />
        {!!quote.batches?.length && <details open={!quote.items?.length}><summary>Selección original</summary>
          {quote.batches.map((batch, index) => <div key={index}><strong>{batch.product_name}</strong>
            <p>{breakdown(batch.sizes)} · {batch.color ?? 'Color por definir'}</p>
            {isColorDesign(batch.design) && portalDb && <GarmentPreview design={batch.design}
              imageUrl={portalDb.storage.from('product-images').getPublicUrl(batch.design.image_path).data.publicUrl} />}
            {batch.design?.attachment?.path && <PrivateAttachment path={batch.design.attachment.path} />}
          </div>)}</details>}
        {quote.request && <div>
          <p><strong>{quote.request.quantity} × {quote.request.product_name}</strong></p>
          <p>{quote.request.requested_size || 'Talla por confirmar'} · {quote.request.requested_color || 'Color por confirmar'}</p>
        </div>}
        {quote.customer_notes && <p>{quote.customer_notes}</p>}
        {quote.subtotal != null && <p>Subtotal: {amounts.format(quote.subtotal)}<br />
          Descuento: {amounts.format(quote.discount_amount ?? 0)} · Envío: {amounts.format(quote.shipping_amount ?? 0)}</p>}
        <Timeline history={quote.history} labels={quoteLabels} />
        <ActivityPrint label={quote.total === null ? 'Imprimir solicitud e historial' : 'Imprimir cotización e historial'}
          run={() => printCustomerQuote(quote, status)} />
        </div></details>
      </article>;
      })}</div>
      <div className="activity-section-heading" id="mis-pedidos"><div><p className="portal-kicker">SEGUIMIENTO</p><h2>Mis pedidos</h2><p>Consulta el estado y la información de entrega de cada pedido.</p></div><span>{activity.orders.length} {activity.orders.length === 1 ? 'pedido' : 'pedidos'}</span></div>{!activity.orders.length && <p>Aún no tienes pedidos. Aquí aparecerán cuando el taller confirme tu oferta aprobada.</p>}
      <div className="activity-list">{activity.orders.map(order => <article className="portal-card activity-card" key={order.id} id={'pedido-' + order.id} tabIndex={-1}>
        <OrderSummary order={order} />
      </article>)}</div>
      {activity.has_more && <button disabled={busy || !!error} onClick={() => setOffset(v => v + 20)}>Cargar más actividad</button>}
    </>}
  </section>;
}
