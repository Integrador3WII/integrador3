import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PortalAuth, portalDb, portalRpc, usePortalSession } from '@textilflow/shared/portal';
import '@textilflow/shared/portal.css';
import './client.css';
import './store.css';
import { loadCatalog, type Product } from './catalog';
import { StoreContact, StoreLanding } from './StoreLanding';
import { CustomerProfile, type Profile } from './Profile';
import { CustomerActivity } from './Activity';
import { GarmentWindow, StoreDialog } from './GarmentWindow';
import { breakdown, draftKey, emptyDraft, readDraft, sizes as garmentSizes, units, type Batch, type Draft } from './bulkDraft';

const amounts = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' });
const getRoute = () => window.location.hash.slice(1) || 'inicio';
const themeKey = 'textilflow-client-theme';
function initialDarkMode() {
  try {
    const stored = localStorage.getItem(themeKey);
    if (stored === 'dark' || stored === 'light') return stored === 'dark';
  } catch { /* La preferencia del navegador sigue disponible sin almacenamiento. */ }
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}
function App() {
  const session = usePortalSession();
  const [darkMode, setDarkMode] = useState(initialDarkMode);
  useEffect(() => {
    document.documentElement.dataset.clientTheme = darkMode ? 'dark' : 'light';
    try { localStorage.setItem(themeKey, darkMode ? 'dark' : 'light'); } catch { /* El tema sigue activo durante esta visita. */ }
  }, [darkMode]);
  const [route, setRoute] = useState(getRoute);
  const [access, setAccess] = useState<'login'|'register'|null>(null);
  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [size, setSize] = useState('');
  const [sort, setSort] = useState('name');
  const [editor, setEditor] = useState<{ product: Product; batch?: Batch } | null>(null);
  const [draft, setDraft] = useState(readDraft);
  const [account, setAccount] = useState<{ id: string; profile: Profile | null; error?: string } | null>(null);
  const [profileRetry, setProfileRetry] = useState(0);
  const sessionId = session?.user.id;
  const currentAccount = sessionId && account?.id === sessionId ? account : null;
  const profile = currentAccount?.profile;
  const profileError = currentAccount?.error;
  const customer = Boolean(profile);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [storageError,setStorageError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectionVisible, setSelectionVisible] = useState(false);
  const busy = useRef(false);
  const attemptedDraft = useRef<string | null>(null);
  const pendingFiles = useRef<Map<string, File>>(new Map());
  const catalogPage = ['catalog-title','catalogo','request-title'].includes(route);
  useEffect(() => {
    if (!catalogPage || !('IntersectionObserver' in window)) { setSelectionVisible(false); return; }
    const selection = document.getElementById('request-selection');
    if (!selection) return;
    const observer = new IntersectionObserver(([entry]) => setSelectionVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(selection);
    return () => observer.disconnect();
  }, [catalogPage]);
  function navigate(where: string) {
    if (where === getRoute()) { if(where==='request-title') document.getElementById(where)?.scrollIntoView(); return; }
    window.location.hash=where;
    setRoute(where);
  }
  useEffect(() => {
    const change = () => setRoute(getRoute());
    window.addEventListener('hashchange',change);
    return () => window.removeEventListener('hashchange',change);
  },[]);
  useEffect(()=>{
    const el = document.getElementById(route);
    if(el) { el.focus({preventScroll:true}); el.scrollIntoView({block:'start'}); }
    else window.scrollTo({top:0});
  },[route]);
  useEffect(()=>{
    try { localStorage.setItem(draftKey,JSON.stringify(draft)); setStorageError(false); }
    catch { setStorageError(true); }
  },[draft]);
  useEffect(()=>{
    function sync(e:StorageEvent) {
      if(e.key===draftKey && e.newValue && !busy.current) setDraft(readDraft());
    }
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  useEffect(()=>{
    if(draft.pending && session===null) setAccess('login');
  },[draft.pending,session]);
  function updateDraft(patch: Partial<Draft>) {
    setDraft(old=>({...old,...patch,id:crypto.randomUUID(),pending:false}));
    setError(''); setMessage('');
  }
  useEffect(() => {
    if (!portalDb) return;
    const controller = new AbortController();
    loadCatalog(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setCatalog(data);
        setCatalogError('');
      })
      .catch(problem => {
        if (!controller.signal.aborted) setCatalogError((problem as Error).message);
      });
    return () => controller.abort();
  }, [catalogRefresh, session?.user.id]);

  useEffect(() => {
    if (!sessionId || !portalDb) return;
    let active = true;
    portalRpc<Profile>('customer_profile').then(profileData => {
      if (active) setAccount({ id: sessionId, profile: profileData });
    }).catch((problem: { code?: string }) => {
      if (active) setAccount({ id: sessionId, profile: null,
        error: problem.code === '42501' ? 'Inicia sesión con una cuenta de cliente activa para cotizar.'
          : 'No pudimos verificar tu cuenta de cliente.' });
    });
    return () => { active = false; };
  }, [profileRetry, sessionId]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setCatalogRefresh(v => v + 1); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);


  useEffect(()=>{
    if (!sessionId || !customer || !draft.pending || busy.current || attemptedDraft.current === draft.id || !draft.batches.length) return;
    setAccess(null);
    const missingFile = draft.batches.find(batch => batch.pendingAttachment && !pendingFiles.current.has(batch.id));
    if (missingFile) {
      setDraft(old => ({ ...old, pending: false }));
      setError('Vuelve a adjuntar el diseño de «' + missingFile.name + '» o quítalo antes de enviar.');
      navigate('request-title');
      return;
    }
    if (draft.delivery==='delivery' && !profile?.address?.id) {
      if (profile || profileError) {
        setDraft(old=>({...old,pending:false}));
        setError('Completa la dirección y vuelve a tu selección para enviar el pedido.');
        navigate('request-title');
      }
      return;
    }
    // A profile or session update can rerun this effect during request cleanup.
    attemptedDraft.current = draft.id;
    busy.current=true; setSubmitting(true); setError('');
    (async () => {
      let nextBatches = draft.batches;
      for (let i = 0; i < nextBatches.length; i++) {
        const b = nextBatches[i];
        const file = pendingFiles.current.get(b.id);
        if (file && !b.design?.attachment && portalDb) {
          const { data: attachment, error: uploadError } = await portalDb.functions.invoke<{
            path: string; mime: 'image/png' | 'image/jpeg'; size: number;
          }>('customer-design-upload', {
            body: file, headers: { 'Content-Type': file.type.toLowerCase(), 'x-upload-id': b.id },
          });
          if (uploadError || !attachment?.path) {
            const response = uploadError?.context;
            const detail = response instanceof Response ? await response.json().catch(() => null) : null;
            throw new Error(detail?.error ?? 'No pudimos subir tu archivo de diseño. Inténtalo nuevamente.');
          }
          const updatedDesign = b.design ? { ...b.design, attachment } : { attachment };
          nextBatches = nextBatches.map(item =>
            item.id === b.id ? { ...item, design: updatedDesign, pendingAttachment: undefined } : item);
          setDraft(old => ({ ...old, batches: old.batches.map(item =>
            item.id === b.id ? { ...item, design: updatedDesign, pendingAttachment: undefined } : item) }));
          pendingFiles.current.delete(b.id);
        }
      }
      await portalRpc('customer_request_bulk_quote', {
        p_request_id: draft.id,
        p_lines: nextBatches.map(b => ({ product_id: b.productId, sizes: b.sizes, color: b.color, design: b.design })),
        p_notes: draft.notes.trim(),
        p_delivery_method: draft.delivery,
        p_delivery_address_id: draft.delivery === 'delivery' ? profile?.address?.id : null,
      });
    })().then(() => {
      pendingFiles.current.clear();
      setDraft(emptyDraft()); setMessage('Solicitud enviada al taller. Aquí puedes seguir tu cotización.'); navigate('actividad');
    }).catch((e: Error) => {
      setDraft(old => ({ ...old, pending: false })); setError(e.message); navigate('request-title');
    }).finally(() => { busy.current = false; setSubmitting(false); });
  }, [sessionId, customer, profile, profileError, draft]);
  useEffect(()=>{if(session)setAccess(null);},[session]);
  useEffect(()=>{
    if(message!=='Selección actualizada.') return;
    const timeout=window.setTimeout(()=>setMessage(''),6500);
    return ()=>window.clearTimeout(timeout);
  },[message,draft.id]);
  function submit(){
    if (!draft.batches.length || busy.current || (sessionId && !customer)) return;
    for(const productId of new Set(draft.batches.map(b=>b.productId))) {
      const product=catalog?.find(p=>p.key===productId);
      const count=draft.batches.filter(b=>b.productId===productId).reduce((sum,b)=>sum+units(b.sizes),0);
      const maximum = Math.min(product?.max_quantity ?? 100000, 100000);
      if(!product || count<product.min_quantity || count>maximum) {
        setError(product ? product.name+' requiere entre '+product.min_quantity+' y '+maximum+' unidades entre todos sus colores.'
          : 'Revisa el catálogo y quita las prendas que ya no estén disponibles.');return;
      }
    }
    attemptedDraft.current = null;
    setError(''); setDraft(old=>({...old,pending:true}));
    if(!session)setAccess('login');
  }
  function saveBatch(b:Batch, file?: File | null) {
    if (file instanceof File) {
      pendingFiles.current.set(b.id, file);
      b = { ...b, pendingAttachment: file.name };
    }
    else if (file === null) pendingFiles.current.delete(b.id);
    const batches = draft.batches.some(x=>x.id===b.id) ? draft.batches.map(x=>x.id===b.id?b:x) : [...draft.batches,b];
    updateDraft({batches});setEditor(null);setMessage('Selección actualizada.');
  }
  async function signOut(){
    const result=await portalDb?.auth.signOut({scope:'local'});
    if(result?.error){setError('No se pudo cerrar la sesión.');return;}
    setDraft(customer ? emptyDraft() : { ...draft, pending: false });
    setAccess(null);setMessage('');setError('');navigate('inicio');
  }
  const products = catalog ?? [];
  const filter = search.trim().toLocaleLowerCase('es-BO');
  const visible = products.filter(product => (!category || product.category === category)
    && (!size || product.variants.some(variant => variant.size === size))
    && [product.name, product.category, ...product.variants.flatMap(variant => [variant.color, variant.size])]
      .some(value => value.toLocaleLowerCase('es-BO').includes(filter)))
    .sort((a, b) => {
      if (sort !== 'name') {
        if (!a.variants.length && b.variants.length) return 1;
        if (!b.variants.length && a.variants.length) return -1;
      }
      const firstPrice = Math.min(...a.variants.map(variant => variant.base_price));
      const secondPrice = Math.min(...b.variants.map(variant => variant.base_price));
      return sort === 'low' ? firstPrice - secondPrice
        : sort === 'high' ? secondPrice - firstPrice : a.name.localeCompare(b.name, 'es');
    });
  const categories = [...new Set(products.map(p => p.category))];
  const sizes = garmentSizes;
  const featured = products.find(p => p.image_path && p.variants.length) ?? products.find(p => p.image_path);
  const featuredPrice = featured?.variants.length ? Math.min(...featured.variants.map(v => v.base_price)) : null;

  const quantity=draft.batches.reduce((sum,b)=>sum+units(b.sizes),0);
  return <main className="portal-shell client-shell storefront">
    <a className="client-skip" href="#catalog-title">Ir al catálogo</a>
    <header className="client-header">
      <button className="client-brand" onClick={()=>navigate('inicio')} aria-label="TextilFlow, inicio"><span className="client-mark">TF</span><span>TEXTIL<br/>FLOW<small>HECHO PARA TI</small></span></button>
      <nav className="client-nav" aria-label="Navegación del portal">
        <button onClick={()=>navigate('negocio')}>El taller</button><button aria-current={catalogPage?'page':undefined} onClick={()=>navigate('catalog-title')}>Catálogo</button>
        <button onClick={()=>navigate('contacto')}>Contacto</button>
        {customer && <><button aria-current={route==='actividad'?'page':undefined} onClick={()=>navigate('actividad')}>Mis cotizaciones y pedidos</button><button aria-current={route==='perfil'?'page':undefined} onClick={()=>navigate('perfil')}>Mi perfil</button></>}
      </nav>
      <button type="button" className="client-theme-toggle" onClick={() => setDarkMode(value => !value)} aria-pressed={darkMode} aria-label={darkMode ? 'Activar modo claro' : 'Activar modo oscuro'}><span aria-hidden="true">{darkMode ? '☀' : '☾'}</span><span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span></button>
      <button className="portal-secondary client-bag" onClick={()=>navigate('request-title')}>Mi selección <span>{quantity}</span></button>
      {session ? <button className="portal-secondary" disabled={submitting} onClick={signOut}>Cerrar sesión</button>
        : session===null && portalDb && <button className="portal-secondary" onClick={()=>setAccess('login')}>Acceder</button>}
    </header>
    {!portalDb && <p className="portal-error" role="alert">El catálogo está temporalmente fuera de servicio.</p>}
    {sessionId && currentAccount === null && <p role="status">Verificando tu cuenta de cliente…</p>}
    {profileError && <p className="portal-error" role="alert">{profileError}{' '}
      <button className="portal-secondary" onClick={() => { setAccount(null); setProfileRetry(value => value + 1); }}>Verificar cuenta</button>
    </p>}
    {message && <div className="store-notice" role="status">{message} {quantity>0 && catalogPage &&
      <button className="order-text" onClick={()=>navigate('request-title')}>Ver mi selección ({quantity})</button>}</div>}
    {error && !catalogPage && <p className="portal-error" role="alert">{error}</p>}
    {route==='perfil' && session && customer ? <><CustomerProfile key={session.user.id} email={session.user.email??''}
      onSaved={data => setAccount({ id: session.user.id, profile: data })}/>
      {!!draft.batches.length && <button onClick={()=>navigate('request-title')}>Volver a mi selección</button>}</>
     : route==='actividad' && session && customer ? <CustomerActivity key={session.user.id} onSelectCatalog={()=>navigate('catalog-title')}/>
     : !catalogPage ? <><StoreLanding signedIn={!!session} onRegister={()=>setAccess('register')}
       featured={featured?.image_path && portalDb ? {name:featured.name,photo:portalDb.storage.from('product-images').getPublicUrl(featured.image_path).data.publicUrl,
       price:featuredPrice===null?undefined:amounts.format(featuredPrice)}:undefined}/>
       <StoreContact onSelect={()=>navigate('request-title')}/></> : <>
        <div className="client-shop">
        <section className="portal-stack client-catalog" aria-labelledby="catalog-title">
          <div className="client-section-heading"><div><p className="portal-kicker">CATÁLOGO DE PRODUCTOS</p>
            <h2 id="catalog-title" tabIndex={-1}>Encuentra tu prenda</h2><p>Elige un modelo y dinos cuántas unidades necesitas.</p></div><span aria-live="polite">{catalogError ? 'Catálogo no disponible' : catalog === null ? 'Cargando…' : `${visible.length} ${visible.length===1?'producto':'productos'}`}</span></div>
          <div className="client-journey" aria-label="Cómo solicitar una cotización"><span><b>1</b> Elige tus prendas</span><span><b>2</b> Envía tu solicitud</span><span><b>3</b> Revisa la oferta</span></div>
          <div className="client-filters">
            <label>Buscar prendas<input type="search" placeholder="Nombre, color o talla…" value={search} onChange={e => setSearch(e.target.value)} /></label>
            <label>Talla publicada<select aria-label="Talla publicada" value={size} onChange={e => setSize(e.target.value)}><option value="">Todas las prendas</option>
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
          </div> : !portalDb ? null : catalog === null ? <p role="status">Conectando con el catálogo de TextilFlow…</p> : visible.length === 0
            ? <div className="client-empty">{products.length ? <>
              <h3>No encontramos prendas para esta selección.</h3><p>Prueba otra categoría, talla o palabra.</p>
              <button className="portal-secondary" onClick={() => { setSearch(''); setCategory(''); setSize(''); }}>Limpiar filtros</button>
            </> : <><h3>Todavía no hay prendas visibles.</h3><p>Las prendas estarán disponibles aquí cuando el taller las publique.</p>
              <button className="portal-secondary" onClick={() => setCatalogRefresh(value => value + 1)}>Actualizar catálogo</button></>}</div> : <div className="portal-grid client-products">

              {visible.map(product=><article key={product.key} className="portal-card client-product">
                <button type="button" className="client-product-image order-card-photo" aria-label={'Configurar '+product.name} disabled={submitting || draft.batches.length>=30} onClick={()=>setEditor({product})}>
                  {product.image_path && portalDb ? <img className="portal-product-photo" src={portalDb.storage.from('product-images').getPublicUrl(product.image_path).data.publicUrl} alt={product.name}/> : 'Fotografía pendiente'}
                </button>
                <div className="client-product-info"><span className="portal-badge">{product.category}</span>
                  <h3>{product.name}</h3>{product.description && <p>{product.description}</p>}
                  {product.variants.length>0 && <p>Desde {amounts.format(Math.min(...product.variants.map(v=>v.base_price)))} por unidad</p>}
                  <button disabled={submitting || draft.batches.length>=30} onClick={()=>setEditor({product})}>Cotizar prenda</button></div>
              </article>)}</div>}
        </section>
        <aside id="request-selection" className="portal-card client-selection" aria-labelledby="request-title">
          <div className="selection-heading"><div><p className="portal-kicker">TU SOLICITUD</p><h2 id="request-title" tabIndex={-1}>Tu selección</h2></div><span className="selection-count">{quantity} {quantity === 1 ? 'unidad' : 'unidades'}</span></div>
          {!draft.batches.length && <div className="selection-empty"><span aria-hidden="true">✦</span><p>Tu selección está vacía. Elige una prenda para agregar tallas y cantidades.</p></div>}
          {draft.batches.map(b=><div key={b.id} className="batch-summary"><strong>{b.name}</strong><span>{breakdown(b.sizes)}</span>
            <span>{b.color?.startsWith('#') && <i className="batch-swatch" style={{background:b.color}}/>}{b.color || 'Color por definir'}</span><div className="store-actions">
            <button className="order-text" disabled={submitting} onClick={()=>{const product=products.find(p=>p.key===b.productId);
              if(product)setEditor({product,batch:b});else setError('Esta prenda ya no está disponible. Quítala para continuar.');}}>Editar</button>
            <button className="order-text" disabled={submitting} onClick={()=>{pendingFiles.current.delete(b.id);updateDraft({batches:draft.batches.filter(x=>x.id!==b.id)});}}>Quitar</button></div></div>)}
          <label>Detalles de personalización<textarea maxLength={500} placeholder="Estampado, bordado, fecha estimada o preguntas al taller" disabled={submitting}
            value={draft.notes} onChange={e=>updateDraft({notes:e.target.value})}/></label>
          {!!quantity && <label>Entrega<select value={draft.delivery} disabled={submitting} onChange={e=>updateDraft({delivery:e.target.value as Draft['delivery']})}>
            <option value="pickup">Recojo en taller</option><option value="delivery">Entrega a domicilio</option></select></label>}
          {draft.delivery==='delivery' && (customer ? <><p>{profile?.address ? profile.address.address_line+', '+profile.address.city : 'Guarda una dirección para recibir el pedido.'}</p>
            <button className="order-text" onClick={()=>navigate('perfil')}>Editar dirección de entrega</button></> : <p>Usaremos la dirección de tu perfil al enviar.</p>)}
          {storageError && <p role="alert">El navegador no pudo guardar el borrador. Mantén esta pestaña abierta.</p>}
          {error && <p role="alert" className="portal-error">{error}</p>}
          <div className="client-estimate"><span>Total de prendas</span><strong>{quantity}</strong></div>
          <p className="selection-help">El taller revisará tu solicitud y te enviará una oferta con el precio final.</p>
          <button disabled={!quantity || submitting || session===undefined || (Boolean(sessionId) && !customer) || catalog===null || !portalDb} onClick={submit}>{submitting?'Enviando…':'Solicitar cotización'}</button>
        </aside></div></>}
    {catalogPage && quantity > 0 && !selectionVisible && <button type="button" className="mobile-selection-shortcut" onClick={() => navigate('request-title')}>Ver mi selección <span>{quantity} {quantity === 1 ? 'unidad' : 'unidades'} ↓</span></button>}
    {editor && <GarmentWindow product={editor.product} batch={editor.batch}
      pendingFile={editor.batch ? pendingFiles.current.get(editor.batch.id) ?? null : null}
      signedIn={Boolean(session)}
      otherUnits={draft.batches.filter(b=>b.productId===editor.product.key && b.id!==editor.batch?.id).reduce((n,b)=>n+units(b.sizes),0)}
      onClose={()=>setEditor(null)} onSave={saveBatch}/>}
    {access && !session && <StoreDialog small label={draft.pending?'Enviar tu cotización':'Tu cuenta'} onClose={()=>{setAccess(null);setDraft(old=>({...old,pending:false}));}}>
      <div className="order-auth">{draft.pending && <p>Tu selección está guardada. Inicia sesión o crea tu cuenta para enviarla al taller y seguir tu pedido.</p>}
        <PortalAuth allowSignUp initialRegister={access==='register'}/></div></StoreDialog>}
    <footer className="client-footer"><strong>TEXTILFLOW</strong><span>Taller de prendas personalizadas</span></footer>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App />);
