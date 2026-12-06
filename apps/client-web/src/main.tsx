import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { orderLabels, PortalAuth, portalDb, portalRpc, usePortalSession } from '@textilflow/shared/portal';
import '@textilflow/shared/portal.css';
import './client.css';
import { loadCatalog, type Variant } from './catalog';
type Line = { variant: Variant; quantity: number };
type Item = { name: string; color: string; size: string; quantity: number };
type Quote = {
  id: string; quote_number: string; status: string; total: number | null; valid_until: string | null;
  customer_notes: string | null; items: Item[] | null;
};
type Order = { id: string; order_number: string; status: string; total: number; items: Item[] | null };
type Activity = { quotes: Quote[]; orders: Order[] };

const amounts = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' });
const quoteLabels: Record<string, string> = {
  submitted: 'Recibida', under_review: 'En revisión', sent: 'Oferta disponible', approved: 'Aprobada',
  rejected: 'Rechazada', expired: 'Vencida', cancelled: 'Cancelada',
};

function ItemList({ items }: { items: Item[] | null }) {
  return items?.length ? <ul>{items.map((item, index) =>
    <li key={index}>{item.quantity} × {item.name} · {item.color} · {item.size}</li>)}</ul> : null;
}

function CustomerActivity({ onSelectCatalog }: { onSelectCatalog: () => void }) {
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setBusy(true);
    portalRpc<Activity>('customer_activity')
      .then(data => { if (active) { setActivity(data); setError(''); } })
      .catch(problem => { if (active) setError(problem.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [refresh]);

  async function respond(id: string, approve: boolean) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await portalRpc('respond_to_quote', { p_quote_id: id, p_approve: approve });
      setMessage(approve ? 'Oferta aprobada. El taller puede convertirla en pedido.' : 'Oferta rechazada.');
      setRefresh(value => value + 1);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return <section className="portal-stack" aria-label="Mi actividad">
    <div className="portal-actions">
      <button type="button" className="portal-secondary" disabled={busy}
        onClick={() => setRefresh(value => value + 1)}>Actualizar actividad</button>
      <button type="button" onClick={onSelectCatalog}>Ver catálogo</button>
    </div>
    {busy && <p role="status">Consultando tu actividad…</p>}
    {error && <p role="alert" className="portal-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    {activity && <>
      <h2>Mis cotizaciones</h2>
      {activity.quotes.length === 0 && <p className="portal-muted">Aún no tienes solicitudes.</p>}
      <div className="portal-grid">{activity.quotes.map(quote =>
        <article className="portal-card" key={quote.id}>
          <h3>{quote.quote_number}</h3>
          <span className="portal-badge">{quoteLabels[quote.status] ?? quote.status}</span>
          <ItemList items={quote.items} />
          {quote.customer_notes && <p>{quote.customer_notes}</p>}
          {quote.total !== null && <p><strong>{amounts.format(quote.total)}</strong></p>}
          {quote.total !== null && quote.valid_until && <p>Válida hasta {quote.valid_until}</p>}
          {quote.status === 'sent' && <div className="portal-actions">
            <button disabled={busy} onClick={() => respond(quote.id, true)}>Aprobar oferta</button>
            <button disabled={busy} className="portal-secondary" onClick={() => respond(quote.id, false)}>Rechazar oferta</button>
          </div>}
        </article>)}</div>
      <h2>Mis pedidos</h2>
      {activity.orders.length === 0 && <p className="portal-muted">Aún no tienes pedidos.</p>}
      <div className="portal-grid">{activity.orders.map(order =>
        <article className="portal-card" key={order.id}>
          <h3>{order.order_number}</h3>
          <span className="portal-badge">{orderLabels[order.status] ?? order.status}</span>
          <ItemList items={order.items} />
          <p><strong>{amounts.format(order.total)}</strong></p>
        </article>)}</div>
    </>}
  </section>;
}

function App() {
  const session = usePortalSession();
  const [section, setSection] = useState<'catalog' | 'activity'>('catalog');
  const [showLogin, setShowLogin] = useState(false);
  const [variants, setVariants] = useState<Variant[] | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [size, setSize] = useState('');
  const [sort, setSort] = useState('name');
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const operation = useRef<{ body: string; id: string } | null>(null);

  useEffect(() => {
    if (!portalDb) return;
    let active = true;
    loadCatalog()
      .then(data => { if (active) { setVariants(data); setCatalogError(''); } })
      .catch(problem => { if (active) setCatalogError(problem.message); });
    return () => { active = false; };
  }, [catalogRefresh]);

  function add(variant: Variant) {
    setLines(current => current.some(line => line.variant.variant_id === variant.variant_id)
      ? current : [...current, { variant, quantity: 1 }]);
  }

  async function requestQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || lines.length === 0 || submitting) return;
    setSubmitting(true);
    setError('');
    setMessage('');
    const items = lines.map(({ variant, quantity }) => ({ variant_id: variant.variant_id, quantity }));
    const body = JSON.stringify([items, notes.trim()]);
    try {
      if (operation.current?.body !== body) operation.current = { body, id: crypto.randomUUID() };
      await portalRpc('customer_request_quote', {
        p_request_id: operation.current.id, p_lines: items, p_notes: notes,
      });
      operation.current = null;
      setLines([]);
      setNotes('');
      setMessage('Solicitud enviada al taller.');
      setSection('activity');
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    const result = await portalDb?.auth.signOut({ scope: 'local' });
    if (result?.error) { setError('No se pudo cerrar la sesión.'); return; }
    operation.current = null;
    setLines([]);
    setNotes('');
    setMessage('');
    setError('');
    setShowLogin(false);
    setSection('catalog');
  }

  const filter = search.trim().toLocaleLowerCase('es-BO');
  const visible = variants?.filter(v => (!category || v.category === category) && (!size || v.size === size)
    && [v.product_name, v.color, v.size, v.category].some(value => value.toLocaleLowerCase('es-BO').includes(filter)))
    .sort((a, b) => sort === 'low' ? a.base_price - b.base_price
      : sort === 'high' ? b.base_price - a.base_price : a.product_name.localeCompare(b.product_name, 'es'));
  const categories = [...new Set(variants?.map(v => v.category))];
  const sizes = [...new Set(variants?.map(v => v.size))];
  const featured = variants?.find(v => v.image_path);
  const estimate = lines.reduce((total, line) =>
    total + (Number.isFinite(line.quantity) ? line.quantity * line.variant.base_price : 0), 0);

  return <main className="portal-shell client-shell">
    <a className="client-skip" href="#catalog-title">Ir al contenido</a>
    <header className="client-header">
      <button className="client-brand" onClick={() => setSection('catalog')} aria-label="TextilFlow, inicio">
        <span className="client-mark">TF</span><span>TEXTIL<br />FLOW<small>HECHO PARA TI</small></span>
      </button>
      <nav aria-label="Navegación del portal" className="client-nav">
        <button aria-current={section === 'catalog' ? 'page' : undefined} onClick={() => setSection('catalog')}>Catálogo</button>
        {session && <button aria-current={section === 'activity' ? 'page' : undefined}
          onClick={() => setSection('activity')}>Mis cotizaciones y pedidos</button>}
      </nav>
      <button className="portal-secondary client-bag" onClick={() => {
        setSection('catalog');
        requestAnimationFrame(() => document.getElementById('request-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }}>Mi selección <span>{lines.length}</span></button>
      {session ? <button className="portal-secondary" disabled={submitting} onClick={signOut}>Cerrar sesión</button>
        : portalDb && session === null && <button className="portal-secondary"
          onClick={() => setShowLogin(value => !value)}>{showLogin ? 'Ocultar acceso' : 'Acceder'}</button>}
    </header>
    {!portalDb && <p role="alert" className="portal-error">El catálogo está temporalmente fuera de servicio. Intenta nuevamente más tarde.</p>}
    {showLogin && session === null && <div className="client-access"><div>
      <p className="portal-kicker">Tu espacio TextilFlow</p><h2>Cada idea empieza<br />con una prenda.</h2>
      <p>Accede para enviar tu selección al taller y seguir tus cotizaciones y pedidos.</p>
    </div><PortalAuth allowSignUp /></div>}
    {error && <p role="alert" className="portal-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    {session && section === 'activity' ? <CustomerActivity key={session.user.id} onSelectCatalog={() => setSection('catalog')} />
      : <>
        <section className="client-hero" aria-labelledby="client-title">
          <div className="client-hero-copy"><p className="portal-kicker">TextilFlow · Colección personalizable</p>
            <h1 id="client-title">Tu estilo.<br /><em>Tu propia historia.</em></h1>
            <p>Encuentra tu prenda, elige tu talla y cuéntanos cómo quieres hacerla tuya. Nosotros nos encargamos de darle forma.</p>
            <a className="client-link-button" href="#catalog-title">Explorar prendas <span aria-hidden="true">↗</span></a>
            <span className="client-hero-note">De tu selección al taller, en un solo lugar.</span>
          </div>
          <div className="client-hero-visual">
            {featured?.image_path && portalDb ? <img
              src={portalDb.storage.from('product-images').getPublicUrl(featured.image_path).data.publicUrl}
              alt={featured.product_name} width={640} height={640} />
              : <span className="client-monogram" aria-hidden="true">TF</span>}
            <div className="client-hero-caption"><span>Una base para tus ideas</span><strong>{featured?.product_name ?? 'Prendas con identidad'}</strong></div>
          </div>
        </section>
        <div className="client-steps" aria-label="Cómo solicitar tu prenda">
          <p><span>01</span> Elige tus prendas</p><p><span>02</span> Cuéntanos tu idea</p><p><span>03</span> Recibe tu cotización</p>
        </div>
        <div className="client-shop">
        <section className="portal-stack client-catalog" aria-labelledby="catalog-title">
          <div className="client-section-heading"><div><p className="portal-kicker">Encuentra tu próxima prenda</p>
            <h2 id="catalog-title" tabIndex={-1}>Catálogo</h2></div><span aria-live="polite">{visible ? `${visible.length} variantes` : 'Colección TextilFlow'}</span></div>
          <div className="client-filters">
            <label>Buscar prendas<input type="search" placeholder="Nombre, color o talla…" value={search} onChange={e => setSearch(e.target.value)} /></label>
            <label>Talla<select aria-label="Talla" value={size} onChange={e => setSize(e.target.value)}><option value="">Todas</option>
              {sizes.map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Ordenar por<select aria-label="Ordenar por" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="name">Nombre</option><option value="low">Menor precio</option><option value="high">Mayor precio</option>
            </select></label>
          </div>
          <div className="client-categories" aria-label="Categorías">
            <button aria-pressed={!category} onClick={() => setCategory('')}>Todas las prendas</button>
            {categories.map(value => <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{value}</button>)}
          </div>
          {catalogError ? <div className="portal-actions">
            <p role="alert" className="portal-error">{catalogError}</p>
            <button onClick={() => setCatalogRefresh(value => value + 1)}>Reintentar catálogo</button>
          </div> : !portalDb ? null : visible === undefined ? <p role="status">Cargando catálogo…</p> : visible.length === 0
            ? <div className="client-empty">{variants?.length ? <>
              <h3>No encontramos prendas para esta selección.</h3><p>Prueba otra categoría, talla o palabra.</p>
              <button className="portal-secondary" onClick={() => { setSearch(''); setCategory(''); setSize(''); }}>Limpiar filtros</button>
            </> : <><h3>Estamos preparando nuestra colección.</h3><p>Aún no hay prendas disponibles en el catálogo público.</p>
              <button className="portal-secondary" onClick={() => setCatalogRefresh(value => value + 1)}>Actualizar catálogo</button></>}</div> : <div className="portal-grid client-products">
              {visible.map(variant => <article key={variant.variant_id} className="portal-card client-product">
                <div className="client-product-image">{portalDb && variant.image_path ? <img className="portal-product-photo"
                  src={portalDb.storage.from('product-images').getPublicUrl(variant.image_path).data.publicUrl}
                  alt={`${variant.product_name} · ${variant.color}`} width={640} height={640} loading="lazy" />
                  : <span className="client-no-photo">Fotografía pendiente</span>}
                  {variant.allows_customization && <span className="client-custom">Personalizable</span>}
                </div>
                <div className="client-product-info">
                <span className="portal-badge">{variant.category}</span>
                <h3>{variant.product_name}</h3>
                <p>{variant.color} · {variant.size}</p>
                {variant.description && <p className="portal-muted">{variant.description}</p>}
                <p className="client-price">{amounts.format(variant.base_price)} <small>/ unidad</small></p>
                <p className="portal-muted">Mínimo por producto: {variant.min_quantity}
                  {variant.max_quantity !== null && ` · Máximo: ${variant.max_quantity}`}</p>
                <button type="button" disabled={submitting || lines.length >= 30
                  || lines.some(line => line.variant.variant_id === variant.variant_id)}
                  onClick={() => add(variant)}>Agregar a cotización</button>
                </div>
              </article>)}
            </div>}
        </section>
        <aside className="portal-card client-selection" aria-labelledby="request-title">
          <p className="portal-kicker">De la idea a la prenda</p>
          <h2 id="request-title" tabIndex={-1}>Tu selección</h2>
          {!lines.length ? <div className="client-empty-selection"><span aria-hidden="true">＋</span>
            <p>Empieza por una prenda que te guste.</p><small>Agrega tallas y cantidades para solicitar una cotización al taller.</small></div> :
          <form onSubmit={requestQuote}>
            {lines.map(({ variant, quantity }) => <div className="client-selected-line" key={variant.variant_id}>
              <label>{variant.product_name} · {variant.color} · {variant.size}
                <input type="number" min={1} max={100000} step={1} required disabled={submitting}
                  value={Number.isNaN(quantity) ? '' : quantity}
                  onChange={e => {
                    const count = e.target.valueAsNumber;
                    setLines(current => current.map(line => line.variant.variant_id === variant.variant_id
                      ? { ...line, quantity: count } : line));
                  }} />
              </label>
              <button type="button" className="portal-secondary" disabled={submitting}
                onClick={() => setLines(current => current.filter(line => line.variant.variant_id !== variant.variant_id))}>
                Quitar
              </button>
            </div>)}
            <label>Notas de personalización o entrega
              <textarea maxLength={500} placeholder="Describe el estampado, bordado o detalle que tienes en mente…" disabled={submitting} value={notes} onChange={e => setNotes(e.target.value)} />
            </label>
            <div className="client-estimate"><span>Importe de referencia</span><strong>{amounts.format(estimate)}</strong></div>
            <p className="portal-muted">El taller confirmará el precio final con tu personalización y entrega antes de que apruebes la oferta.</p>
            {session ? <button disabled={submitting}>{submitting ? 'Enviando…' : 'Enviar solicitud'}</button>
              : <button type="button" onClick={() => { setShowLogin(true); window.scrollTo(0, 0); }}>Acceder para enviar</button>}
          </form>}
        </aside>
        </div>
      </>}
    <footer className="client-footer"><strong>TEXTILFLOW</strong><span>Prendas con identidad. Ideas que toman forma.</span></footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
