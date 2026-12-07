import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  decodeImageFile, validateQualityEvidenceFile,
} from '@textilflow/shared/garment';
import { orderLabels, PortalAuth, portalDb, portalRpc, usePortalSession } from '@textilflow/shared/portal';
import { parseOrderQrPayload } from '@textilflow/shared/qr';
import '@textilflow/shared/portal.css';

type Task = {
  id: string; status: string; priority: number; name: string; size: string; color: string;
  quantity: number; notes: string | null; can_update: boolean;
};
type QualitySummary = {
  result: string; notes: string | null; checked_at: string; evidence_path?: string | null;
};
type Order = {
  id: string; order_number: string; status: string; tasks: Task[];
  production_complete?: boolean;
  latest_quality: QualitySummary | null;
};
type StaffNotification = {
  id: string; type: string; title: string; message: string;
  order_id: string | null; order_number: string | null;
  read_at: string | null; created_at: string;
};
type NotificationsResponse = {
  items: StaffNotification[]; unread_count: number; has_more: boolean;
};
type Mutation = (name: string, args: Record<string, unknown>, message: string) => Promise<boolean>;

const taskLabels: Record<string, string> = {
  pending: 'Pendiente', assigned: 'Asignada', in_progress: 'En curso', blocked: 'Bloqueada', completed: 'Completada',
};
const qualityLabels: Record<string, string> = {
  pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado', rework: 'Requiere corrección',
};
const controls = [
  ['medidas', 'Medidas verificadas'],
  ['acabados', 'Costuras y acabados verificados'],
  ['personalizacion', 'Personalización conforme al pedido'],
] as const;
const pageSize = 20;
const formatBoliviaDate = (value: string) =>
  new Date(value).toLocaleString('es-BO', { timeZone: 'America/La_Paz' });

