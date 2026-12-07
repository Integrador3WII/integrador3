import { supabase } from './supabase';
import { PAGE_SIZE } from './catalog';

export type OrderRow = Record<string, unknown> & { id: string };
export const orderStates: Record<string, string> = {
  confirmed: 'Confirmado', in_production: 'En producción', quality_check: 'Control de calidad',
  ready: 'Listo', delivered: 'Entregado', cancelled: 'Cancelado',
};
export function displayStatus(value: unknown) {
  const key = String(value ?? '');
  return orderStates[key] ?? (key || 'Sin estado');
}
export function displayAmount(value: unknown) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '' || !Number.isFinite(Number(value))) return 'No disponible';
  return new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' }).format(Number(value));
}
export type OrderFilters = { status?: string; from?: string; until?: string; customer?: string };
export const allowedOrderTransitions: Record<string, string[]> = {
  confirmed: ['in_production', 'cancelled'], in_production: ['quality_check'],
  quality_check: ['ready'], ready: ['delivered'], delivered: [], cancelled: [],
};
export async function transitionOrder(id: string, status: string, note: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  if (note.trim().length > 500 || (status === 'cancelled' && note.trim().length < 5)) throw new Error('La cancelación requiere un motivo de 5 a 500 caracteres.');
  const { error } = await supabase.rpc('transition_order_status', { p_order_id: id, p_new_status: status, p_note: note.trim() || null });
  if (error) throw new Error(error.code === 'P0001' || error.code === '22023' ? error.message : 'No se pudo cambiar el estado. Actualiza el detalle y vuelve a intentarlo.');
}
export function orderDateBounds(filters: OrderFilters) {
  if (filters.from && filters.until && filters.from > filters.until) throw new Error('La fecha inicial debe ser anterior o igual a la final.');
  const lower = filters.from ? new Date(`${filters.from}T00:00:00-04:00`).toISOString() : undefined;
  const upper = filters.until ? new Date(new Date(`${filters.until}T00:00:00-04:00`).getTime() + 86400000).toISOString() : undefined;
  return { lower, upper };
}
export async function listAdminOrders(page: number, id: string, filters: OrderFilters = {}) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const search = id.trim();
  const isUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(search);
  if (search && !isUuid && !/^ORD-\d+$/i.test(search))
    throw new Error('Introduce el número de pedido (ORD-…) o su UUID completo.');
  let query = supabase.from('orders').select('*,customer:profiles!orders_customer_id_fkey!inner(full_name)', { count: 'exact' });
  if (search) query = isUuid ? query.eq('id', search) : query.eq('order_number', search.toUpperCase());
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.customer?.trim()) query = query.ilike('customer.full_name', `%${filters.customer.trim().replace(/[\\%_]/g, '\\$&')}%`);
  const { lower, upper } = orderDateBounds(filters);
  if (lower) query = query.gte('created_at', lower);
  if (upper) query = query.lt('created_at', upper);
  const { data, count, error } = await query.order('created_at', { ascending: false }).order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (error) throw new Error('No se pudieron consultar los pedidos. Revisa la conexión y los permisos e inténtalo nuevamente.');
  return { rows: (data ?? []) as OrderRow[], count: count ?? 0 };
}

export async function listOrderHistory(id: string, page: number) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { data, count, error } = await supabase.from('order_status_history')
    .select('id,from_status,to_status,changed_by,note,created_at', { count: 'exact' })
    .eq('order_id', id).order('created_at', { ascending: false }).order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (error) throw new Error('No se pudo consultar el historial del pedido.');
  return { rows: (data ?? []) as OrderRow[], count: count ?? 0 };
}
export async function getAdminOrder(id: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const [order, items, materials] = await Promise.all([
    supabase.from('orders').select('*,customer:profiles!orders_customer_id_fkey(full_name,phone)').eq('id', id).single(),
    supabase.from('order_items').select('*').eq('order_id', id).order('id'),
    supabase.from('order_material_requirements').select('id,order_item_id,material_name_snapshot,unit_snapshot,planned_quantity,reserved_quantity,consumed_quantity').eq('order_id', id).order('material_name_snapshot'),
  ]);
  if (order.error || items.error || materials.error) throw new Error('No se pudo cargar el detalle completo del pedido.');
  return { order: order.data as OrderRow, items: (items.data ?? []) as OrderRow[], materials: (materials.data ?? []) as OrderRow[] };
}

