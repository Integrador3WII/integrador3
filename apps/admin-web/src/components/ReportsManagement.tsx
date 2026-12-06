import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { todayInBolivia } from '@textilflow/shared/commerce';
import { displayAmount, orderStates } from '../lib/adminOrders';
import { quoteStates } from '../lib/adminQuotes';
import {
  getMovementReport, getReportOverview, movementLabels, reportPageSize, saveOrderCost,
  type DeliveredOrder, type MovementKind, type MovementReport, type ReportMovement,
  type ReportOverview, type ReportPeriod,
} from '../lib/adminReports';
import { printDate, printDocument } from '@textilflow/shared/printDocument';
import { CatalogGate, Modal } from './CatalogShared';
import PrintButton from './PrintButton';
import './reports.css';

type View = 'summary' | MovementKind;
type OpenOrder = (id: string) => void;
const views: Record<View, string> = { summary: 'Resumen y margen', stock: 'Prendas terminadas', materials: 'Materiales' };
const qty = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 6 });
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';

export default function ReportsManagement({ openOrder }: { openOrder: OpenOrder }) {
  return <CatalogGate><Reports openOrder={openOrder} /></CatalogGate>;
}

function Reports({ openOrder }: { openOrder: OpenOrder }) {
  const [period, setPeriod] = useState<ReportPeriod>(() => {
    const to = todayInBolivia();
    return { from: new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10), to };
  });
  const [draft, setDraft] = useState(period);
  const [view, setView] = useState<View>('summary');
  const [refresh, setRefresh] = useState(0);
  function applyPeriod(event: FormEvent) {
    event.preventDefault();
    setPeriod(draft);
    setRefresh(value => value + 1);
  }
  const key = `${period.from}/${period.to}/${refresh}`;
  return <section className="catalog-workspace reports-workspace" aria-labelledby="reports-title">
    <div className="users-header"><div><h1 id="reports-title">Reportes del taller</h1>
      <p>Consulta pedidos, cotizaciones, margen estimado y movimientos de inventario.</p></div></div>
    <form className="catalog-toolbar" onSubmit={applyPeriod}>
      <label>Desde<input type="date" required max={draft.to} value={draft.from}
        onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>Hasta<input type="date" required min={draft.from} value={draft.to}
        onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <button type="submit" className="catalog-button">Aplicar periodo</button>
    </form>
    <p className="catalog-help">Periodo consultado {period.from} al {period.to} · Horario de Bolivia</p>
    <div className="catalog-toolbar" role="group" aria-label="Tipo de reporte">
      {(Object.entries(views) as [View, string][]).map(([value, label]) =>
        <button key={value} type="button" className="catalog-button" aria-pressed={view === value}
          onClick={() => setView(value)}>{label}</button>)}
    </div>
    {view === 'summary' ? <Summary key={key} period={period} openOrder={openOrder} />
      : <Movements key={`${key}/${view}`} period={period} kind={view} openOrder={openOrder} />}
  </section>;
}

function ReportTable({ title, columns, rows }: {
  title: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[];
}) {
  return <div className="catalog-card"><div className="catalog-table-scroll">
    <table><caption className="sr-only">{title}</caption>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>{row.cells.map((cell, index) =>
        <td key={columns[index]} data-label={columns[index]}>{cell}</td>)}</tr>)}</tbody>
    </table>
    {!rows.length && <p className="catalog-empty">Sin registros en este periodo.</p>}
  </div></div>;
}

function ReportPagination({ page, total, change }: { page: number; total: number; change: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / reportPageSize));
  return <div className="catalog-toolbar reports-pages">
    <small>{total} registros · Página {page + 1} de {pages}</small>
    <button type="button" className="catalog-button" disabled={page === 0} onClick={() => change(page - 1)}>Anterior</button>
    <button type="button" className="catalog-button" disabled={page + 1 >= pages} onClick={() => change(page + 1)}>Siguiente</button>
  </div>;
}

function ReportNotice({ error, retry }: { error: string; retry: () => void }) {
  return error ? <p role="alert" className="users-message error">{error}{' '}
    <button type="button" className="catalog-button" onClick={retry}>Reintentar</button></p>
    : <p role="status">Consultando reporte…</p>;
}