function QualityEvidencePreview({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load() {
    if (!portalDb || loading) return;
    setLoading(true);
    setFailed(false);
    const { data, error } = await portalDb.storage.from('quality-evidence').createSignedUrl(path, 60);
    setLoading(false);
    if (error || !data?.signedUrl) {
      setFailed(true);
      return;
    }
    setUrl(data.signedUrl);
  }
  return <div>
    {!url && <button type="button" className="portal-secondary" disabled={loading} onClick={load}>
      {loading ? 'Cargando evidencia…' : 'Ver evidencia'}
    </button>}
    {failed && <p role="alert" className="portal-error">No se pudo cargar la evidencia.</p>}
    {url && <img src={url} alt="Evidencia de control de calidad" style={{ maxWidth: '160px', maxHeight: '160px', objectFit: 'contain' }} />}
  </div>;
}

function QualityForm({ order, busy, mutate }: { order: Order; busy: boolean; mutate: Mutation }) {
  const orderId = order.id;
  const completedTasks = order.tasks.filter(task => task.status === 'completed');
  const [result, setResult] = useState('approved');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [uploadedEvidencePath, setUploadedEvidencePath] = useState<string | null>(null);
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);
  const operation = useRef<{ body: string; id: string } | null>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFileError('');
    if (!file) return;
    const problem = validateQualityEvidenceFile(file);
    if (problem) {
      setFileError(problem);
      event.target.value = '';
      return;
    }
    try {
      await decodeImageFile(file);
    } catch {
      setFileError('No pudimos leer esta imagen. Elige un archivo PNG, JPEG o WebP válido.');
      event.target.value = '';
      return;
    }
    setEvidenceFile(file);
    setUploadedEvidencePath(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uploading) return;
    const form = new FormData(event.currentTarget);
    const checklist = Object.fromEntries(controls.map(([key]) => [key, form.has(key)]));
    const notes = String(form.get('notes') ?? '').trim();
    const reworkTask = result === 'rework' ? String(form.get('reworkTask') ?? '') : '';
    const body = JSON.stringify([result, checklist, notes, reworkTask, evidenceFile?.name ?? uploadedEvidencePath ?? null]);
    if (operation.current?.body !== body) operation.current = { body, id: crypto.randomUUID() };

    let evidencePath = uploadedEvidencePath;
    if (evidenceFile && !evidencePath && portalDb) {
      setUploading(true);
      setFileError('');
      const ext = evidenceFile.type.toLowerCase() === 'image/png' ? 'png'
        : evidenceFile.type.toLowerCase() === 'image/webp' ? 'webp' : 'jpg';
      const targetPath = `${orderId}/${crypto.randomUUID()}.${ext}`;
      const upload = await portalDb.storage.from('quality-evidence').upload(targetPath, evidenceFile, {
        contentType: evidenceFile.type,
        upsert: false,
      });
      setUploading(false);
      if (upload.error) {
        setFileError('No pudimos subir la evidencia. Intenta registrar nuevamente.');
        return;
      }
      evidencePath = upload.data.path;
      setUploadedEvidencePath(evidencePath);
    }

    const args: Record<string, unknown> = {
      p_order_id: orderId,
      p_operation_id: operation.current.id,
      p_result: result,
      p_checklist: checklist,
      p_notes: notes,
    };
    if (evidencePath) args.p_evidence_path = evidencePath;
    if (reworkTask) args.p_rework_task_id = reworkTask;

    const ok = await mutate(
      'staff_record_quality',
      args,
      result === 'approved' ? 'Control aprobado. Pedido listo.' : 'Pedido devuelto a producción.'
    );
    if (ok) {
      setEvidenceFile(null);
      setUploadedEvidencePath(null);
    }
  }

  return <form onSubmit={submit}>
    <fieldset disabled={busy || uploading}>
      <legend>Control de calidad</legend>
      {controls.map(([key, label]) => <label key={key} className="portal-actions">
        <input type="checkbox" name={key} required={result === 'approved'} /> {label}
      </label>)}
    </fieldset>
    <label>Resultado
      <select disabled={busy || uploading} value={result} onChange={event => setResult(event.target.value)}>
        <option value="approved">Aprobar</option>
        <option value="rework">Devolver a producción</option>
      </select>
    </label>
    {result === 'rework' && completedTasks.length > 0 && <label>Tarea que necesita corrección
      <select name="reworkTask" required disabled={busy || uploading}
        defaultValue={completedTasks.length === 1 ? completedTasks[0].id : ''}>
        <option value="">Seleccionar tarea</option>
        {completedTasks.map(task => <option key={task.id} value={task.id}>
          {task.quantity} · {task.name} · {task.color} · {task.size}
        </option>)}
      </select>
    </label>}
    <label>Observaciones<textarea name="notes" maxLength={500} minLength={result === 'rework' ? 5 : undefined}
      required={result === 'rework'} disabled={busy || uploading} /></label>
    <label>Evidencia fotográfica (opcional, máx. 5 MB)
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || uploading} onChange={handleFileChange} />
    </label>
    {evidenceFile && <p className="portal-muted">Evidencia lista: {evidenceFile.name}</p>}
    {uploadedEvidencePath && <p className="portal-muted">Evidencia subida; lista para confirmar.</p>}
    {fileError && <p role="alert" className="portal-error">{fileError}</p>}
    <button disabled={busy || uploading}>{uploading ? 'Subiendo evidencia…' : 'Registrar control'}</button>
  </form>;
}

