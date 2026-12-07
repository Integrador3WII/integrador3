import { deliveryDescription, effectiveQuoteStatus, todayInBolivia } from '@textilflow/shared/commerce';
import { CustomerDesign } from './CustomerDesign';
import { useEffect,useState,type FormEvent } from 'react';
import { CatalogGate,Modal,Pagination } from './CatalogShared';
import { displayAmount,type OrderRow } from '../lib/adminOrders';
import { convertAdminQuote,getAdminQuote,listAdminQuotes,listQuoteHistory,moneyInput,quoteStates,sendAdminQuote,sendProductQuote,sendBulkOffer,prepareQuoteVariant,type BulkOffer } from '../lib/adminQuotes';
import PrintButton from './PrintButton';
import { collectPrintRows, printDate, printDocument } from '@textilflow/shared/printDocument';
const offerSizes = ['XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA'];
const message=(e:unknown)=>e instanceof Error?e.message:'No se pudo completar la operación.';
const customer=(row:OrderRow)=>String((row.customer as {full_name?:string}|null)?.full_name??row.customer_id??'Sin nombre');
function ServiceBreakdown({services}:{services:unknown}) {
  if(!Array.isArray(services)||!services.length)return null;
  const modes:Record<string,string>={flat:'importe fijo',per_item:'por prenda',per_unit:'por unidad de servicio'};
  return <ul>{services.map(service=><li key={service.id}>{service.service?.name??'Servicio'}: {displayAmount(service.unit_price_override??service.unit_price_snapshot??service.service?.unit_price)} ({modes[String(service.pricing_mode_snapshot??service.service?.pricing_mode)]??'Modalidad no disponible'}), unidades: {String(service.units)}</li>)}</ul>;
}
export default function QuoteManagement({ onOpenOrder }: { onOpenOrder?: (id: string) => void } = {}) {
  return <CatalogGate><Quotes onOpenOrder={onOpenOrder} /></CatalogGate>;
}
function Quotes({ onOpenOrder }: { onOpenOrder?: (id: string) => void }) {
  const [rows,setRows]=useState<OrderRow[]>([]),[count,setCount]=useState(0),[page,setPage]=useState(0);
  const [status,setStatus]=useState(''),[selected,setSelected]=useState<string|null>(null),[refresh,setRefresh]=useState(0);
  const [busy,setBusy]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let active=true;setBusy(true);setError('');listAdminQuotes(page,status).then(r=>{if(active){setRows(r.rows);setCount(r.count);}}).catch(e=>{if(active)setError(message(e));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[page,status,refresh]);
  return <section className="catalog-workspace" aria-labelledby="quotes-title">
    <div className="users-header"><div><p className="eyebrow">ADMIN WEB · COTIZACIONES</p><h1 id="quotes-title">Cotizaciones del taller</h1><p>Valora las solicitudes recibidas y convierte las ofertas aprobadas en pedidos.</p></div><button className="catalog-button" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Actualizar</button></div>
    <div className="catalog-toolbar"><label>Estado de cotización<select value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}}><option value="">Todos</option>{Object.entries(quoteStates).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
    {!busy && !error && count > 0 && <PrintButton label="Imprimir listado filtrado" run={async () => {
      const printable = await collectPrintRows(p => listAdminQuotes(p, status));
      await printDocument({ title: 'Listado de cotizaciones', facts: [['Estado', quoteStates[status] ?? 'Todos'], ['Resultados', printable.length]],
        tables: [{ title: 'Cotizaciones', columns: ['Número', 'Fecha', 'Cliente', 'Estado', 'Vigencia'],
          rows: printable.map(row => [row.quote_number, printDate(row.created_at), customer(row),
            quoteStates[effectiveQuoteStatus(String(row.status), row.valid_until as string | null)] ?? row.status, row.valid_until]) }] });
    }} />}
    {error&&<p role="alert">{error} <button className="catalog-button" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></p>}
    <div className="catalog-card"><div className="catalog-table-scroll"><table><caption className="sr-only">Solicitudes de cotización</caption><thead><tr><th>Cotización</th><th>Cliente</th><th>Estado</th><th>Vigencia</th><th>Acciones</th></tr></thead><tbody>{!busy&&!error&&rows.map(row=><tr key={row.id}><td data-label="Cotización">{String(row.quote_number??row.id)}</td><td data-label="Cliente">{customer(row)}</td><td data-label="Estado">{quoteStates[effectiveQuoteStatus(String(row.status), row.valid_until as string | null)] ?? String(row.status)}</td><td data-label="Vigencia">{String(row.valid_until??'Por definir')}</td><td data-label="Acciones"><button className="catalog-button" onClick={()=>setSelected(row.id)}>Ver cotización</button></td></tr>)}</tbody></table>{busy?<p role="status" className="catalog-empty">Consultando cotizaciones…</p>:!error&&!rows.length&&<p className="catalog-empty">No hay cotizaciones para esta consulta.</p>}</div><Pagination page={page} count={count} onPage={setPage} busy={busy||!!error}/></div>
    {selected&&<QuoteDetail id={selected} onOpenOrder={onOpenOrder} onClose={()=>setSelected(null)} onChanged={()=>setRefresh(v=>v+1)}/>}
  </section>;
}
type OfferLine = BulkOffer & { key: number; preparation?: string };
type QuoteDetailData = Awaited<ReturnType<typeof getAdminQuote>>;