function summaryCounts(counts: Record<string, number>, labels: Record<string, string>) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([status, count]) => [labels[status] ?? status, count] as const);
}

const deliveredColumns = ['Pedido', 'Cliente', 'Entrega', 'Importe', 'Costo directo', 'Margen'];
function deliveredCells(row: DeliveredOrder) {
  return [row.order_number, row.customer ?? '—', printDate(row.delivered_at), displayAmount(row.total),
    row.cost === null ? 'Pendiente' : displayAmount(row.cost),
    row.cost === null ? '—' : displayAmount(row.total - row.cost)];
}

function Summary({ period, openOrder }: { period: ReportPeriod; openOrder: OpenOrder }) {
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState<ReportOverview>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<DeliveredOrder>();
  const [notice, setNotice] = useState('');
  const retry = () => { setReport(undefined); setError(''); setRefresh(value => value + 1); };
  useEffect(() => {
    let active = true;
    getReportOverview(period, page).then(data => { if (active) setReport(data); })
      .catch(reason => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; };
  }, [period, page, refresh]);
  if (!report) return <>{notice && <p role="status">{notice}</p>}<ReportNotice error={error} retry={retry} /></>;
  const orderCounts = summaryCounts(report.orders, orderStates);
  const quoteCounts = summaryCounts(report.quotes, quoteStates);
  const marginNote = 'El margen estimado usa el importe de los pedidos costeados menos sus costos directos. Cobros, impuestos y gastos indirectos quedan fuera del cálculo.';
  const stats: [string, string | number][] = [
    ['Pedidos creados', orderCounts.reduce((sum, row) => sum + row[1], 0)],
    ['Cotizaciones creadas', quoteCounts.reduce((sum, row) => sum + row[1], 0)],
    ['Pedidos entregados', report.delivered],
    ['Importe entregado', displayAmount(report.delivered_total)],
    ['Entregas sin costo', report.delivered - report.costed],
    ['Importe de pedidos costeados', displayAmount(report.costed_total)],
    ['Costos directos registrados', report.costed ? displayAmount(report.direct_costs) : 'Pendiente'],
    ['Margen estimado', report.estimated_margin === null ? 'Pendiente' : displayAmount(report.estimated_margin)],
  ];
  return <>
    {notice && <p role="status">{notice}</p>}
    <div className="reports-stats">{stats.map(([label, value]) => <article className="order-work-card" key={label}>
      <span>{label}</span><strong>{value}</strong>
    </article>)}</div>
    <p className="catalog-help">{marginNote}</p>
    <div className="reports-breakdown">
      <StatusCounts title="Pedidos creados por estado actual" rows={orderCounts} />
      <StatusCounts title="Cotizaciones creadas por estado actual" rows={quoteCounts} />
    </div>
    <div className="catalog-toolbar"><h2>Pedidos entregados en el periodo</h2>
      <PrintButton label="Imprimir resumen y página" run={() => printDocument({
        title: 'Reporte de pedidos, cotizaciones y margen', facts: [['Desde', period.from], ['Hasta', period.to], ...stats],
        notes: [marginNote, `Detalle de entregas · Página ${page + 1} de ${Math.max(1, Math.ceil(report.delivered / reportPageSize))}.`],
        tables: [
          { title: 'Pedidos creados por estado actual', columns: ['Estado', 'Cantidad'], rows: orderCounts.map(row => [...row]) },
          { title: 'Cotizaciones creadas por estado actual', columns: ['Estado', 'Cantidad'], rows: quoteCounts.map(row => [...row]) },
          { title: 'Pedidos entregados', columns: deliveredColumns, rows: report.rows.map(deliveredCells) },
        ],
      })} />
    </div>
    <ReportTable title="Pedidos entregados" columns={[...deliveredColumns, 'Acción']} rows={report.rows.map(row => ({
      id: row.id,
      cells: [<button type="button" className="catalog-button" onClick={() => openOrder(row.id)}>{row.order_number}</button>,
        ...deliveredCells(row).slice(1),
        <button type="button" className="catalog-button" onClick={() => { setNotice(''); setEditing(row); }}>
          {row.cost === null ? 'Registrar costo' : 'Editar costo'}
        </button>],
    }))} />
    <ReportPagination page={page} total={report.delivered} change={value => { setReport(undefined); setPage(value); }} />
    {editing && <CostEditor order={editing} close={() => setEditing(undefined)} reload={() => {
      setEditing(undefined);
      retry();
    }} saved={() => {
      setEditing(undefined);
      setNotice('Costo guardado. Actualizando los importes del reporte.');
      retry();
    }} />}
  </>;
}