function WorkOrder({ order, busy, mutate }: { order: Order; busy: boolean; mutate: Mutation }) {
  const inProduction = order.status === 'in_production';
  const next = order.status === 'confirmed' ? 'in_production'
    : inProduction ? 'quality_check' : order.status === 'ready' ? 'delivered' : null;
  const incomplete = order.production_complete === undefined
    ? order.tasks.some(task => task.status !== 'completed') : !order.production_complete;
  const nextLabel = { in_production: 'Iniciar producción', quality_check: 'Enviar a calidad', delivered: 'Marcar como entregado' };

  return <article className="portal-card">
    <h2>{order.order_number}</h2>
    <span className="portal-badge">{orderLabels[order.status] ?? order.status}</span>
    {order.latest_quality && <div className="portal-muted">
      <p>
        Último control · {qualityLabels[order.latest_quality.result] ?? order.latest_quality.result}
        {order.latest_quality.notes && ` · ${order.latest_quality.notes}`}
      </p>
      {order.latest_quality.evidence_path && <QualityEvidencePreview path={order.latest_quality.evidence_path} />}
    </div>}
    {order.tasks.length > 0 && <details open={inProduction || undefined}>
      <summary>Tareas ({order.tasks.filter(task => task.status === 'completed').length}/{order.tasks.length})</summary>
      <div className="portal-stack">
        {order.tasks.map(task => <section className="portal-card" key={task.id}>
          <h3>{task.quantity} × {task.name}</h3>
          <p>{task.color} · {task.size} · Prioridad {task.priority}</p>
          <p className="portal-muted">{taskLabels[task.status] ?? task.status}{!task.can_update && ' · Asignada a otra persona'}</p>
          {task.notes && <p>{task.notes}</p>}
          {inProduction && task.can_update && task.status !== 'completed' && <button disabled={busy}
            onClick={() => mutate('staff_update_production_task', {
              p_task_id: task.id, p_status: task.status === 'in_progress' ? 'completed' : 'in_progress',
            }, 'Tarea actualizada.')}>
            {task.status === 'in_progress' ? 'Completar tarea' : 'Iniciar tarea'}
          </button>}
        </section>)}
      </div>
    </details>}
    {next && <button disabled={busy || (inProduction && incomplete)}
      onClick={() => mutate('transition_order_status', { p_order_id: order.id, p_new_status: next }, 'Estado del pedido actualizado.')}>
      {nextLabel[next]}
    </button>}
    {order.status === 'quality_check' && <QualityForm order={order} busy={busy} mutate={mutate} />}
  </article>;
}

type BarcodeDetectorLike = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> };
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

function OrderScanner({
  busy,
  onResolve,
  onClose,
}: {
  busy: boolean;
  onResolve: (rawCode: string) => Promise<void>;
  onClose: () => void;
}) {
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      stopCamera();
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  async function startCamera() {
    setCameraError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('La cámara requiere HTTPS y permisos del navegador. Usa el ingreso manual.');
      return;
    }
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Detector) {
      setCameraError('Este navegador no soporta lectura directa de QR. Ingresa el número de pedido manualmente.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = new Detector({ formats: ['qr_code'] });
      let scanning = true;
      const tick = async () => {
        if (!scanning || !streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes.find(c => c.rawValue)?.rawValue;
          if (raw) {
            scanning = false;
            stopCamera();
            await onResolve(raw);
            return;
          }
        } catch { /* Continue scanning until a valid QR or user cancels. */ }
        if (scanning && streamRef.current) requestAnimationFrame(() => { void tick(); });
      };
      requestAnimationFrame(() => { void tick(); });
    } catch {
      stopCamera();
      setCameraError('No pudimos acceder a la cámara. Revisa los permisos o ingresa el número manualmente.');
    }
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onResolve(manualCode);
  }

  return <dialog ref={dialogRef} aria-label="Escanear o buscar pedido" className="portal-card"
    onCancel={event => { event.preventDefault(); stopCamera(); onClose(); }}>
    <div className="portal-actions">
      <strong>Localizar pedido</strong>
      <button type="button" className="portal-secondary" onClick={() => { stopCamera(); onClose(); }}>Cerrar</button>
    </div>
    <div className="portal-stack">
      {!cameraActive && <button type="button" disabled={busy} onClick={startCamera}>Abrir cámara</button>}
      {cameraActive && <>
        <video ref={videoRef} playsInline muted style={{ width: '100%', maxHeight: '240px', background: '#111' }} />
        <button type="button" className="portal-secondary" onClick={stopCamera}>Detener cámara</button>
      </>}
      {cameraError && <p role="alert" className="portal-error">{cameraError}</p>}
      <form onSubmit={submitManual} className="portal-stack">
        <label>Número de pedido o código QR
          <input
            type="text"
            placeholder="ORD-000012"
            value={manualCode}
            disabled={busy}
            onChange={event => setManualCode(event.target.value)}
            required
          />
        </label>
        <button disabled={busy || !manualCode.trim()}>Buscar pedido</button>
      </form>
    </div>
  </dialog>;
}