function QuoteDetail({ id, onClose, onChanged, onOpenOrder }: {
  id: string; onClose: () => void; onChanged: () => void; onOpenOrder?: (id: string) => void;
}) {
  const [detail, setDetail] = useState<QuoteDetailData | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [discount, setDiscount] = useState('0');
  const [shipping, setShipping] = useState('0');
  const [until, setUntil] = useState('');
  const [offerSize, setOfferSize] = useState('');
  const [offerColor, setOfferColor] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offers, setOffers] = useState<OfferLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [convertedId, setConvertedId] = useState('');
  const [notice, setNotice] = useState('');
  const bulk = detail?.items.length === 0 && Boolean(detail.batches?.length);
  const pendingProduct = detail?.items.length === 0 ? detail.productRequest : null;
  const isDelivery = detail?.quote.delivery_method === 'delivery';
  const status = detail && effectiveQuoteStatus(String(detail.quote.status), detail.quote.valid_until as string | null);
  const editable = status === 'submitted' || status === 'under_review';
  const linkedId = detail?.linkedOrder?.id ?? convertedId;
  const validSplit = !bulk || detail?.batches.every(batch => !batch.sizes.TALLER ||
    offers.filter(offer => offer.position === batch.position && offer.requested === 'TALLER')
      .reduce((total, offer) => total + (offer.quantity ?? 0), 0) === batch.sizes.TALLER);

  useEffect(() => {
    let active = true;
    setError('');
    getAdminQuote(id).then(result => {
      if (!active) return;
      setDetail(result);
      setOffers((result.batches ?? []).flatMap(batch => Object.keys(batch.sizes).map(requested => ({
        position: batch.position, requested, size: requested === 'TALLER' ? '' : requested,
        color: batch.color ?? '', price: '', key: 0, quantity: requested === 'TALLER' ? batch.sizes[requested] : undefined,
      }))));
      setPrices(Object.fromEntries(result.items.map(item => [item.id, String(item.unit_price ?? '')])));
      setDiscount(String(result.quote.discount_amount ?? 0));
      setShipping(String(result.quote.shipping_amount ?? 0));
      setUntil(String(result.quote.valid_until ?? ''));
      const size = result.productRequest?.requested_size?.toUpperCase() ?? '';
      setOfferSize(offerSizes.includes(size) ? size : '');
      setOfferColor(result.productRequest?.requested_color?.slice(0, 50) ?? '');
      setOfferPrice('');
    }).catch(problem => { if (active) setError(message(problem)); });
    return () => { active = false; };
  }, [id, retry]);

  function quantity(offer: OfferLine) {
    return offer.quantity ?? detail?.batches.find(batch => batch.position === offer.position)?.sizes[offer.requested] ?? 0;
  }

  async function prepare(position: number | null, size: string, color: string, price: string, line?: OfferLine) {
    setSaving(true);
    setActionError('');
    try {
      const variant = await prepareQuoteVariant(id, position, size, color, price);
      const work = variant.mode === 'stock' ? 'Prenda terminada. Revisa el stock en Prendas terminadas.'
        : 'Fabricación bajo pedido. Configura su receta e insumos en Materiales y producción.';
      const description = variant.sku + ' · ' + work;
      setNotice(description);
      if (line) setOffers(current => current.map(offer => offer === line ? { ...offer, preparation: description } : offer));
    } catch (problem) {
      setActionError(message(problem));
    } finally {
      setSaving(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (saving || !validSplit) return;
    setSaving(true);
    setActionError('');
    const shippingPrice = isDelivery ? shipping : '0';
    try {
      if (bulk) await sendBulkOffer(id, offers.map(({ key: _key, preparation: _preparation, ...offer }) => offer), discount, shippingPrice, until);
      else if (pendingProduct) await sendProductQuote(id, offerSize, offerColor, offerPrice, discount, shippingPrice, until);
      else await sendAdminQuote(id, prices, discount, shippingPrice, until);
      setNotice('Oferta enviada. Sus precios quedan congelados.');
      setRetry(value => value + 1);
      onChanged();
    } catch (problem) {
      setActionError(message(problem));
    } finally {
      setSaving(false);
    }
  }

  async function convert() {
    if (saving || linkedId) return;
    setSaving(true);
    setActionError('');
    try {
      setConvertedId(await convertAdminQuote(id));
      setRetry(value => value + 1);
      onChanged();
    } catch (problem) {
      setActionError(message(problem));
    } finally {
      setSaving(false);
    }
  }

  let preview: number | null = null;
  if (detail && editable) {
    try {
      const cents = bulk ? offers.reduce((sum, offer) => sum + Math.round(moneyInput(offer.price) * 100) * quantity(offer), 0)
        : pendingProduct ? Math.round(moneyInput(offerPrice) * 100) * pendingProduct.quantity
        : detail.items.reduce((sum, item) => sum + Math.round(moneyInput(prices[item.id] ?? '') * 100) * Number(item.quantity)
            + Math.round(Number(item.customization_total) * 100), 0);
      preview = (cents - Math.round(moneyInput(discount) * 100) + Math.round(moneyInput(isDelivery ? shipping : '0') * 100)) / 100;
    } catch { preview = null; }
  }
  const address = detail?.address;

  return <Modal title={detail?.quote.quote_number ? String(detail.quote.quote_number) : 'Detalle de cotización'} onClose={onClose} busy={saving} workspace>
    {error ? <p role="alert">{error} <button className="catalog-button" onClick={() => setRetry(value => value + 1)}>Reintentar detalle</button></p>
      : !detail ? <p role="status">Cargando cotización…</p> : <>
      <p><strong>{String(detail.quote.quote_number)}</strong> · {linkedId ? 'Convertida en pedido' : quoteStates[status ?? '']}</p>
      <div className="catalog-toolbar">
        <PrintButton label={detail.quote.sent_at ? 'Imprimir cotización' : 'Imprimir solicitud'} run={() => printQuote(detail)} />
        <PrintButton label="Imprimir historial" run={async () => {
          const history = await collectPrintRows(p => listQuoteHistory(id, p));
          await printDocument({ title: `Historial de cotización ${String(detail.quote.quote_number)}`,
            facts: [['Cliente', customer(detail.quote)]], notes: ['Documento de uso interno.'],
            tables: [{ title: 'Cambios de estado', columns: ['Fecha', 'Estado anterior', 'Estado nuevo', 'Observación'],
              rows: history.map(row => [printDate(row.created_at), quoteStates[String(row.from_status)] ?? 'Creación',
                quoteStates[String(row.to_status)] ?? row.to_status, row.note]) }] });
        }} />
      </div>
      <div className="order-work-card">
      <h3>Resumen de la solicitud</h3>
      <p><strong>Cliente:</strong> {customer(detail.quote)}</p>
      <p>{String(detail.quote.customer_notes ?? 'Sin observaciones del cliente')}</p>
      <p>Entrega: {deliveryDescription(String(detail.quote.delivery_method ?? ''), {
        shipping_recipient_name: address?.recipient_name, shipping_phone: address?.phone,
        shipping_address: address?.address_line, shipping_neighborhood: address?.neighborhood,
        shipping_city: address?.city, shipping_department: address?.department, shipping_reference: address?.reference,
      })}</p>
      {linkedId && <p role="status">Pedido disponible: {detail.linkedOrder?.order_number ?? linkedId}.{' '}
        {onOpenOrder && <button className="catalog-button" onClick={() => onOpenOrder(linkedId)}>Abrir pedido</button>}
      </p>}
      </div>
      {!editable && Boolean(detail.batches?.length) && <details><summary>Selección original</summary>
        {detail.batches.map(batch => <div key={batch.position}>
          <p>{batch.product_name} · {Object.entries(batch.sizes).map(([size, units]) => units + ' ' + (size === 'TALLER' ? 'por definir' : size)).join(', ')} · {batch.color ?? 'Color por definir'}</p>
          <CustomerDesign value={batch.design} />
        </div>)}
      </details>}
      <form className="catalog-form" onSubmit={send}>
        <h3>{editable ? 'Preparar la oferta' : 'Prendas cotizadas'}</h3>
        <ol className="movement-history">{detail.items.map(item => {
          const variant = item.variant as { sku?: string; size_code?: string; color_name?: string; fulfillment_mode?: string; product?: { name?: string } } | null;
          const sku = String(item.sku_snapshot ?? variant?.sku ?? '');
          return <li key={item.id}>
            <strong>{String(item.product_name_snapshot ?? variant?.product?.name ?? (sku || 'Prenda'))}</strong>
            <p>{sku} · {String(item.size_snapshot ?? variant?.size_code ?? '')} · {String(item.color_snapshot ?? variant?.color_name ?? '')} · Cantidad: {String(item.quantity)} · Servicios: {displayAmount(item.customization_total)}</p>
            {editable && variant?.fulfillment_mode && <p>{variant.fulfillment_mode === 'made_to_order' ? 'Fabricación bajo pedido' : 'Prenda terminada'}</p>}
            <ServiceBreakdown services={item.services} />
            <CustomerDesign value={(item.design as { design_data?: unknown } | null)?.design_data}
              offeredColor={String(item.color_snapshot ?? variant?.color_name ?? '')} />
            {editable ? <label>Precio unitario {sku || item.id}<input inputMode="decimal" required disabled={saving}
              value={prices[item.id] ?? ''} onChange={event => setPrices(current => ({ ...current, [item.id]: event.target.value }))} /></label>
              : <p>Precio histórico: {displayAmount(item.unit_price)} · Total: {displayAmount(item.line_total)}</p>}
          </li>;
        })}</ol>
        {editable && bulk && detail.batches.map(batch => {
          const lines = offers.filter(offer => offer.position === batch.position);
          const deferred = Boolean(batch.sizes.TALLER);
          const assigned = lines.reduce((sum, line) => sum + quantity(line), 0);
          return <fieldset key={batch.position} className="catalog-form">
            <legend>{batch.product_name}</legend>
            <p>Color solicitado · {batch.color ?? 'Por definir con el taller'}</p>
            {!!batch.design && <><p>Vista de la solicitud original</p><CustomerDesign value={batch.design} /></>}
            {deferred && <p>{assigned} de {batch.sizes.TALLER} unidades distribuidas.</p>}
            {lines.map(line => {
              const change = (patch: Partial<OfferLine>) => setOffers(current => current.map(offer =>
                offer === line ? { ...offer, ...patch, preparation: undefined } : offer));
              return <fieldset key={line.requested + '-' + line.key}>
                <legend>{deferred ? 'Talla por definir' : quantity(line) + ' unidades · ' + line.requested}</legend>
                {deferred && <label>Unidades ofrecidas<input type="number" min="1" max={batch.sizes.TALLER} step="1" required disabled={saving}
                  value={line.quantity || ''} onChange={event => change({ quantity: Number(event.target.value) })} /></label>}
                <label>Talla ofrecida<select required value={line.size} disabled={saving} onChange={event => change({ size: event.target.value })}>
                  <option value="">Selecciona talla</option>{offerSizes.map(size => <option key={size}>{size}</option>)}
                </select></label>
                <label>Color ofrecido<input required minLength={2} maxLength={50} disabled={saving}
                  value={line.color} onChange={event => change({ color: event.target.value })} /></label>
                <label>Precio unitario (Bs)<input inputMode="decimal" required disabled={saving}
                  value={line.price} onChange={event => change({ price: event.target.value })} /></label>
                <button type="button" className="catalog-button" disabled={saving || !line.size || line.color.trim().length < 2 || !line.price}
                  onClick={() => prepare(line.position, line.size, line.color, line.price, line)}>Preparar variante</button>
                {line.preparation && <p>{line.preparation}</p>}
                {deferred && lines.length > 1 && <button type="button" className="catalog-button" disabled={saving}
                  onClick={() => setOffers(current => current.filter(offer => offer !== line))}>Quitar talla ofrecida</button>}
              </fieldset>;
            })}
            {deferred && <button type="button" className="catalog-button" disabled={saving || lines.length >= offerSizes.length}
              onClick={() => setOffers(current => [...current, { position: batch.position, requested: 'TALLER', size: '',
                color: batch.color ?? '', price: '', quantity: Math.max(0, batch.sizes.TALLER - assigned),
                key: Math.max(...lines.map(line => line.key)) + 1 }])}>Agregar talla ofrecida</button>}
          </fieldset>;
        })}
        {editable && pendingProduct && <fieldset className="catalog-form">
          <legend>Prenda solicitada</legend>
          <p><strong>{pendingProduct.product_name}</strong> · {pendingProduct.quantity} unidades</p>
          <p>Talla solicitada: {pendingProduct.requested_size || 'Por confirmar'} · Color solicitado: {pendingProduct.requested_color || 'Por confirmar'}</p>
          <label>Talla de la oferta<select required disabled={saving} value={offerSize} onChange={event => setOfferSize(event.target.value)}>
            <option value="">Elige la talla</option>{offerSizes.map(size => <option key={size} value={size}>{size === 'UNICA' ? 'Única' : size}</option>)}
          </select></label>
          <label>Color de la oferta<input required minLength={2} maxLength={50} disabled={saving} value={offerColor} onChange={event => setOfferColor(event.target.value)} /></label>
          <label>Precio unitario (Bs)<input inputMode="decimal" required disabled={saving} value={offerPrice} onChange={event => setOfferPrice(event.target.value)} /></label>
          <button type="button" className="catalog-button" disabled={saving || !offerSize || offerColor.trim().length < 2 || !offerPrice}
            onClick={() => prepare(null, offerSize, offerColor, offerPrice)}>Preparar variante</button>
        </fieldset>}
        {editable ? <>
          <label>Descuento (Bs)<input required inputMode="decimal" disabled={saving} value={discount} onChange={event => setDiscount(event.target.value)} /></label>
          {isDelivery ? <label>Envío (Bs)<input required inputMode="decimal" disabled={saving} value={shipping} onChange={event => setShipping(event.target.value)} /></label>
            : <p>Envío: {displayAmount(0)} por recojo en taller.</p>}
          <label>Válida hasta<input type="date" min={todayInBolivia()} required disabled={saving} value={until} onChange={event => setUntil(event.target.value)} /></label>
          <p>Total propuesto: {displayAmount(preview)}</p>
          <p className="catalog-help">Se verifica la disponibilidad al enviar y al convertir. La vigencia aplica a la respuesta del cliente. Al enviar se conservan las prendas y los importes presentados.</p>
          {!validSplit && <p>Completa la distribución de unidades por talla antes de enviar.</p>}
          <button className="catalog-button" disabled={saving || !validSplit || (!bulk && !pendingProduct && !detail.items.length)}>
            {saving ? 'Guardando…' : 'Enviar oferta al cliente'}
          </button>
        </> : <p>Subtotal: {displayAmount(detail.totals.subtotal)} · Descuento: {displayAmount(detail.totals.discount_amount)} · Envío: {displayAmount(detail.totals.shipping_amount)} · Total: {displayAmount(detail.totals.total)}</p>}
      </form>
      {status === 'approved' && !linkedId && <button className="catalog-button" disabled={saving} onClick={convert}>
        {saving ? 'Generando pedido…' : 'Convertir a pedido'}
      </button>}
      {actionError && <p role="alert">{actionError}</p>}
      {notice && <p role="status">{notice}</p>}
      <h3>Últimos 20 cambios</h3>
      <ol className="movement-history">{detail.history.map(row => <li key={row.id}>
        {quoteStates[String(row.from_status)] ?? 'Creación'} → {quoteStates[String(row.to_status)] ?? String(row.to_status)}
        <small>{new Date(String(row.created_at)).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })} · {String(row.changed_by ?? 'Sistema')}</small>
      </li>)}</ol>
    </>}
  </Modal>;
}