export async function listOrderQuality(id: string): Promise<OrderRow[]> {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const db = supabase;
  const fields = 'id,result,notes,checked_at,performed_by';
  const read = (columns: string) => db.from('quality_checks').select(columns)
    .eq('order_id', id).order('checked_at', { ascending: false }).limit(10).returns<OrderRow[]>();
  if (import.meta.env.VITE_SUPABASE_ORDER_WORK_SCHEMA === 'legacy') {
    const { data, error } = await read(fields);
    if (error) throw new Error('No se pudo consultar el control de calidad.');
    return data ?? [];
  }
  let result = await read(fields + ',evidence_path,rework_task_id,evidence_paths,decision_id');
  if (result.error?.code === '42703' || result.error?.code === 'PGRST204') {
    result = await read(fields + ',evidence_path,rework_task_id');
  }
  if (result.error?.code === '42703' || result.error?.code === 'PGRST204') {
    result = await read(fields + ',evidence_path');
  }
  if (result.error?.code === '42703' || result.error?.code === 'PGRST204') {
    result = await read(fields);
  }
  if (result.error) throw new Error('No se pudo consultar el control de calidad.');
  return result.data ?? [];
}

export async function reviewOrderQuality(id: string, decisionId: string, approve: boolean, notes: string) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { error } = await supabase.rpc('admin_review_quality_inspection', {
    p_inspection_id: id, p_decision_id: decisionId, p_approve: approve, p_notes: notes,
  });
  if (error) throw new Error(error.message);
}

type ProductionTask = {
  id: string; name: string; size: string; color: string; quantity: number; status: string;
  assigned_to: string | null; assignee: string | null; actor: string | null;
  started_at: string | null; completed_at: string | null; changed_at: string | null;
};
type OrderWork = { can_assign: boolean; operators: { id: string; name: string }[]; tasks: ProductionTask[]; read_only?: boolean };
type BaseOrderTask = Pick<ProductionTask, 'id' | 'status' | 'assigned_to' | 'started_at' | 'completed_at'> & {
  item: { product_name_snapshot: string; size_snapshot: string; color_snapshot: string; quantity: number } | null;
  operator: { full_name: string | null } | null;
};

export async function getOrderWork(id: string): Promise<OrderWork> {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  if (import.meta.env.VITE_SUPABASE_ORDER_WORK_SCHEMA !== 'legacy') {
    const { data, error } = await supabase.rpc('admin_order_work', { p_order_id: id });
    if (!error && data) return data as OrderWork;
    if (error?.code !== 'PGRST202' && error?.code !== '42883') {
      throw new Error('No se pudieron consultar las tareas del pedido.');
    }
  }
  const { data: tasks, error } = await supabase.from('production_tasks')
    .select('id,status,assigned_to,started_at,completed_at,item:order_items!production_tasks_order_item_id_fkey(product_name_snapshot,size_snapshot,color_snapshot,quantity),operator:profiles!production_tasks_assigned_to_fkey(full_name)')
    .eq('order_id', id).order('created_at').order('id').returns<BaseOrderTask[]>();
  if (error) throw new Error('No se pudieron consultar las tareas del pedido.');
  return {
    can_assign: false,
    read_only: true,
    operators: [],
    tasks: (tasks ?? []).map(({ item, operator, ...task }) => ({
      ...task,
      name: item?.product_name_snapshot ?? 'Prenda del pedido',
      size: item?.size_snapshot ?? '',
      color: item?.color_snapshot ?? '',
      quantity: item?.quantity ?? 0,
      assignee: operator?.full_name ?? (task.assigned_to ? 'Operador asignado' : null),
      actor: null,
      changed_at: null,
    })),
  };
}

export async function assignOrderTask(orderId: string, taskId: string, operatorId: string, previous: string | null) {
  if (!supabase) throw new Error('La conexión de datos no está configurada.');
  const { error } = await supabase.rpc('admin_assign_production_task', {
    p_order_id: orderId, p_task_id: taskId, p_operator_id: operatorId, p_expected_assignee: previous,
  });
  if (error) throw new Error(error.code === '22023' ? error.message : 'No se pudo guardar la asignación.');
}
