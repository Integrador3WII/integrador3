import { supabase } from './supabase';

export type ReportPeriod = { from: string; to: string };
export type MovementKind = 'stock' | 'materials';
export type DeliveredOrder = {
  id: string; order_number: string; customer: string | null; total: number; delivered_at: string;
  cost: number | null; cost_updated_at: string | null;
};
export type ReportMovement = {
  id: string; created_at: string; movement_type: string; item: string; unit: string;
  quantity_delta: number; quantity_after: number | null; reason: string | null;
  order_id: string | null; order_number: string | null; actor: string | null;
};
type Counts = Record<string, number>;
export type ReportOverview = {
  orders: Counts; quotes: Counts; delivered: number; costed: number;
  delivered_total: number; costed_total: number; direct_costs: number; estimated_margin: number | null;
  rows: DeliveredOrder[];
};
export type MovementReport = { total: number; types: Counts; rows: ReportMovement[] };
export const reportPageSize = 20;
export const movementLabels: Record<string, string> = {
  purchase: 'Compra', sale: 'Salida por pedido', release: 'Liberación', return: 'Devolución',
  receipt: 'Recepción', reserve: 'Reserva', consume: 'Consumo', adjustment: 'Ajuste',
  production: 'Producción', restock: 'Reposición', write_off: 'Baja',
};

export function parseDirectCost(value: string) {
  const amount = value.trim().replace(',', '.');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) {
    throw new Error('Introduce el costo en bolivianos, con hasta dos decimales.');
  }
  return Number(amount);
}

async function reportRpc<T>(name: string, params: Record<string, unknown>, fallback: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(['22023', '40001'].includes(error.code ?? '') ? error.message : fallback);
  return data as T;
}

function periodParams(period: ReportPeriod, page: number) {
  return { p_from: period.from, p_to: period.to, p_offset: page * reportPageSize };
}

export function getReportOverview(period: ReportPeriod, page: number) {
  return reportRpc<ReportOverview>('admin_report_overview', periodParams(period, page), 'No se pudo cargar el resumen.');
}

export function getMovementReport(period: ReportPeriod, kind: MovementKind, page: number) {
  return reportRpc<MovementReport>('admin_report_movements', { ...periodParams(period, page), p_kind: kind },
    'No se pudieron cargar los movimientos.');
}

export function saveOrderCost(order: DeliveredOrder, value: string) {
  return reportRpc<void>('admin_record_order_cost', {
    p_order_id: order.id, p_amount: parseDirectCost(value), p_expected_at: order.cost_updated_at,
  }, 'No se pudo guardar el costo.');
}