function printQuote(detail: QuoteDetailData) {
  const { quote, totals, items, batches, productRequest } = detail;
  const offered = Boolean(quote.sent_at);
  const rows = items.map(item => {
    const variant = item.variant as { product?: { name?: string }; sku?: string; size_code?: string; color_name?: string } | null;
    return [
      item.product_name_snapshot ?? variant?.product?.name ?? variant?.sku ?? 'Prenda',
      item.color_snapshot ?? variant?.color_name, item.size_snapshot ?? variant?.size_code, item.quantity,
      ...(offered ? [displayAmount(item.unit_price), displayAmount(item.customization_total), displayAmount(item.line_total)] : []),
    ];
  });
  if (!offered && !rows.length) {
    rows.push(...batches.flatMap(batch => Object.entries(batch.sizes).map(([size, units]) =>
      [batch.product_name, batch.color, size === 'TALLER' ? 'Por definir' : size, units])));
    if (!rows.length && productRequest) rows.push([productRequest.product_name, productRequest.requested_color,
      productRequest.requested_size, productRequest.quantity]);
  }
  const facts: [string, unknown][] = [
    ['Cliente', customer(quote)], ['Fecha', printDate(quote.created_at)],
    ['Estado', quoteStates[effectiveQuoteStatus(String(quote.status), quote.valid_until as string | null)] ?? quote.status],
    ['Entrega', deliveryDescription(String(quote.delivery_method ?? ''), {})],
  ];
  if (offered) facts.push(['Vigencia', quote.valid_until], ['Subtotal', displayAmount(totals.subtotal)],
    ['Descuento', displayAmount(totals.discount_amount)], ['Envío', displayAmount(totals.shipping_amount)], ['Total', displayAmount(totals.total)]);
  return printDocument({
    title: `${offered ? 'Cotización' : 'Solicitud de cotización'} ${String(quote.quote_number)}`,
    facts, notes: offered ? [] : ['Solicitud pendiente de oferta.'],
    tables: [{ title: 'Prendas', columns: ['Prenda', 'Color', 'Talla', 'Cantidad',
      ...(offered ? ['Precio unitario', 'Personalización', 'Subtotal'] : [])], rows }],
  });
}
