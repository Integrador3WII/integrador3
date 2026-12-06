import { API_CONFIG } from '../config/api.config';
import { createFetchWithTimeout } from '../api/fetch-with-timeout';

export interface RemoteTask {
  id: string;
  order_id: string;
  order_item_id: string;
  assigned_to: string;
  status: 'pending' | 'assigned' | 'in_progress' | 'blocked' | 'completed';
  priority: number;
  notes: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;

  orders: {
    id: string;
    order_number: string;
    status: string;
  };

  order_items: {
    id: string;
    product_name_snapshot: string;
    sku_snapshot: string;
    color_snapshot: string;
    size_snapshot: string;
    quantity: number;
  };
}

export interface RemoteTaskResponse {
  tasks: RemoteTask[];
  total: number;
}

export interface RemoteNotificationRow {
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  message: string;
  order_id: string | null;
  quote_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface RemoteNotificationsResponse {
  notifications: RemoteNotificationRow[];
  total: number;
  unread: number;
  limit: number;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TASK_SELECT = [
  'id',
  'order_id',
  'order_item_id',
  'assigned_to',
  'status',
  'priority',
  'notes',
  'started_at',
  'completed_at',
  'created_at',
  'updated_at',
  'orders(id,order_number,status)',
  'order_items(id,product_name_snapshot,sku_snapshot,color_snapshot,size_snapshot,quantity)',
].join(',');

const NOTIFICATION_SELECT = [
  'id',
  'recipient_id',
  'type',
  'title',
  'message',
  'order_id',
  'quote_id',
  'read_at',
  'created_at',
].join(',');

export async function querySupabase<T>(
  table: string,
  params: Record<string, string>,
  accessToken: string
): Promise<T> {

  if (API_CONFIG.mode !== 'api') {
    throw new Error('La conexión remota no está habilitada.');
  }

  const token = accessToken.trim();

  if (!token) {
    throw new Error('Debes iniciar sesión.');
  }

  if (!/^[a-z_]+$/.test(table)) {
    throw new Error('Consulta no válida.');
  }

  const base = new URL(API_CONFIG.supabaseUrl);

  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.hash ||
    base.search ||
    base.pathname !== '/'
  ) {
    throw new Error('Configuración de Supabase inválida.');
  }

  const url = new URL(`/rest/v1/${table}`, base);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const request = createFetchWithTimeout(
    API_CONFIG.timeout
  );

  const response = await request(
    url.toString(),
    {
      method: 'GET',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        apikey: API_CONFIG.supabasePublishableKey,
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (response.status === 401) {
    throw new Error('Tu sesión ha expirado.');
  }

  if (response.status === 403) {
    throw new Error('No tienes autorización para esta consulta.');
  }

  if (!response.ok) {
    throw new Error(
      `No se pudo consultar ${table}. HTTP ${response.status}.`
    );
  }

  return await response.json() as T;
}

export async function querySupabaseRows<T>(
  table: string,
  params: Record<string, string>,
  accessToken: string
): Promise<T[]> {

  const pageSize = 100;
  const rows: T[] = [];

  for (let offset = 0; ; offset += pageSize) {

    const page = await querySupabase<T[]>(
      table,
      {
        ...params,
        limit: String(pageSize),
        offset: String(offset),
      },
      accessToken
    );

    if (!Array.isArray(page)) {
      throw new Error('Respuesta de datos inválida.');
    }

    rows.push(...page);

    if (page.length < pageSize) {
      return rows;
    }
  }
}

function validateOperatorId(operatorId: string): void {
  if (!UUID_PATTERN.test(operatorId)) {
    throw new Error('Identificador de operador inválido.');
  }
}

function validateTasks(
  tasks: RemoteTask[],
  operatorId: string
): RemoteTask[] {

  if (!Array.isArray(tasks)) {
    throw new Error('Respuesta de tareas inválida.');
  }

  const validStatuses = [
    'pending',
    'assigned',
    'in_progress',
    'blocked',
    'completed',
  ];

  if (
    tasks.some(task =>
      !task ||
      !task.id ||
      task.assigned_to !== operatorId ||
      !task.orders?.order_number ||
      task.orders.id !== task.order_id ||
      !task.order_items?.product_name_snapshot ||
      task.order_items.id !== task.order_item_id ||
      !validStatuses.includes(task.status)
    )
  ) {
    throw new Error(
      'Se recibieron tareas inválidas o no autorizadas.'
    );
  }

  return tasks;
}

export async function getRemoteTasks(
  accessToken: string,
  operatorId: string
): Promise<RemoteTask[]> {

  validateOperatorId(operatorId);

  const tasks = await querySupabaseRows<RemoteTask>(
    'production_tasks',
    {
      select: TASK_SELECT,
      assigned_to: `eq.${operatorId}`,
      order: 'created_at.desc,id.asc',
    },
    accessToken
  );

  return validateTasks(tasks, operatorId);
}

export async function getRemoteNotifications(
  accessToken: string,
  operatorId: string
): Promise<RemoteNotificationsResponse> {

  validateOperatorId(operatorId);

  const notifications =
    await querySupabaseRows<RemoteNotificationRow>(
      'notifications',
      {
        select: NOTIFICATION_SELECT,
        recipient_id: `eq.${operatorId}`,
        order: 'created_at.desc,id.asc',
      },
      accessToken
    );

  if (
    notifications.some(item =>
      !item ||
      !item.id ||
      item.recipient_id !== operatorId ||
      typeof item.title !== 'string' ||
      typeof item.message !== 'string' ||
      !Number.isFinite(Date.parse(item.created_at))
    )
  ) {
    throw new Error(
      'Notificaciones inválidas o no autorizadas.'
    );
  }

  const unread = notifications.filter(
    item => item.read_at === null
  ).length;

  return {
    notifications,
    total: notifications.length,
    unread,
    limit: notifications.length,
  };
}

export async function getRemoteTasksByQR(
  code: string,
  accessToken: string,
  operatorId: string
): Promise<RemoteTask[]> {

  validateOperatorId(operatorId);

  const normalizedCode = code
    .trim()
    .toUpperCase()
    .replace(/^TF1:ORD:/, '');

  if (!/^ORD-\d{4,12}$/.test(normalizedCode)) {
    throw new Error(
      'Código inválido. Utiliza el formato ORD-005005.'
    );
  }

  const tasks = await getRemoteTasks(
    accessToken,
    operatorId
  );

  const matchingTasks = tasks.filter(
    task => task.orders.order_number === normalizedCode
  );

  if (matchingTasks.length === 0) {
    throw new Error(
      'Pedido no disponible o no asignado a tu cuenta.'
    );
  }

  return matchingTasks;
}