function StatusCounts({ title, rows }: { title: string; rows: readonly (readonly [string, number])[] }) {
  return <section className="order-work-card"><h2>{title}</h2>
    {rows.length ? <ul>{rows.map(([label, count]) => <li key={label}><span>{label}</span><strong>{count}</strong></li>)}</ul>
      : <p>Sin registros en este periodo.</p>}
  </section>;
}

function CostEditor({ order, close, reload, saved }: {
  order: DeliveredOrder; close: () => void; reload: () => void; saved: () => void;
}) {
  const [amount, setAmount] = useState(order.cost === null ? '' : String(order.cost));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title={`Costo directo · ${order.order_number}`} onClose={close} busy={busy}>
    <p>Registra el costo total directamente atribuible a este pedido, incluidos los materiales y la mano de obra.</p>
    <form className="catalog-form" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError('');
      try { await saveOrderCost(order, amount); saved(); }
      catch (reason) { setError(errorMessage(reason)); setBusy(false); }
    }}>
      <label>Costo directo total (Bs)<input required inputMode="decimal" value={amount}
        onChange={event => setAmount(event.target.value)} disabled={busy} /></label>
      {error && <p role="alert" className="users-message error">{error}</p>}
      <button type="submit" className="catalog-button" disabled={busy}>{busy ? 'Guardando…' : 'Guardar costo'}</button>
      {error && <button type="button" className="catalog-button" onClick={reload}>Actualizar reporte</button>}
    </form>
  </Modal>;
}

const movementColumns = ['Fecha', 'Artículo', 'Tipo', 'Variación', 'Saldo', 'Pedido', 'Responsable', 'Motivo'];
function movementCells(row: ReportMovement) {
  return [printDate(row.created_at), row.item, movementLabels[row.movement_type] ?? row.movement_type,
    `${row.quantity_delta > 0 ? '+' : ''}${qty.format(row.quantity_delta)} ${row.unit}`,
    row.quantity_after === null ? '—' : `${qty.format(row.quantity_after)} ${row.unit}`,
    row.order_number ?? '—', row.actor ?? (row.order_id ? 'Sin registrar' : '—'), row.reason ?? '—'];
}

function Movements({ period, kind, openOrder }: { period: ReportPeriod; kind: MovementKind; openOrder: OpenOrder }) {
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState<MovementReport>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getMovementReport(period, kind, page).then(data => { if (active) setReport(data); })
      .catch(reason => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; };
  }, [period, kind, page, refresh]);
  if (!report) return <ReportNotice error={error} retry={() => { setError(''); setRefresh(value => value + 1); }} />;
  const counts = summaryCounts(report.types, movementLabels);
  return <>
    <div className="catalog-toolbar"><h2>Movimientos de {views[kind].toLowerCase()}</h2>
      <PrintButton label="Imprimir movimientos de esta página" run={() => printDocument({
        title: `Movimientos de ${views[kind].toLowerCase()}`,
        facts: [['Desde', period.from], ['Hasta', period.to], ['Total del periodo', report.total], ['Página', page + 1]],
        tables: [{ title: 'Totales por tipo', columns: ['Tipo', 'Registros'], rows: counts.map(row => [...row]) },
          { title: 'Movimientos de esta página', columns: movementColumns, rows: report.rows.map(movementCells) }],
      })} />
    </div>
    <StatusCounts title="Movimientos del periodo por tipo" rows={counts} />
    <ReportTable title="Movimientos de inventario" columns={movementColumns} rows={report.rows.map(row => {
      const cells: ReactNode[] = movementCells(row);
      const orderId = row.order_id;
      if (orderId && row.order_number) cells[5] = <button type="button" className="catalog-button"
        onClick={() => openOrder(orderId)}>{row.order_number}</button>;
      return { id: row.id, cells };
    })} />
    <ReportPagination page={page} total={report.total} change={value => { setReport(undefined); setPage(value); }} />
  </>;
}