function NotificationInbox({
  data,
  loading,
  error,
  onRetry,
  onMarkRead,
  onOpenOrder,
  onClose,
}: {
  data: NotificationsResponse | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onMarkRead: (id: string) => void;
  onOpenOrder: (orderNumber: string) => void;
  onClose: () => void;
}) {
  return <section className="portal-card portal-stack" aria-label="Avisos operativos">
    <div className="portal-actions">
      <h2>Avisos operativos</h2>
      <button type="button" className="portal-secondary" onClick={onClose}>Cerrar avisos</button>
    </div>
    {loading && <p role="status">Cargando avisos…</p>}
    {error && <p role="alert" className="portal-error">{error}{' '}
      <button type="button" className="portal-secondary" onClick={onRetry}>Reintentar</button>
    </p>}
    {!loading && data && data.items.length === 0 && <p className="portal-muted">No tienes avisos operativos.</p>}
    {data && data.items.length > 0 && <div className="portal-stack">
      {data.items.map(item => <article key={item.id} className="portal-card">
        <strong>{item.title}</strong>
        <p>{item.message}</p>
        <small className="portal-muted">{formatBoliviaDate(item.created_at)} · {item.read_at ? 'Leído' : 'No leído'}</small>
        <div className="portal-actions">
          {!item.read_at && <button type="button" className="portal-secondary" onClick={() => onMarkRead(item.id)}>Marcar leído</button>}
          {item.order_number && <button type="button" onClick={() => onOpenOrder(item.order_number!)}>Ver pedido {item.order_number}</button>}
        </div>
      </article>)}
    </div>}
  </section>;
}

function WorkQueue() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [focusedOrder, setFocusedOrder] = useState<Order | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationsResponse | null>(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(true);
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setBusy(true);
    portalRpc<Order[]>('staff_work_orders', { p_offset: offset })
      .then(rows => { if (active) { setOrders(rows); setError(''); } })
      .catch(problem => { if (active) setError(problem.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [offset, refresh]);

  function loadNotifications() {
    setNotifLoading(true);
    setNotifError('');
    portalRpc<NotificationsResponse>('staff_notifications', { p_limit: 20, p_offset: 0 })
      .then(res => setNotifications(res))
      .catch(problem => setNotifError((problem as Error).message))
      .finally(() => setNotifLoading(false));
  }

  useEffect(() => {
    if (inboxOpen) loadNotifications();
  }, [inboxOpen]);

  const mutate: Mutation = async (name, args, success) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await portalRpc(name, args);
      setMessage(success);
      if (focusedOrder) {
        try {
          const updated = await portalRpc<Order>('staff_order_by_number', { p_order_number: focusedOrder.order_number });
          setFocusedOrder(updated);
        } catch {
          setFocusedOrder(null);
        }
      }
      setRefresh(value => value + 1);
      return true;
    } catch (problem) {
      setError(`${(problem as Error).message} Si perdiste conexión, actualiza la cola para verificar el estado.`);
      setBusy(false);
      return false;
    }
  };

  async function resolveOrderCode(rawCode: string) {
    const parsed = parseOrderQrPayload(rawCode);
    if (!parsed) {
      setError('Código QR o número de pedido inválido. Usa el formato ORD-000012.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const order = await portalRpc<Order>('staff_order_by_number', { p_order_number: parsed });
      setFocusedOrder(order);
      setScannerOpen(false);
      setInboxOpen(false);
      setMessage(`Pedido ${order.order_number} localizado.`);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function markNotificationRead(id: string) {
    setNotifError('');
    try {
      const unread = await portalRpc<number>('staff_mark_notification_read', { p_notification_id: id });
      setNotifications(current => current ? {
        ...current,
        unread_count: unread,
        items: current.items.map(item => item.id === id && !item.read_at ? { ...item, read_at: new Date().toISOString() } : item),
      } : null);
    } catch (problem) {
      setNotifError((problem as Error).message);
      loadNotifications();
    }
  }

  const unreadCount = notifications?.unread_count ?? 0;

  return <section className="portal-stack" aria-label="Cola de trabajo">
    <div className="portal-actions">
      <button className="portal-secondary" disabled={busy}
        onClick={() => setRefresh(value => value + 1)}>Actualizar pedidos</button>
      <button type="button" disabled={busy} onClick={() => setScannerOpen(true)}>Escanear pedido</button>
      <button type="button" className="portal-secondary" onClick={() => setInboxOpen(v => !v)}>
        {unreadCount > 0 ? `Avisos (${unreadCount})` : 'Avisos'}
      </button>
      {!focusedOrder && <>
        <button className="portal-secondary" disabled={busy || offset === 0}
          onClick={() => setOffset(value => value - pageSize)}>Anterior</button>
        <button className="portal-secondary" disabled={busy || orders?.length !== pageSize}
          onClick={() => setOffset(value => value + pageSize)}>Siguiente</button>
      </>}
      {focusedOrder && <button type="button" className="portal-secondary" onClick={() => setFocusedOrder(null)}>Volver a la cola</button>}
    </div>
    {scannerOpen && <OrderScanner busy={busy} onResolve={resolveOrderCode} onClose={() => setScannerOpen(false)} />}
    {inboxOpen && <NotificationInbox
      data={notifications}
      loading={notifLoading}
      error={notifError}
      onRetry={loadNotifications}
      onMarkRead={markNotificationRead}
      onOpenOrder={code => void resolveOrderCode(code)}
      onClose={() => setInboxOpen(false)}
    />}
    {busy && <p role="status">Consultando pedidos…</p>}
    {error && <p className="portal-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {focusedOrder
      ? <div className="portal-grid"><WorkOrder key={focusedOrder.id} order={focusedOrder} busy={busy} mutate={mutate} /></div>
      : <>
          {orders?.length === 0 && <p className="portal-muted">No hay pedidos en esta página.</p>}
          <div className="portal-grid">{orders?.map(order => <WorkOrder key={order.id} order={order} busy={busy} mutate={mutate} />)}</div>
        </>}
  </section>;
}

function App() {
  const session = usePortalSession();
  const [error, setError] = useState('');
  async function signOut() {
    const result = await portalDb?.auth.signOut({ scope: 'local' });
    setError(result?.error ? 'No se pudo cerrar la sesión.' : '');
  }
  return <main className="portal-shell">
    <header className="portal-header">
      <div><p className="portal-kicker">TextilFlow · Operaciones</p><h1>Taller y control de calidad</h1></div>
      {session && <button className="portal-secondary" onClick={signOut}>Cerrar sesión</button>}
    </header>
    {error && <p role="alert" className="portal-error">{error}</p>}
    {!portalDb ? <p role="alert" className="portal-error">Configura Supabase en el archivo de entorno para usar Taller.</p>
      : session === undefined ? <p role="status">Cargando sesión…</p>
      : session ? <WorkQueue key={session.user.id} /> : <PortalAuth />}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL || '/';
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base })
    .catch(error => console.warn('Servicio de instalación no disponible', error));
}
