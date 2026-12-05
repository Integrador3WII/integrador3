import { apiRequest } from '../api/api.client';
import { getMobileEndpoint } from '../config/mobile-endpoints';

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

export async function getRemoteTasks(
  accessToken: string,
  operatorId: string
): Promise<RemoteTask[]> {

  const response = await apiRequest<RemoteTaskResponse>(
    getMobileEndpoint('tasks'),
    { accessToken }
  );

  if (
    !operatorId ||
    !response ||
    !Array.isArray(response.tasks) ||
    response.total !== response.tasks.length
  ) {
    throw new Error('Respuesta de tareas inválida.');
  }

  if (
    response.tasks.some(task =>
      !task ||
      task.assigned_to !== operatorId ||
      !task.id ||
      !task.orders?.order_number ||
      !task.order_items?.product_name_snapshot ||
      !['pending', 'assigned', 'in_progress', 'blocked', 'completed']
        .includes(task.status)
    )
  ) {
    throw new Error('Se recibieron tareas inválidas o no autorizadas.');
  }

  return response.tasks;
}

export async function getRemoteNotifications(
  accessToken: string,
  operatorId: string
): Promise<RemoteNotificationsResponse> {

  const response =
    await apiRequest<RemoteNotificationsResponse>(
      getMobileEndpoint('notifications'),
      { accessToken }
    );

  if (
    !operatorId ||
    !response ||
    !Array.isArray(response.notifications) ||
    response.total !== response.notifications.length ||
    !Number.isInteger(response.unread) ||
    response.unread < 0
  ) {
    throw new Error('Respuesta de notificaciones inválida.');
  }

  if (
    response.notifications.some(
      item => !item || item.recipient_id !== operatorId
    )
  ) {
    throw new Error('Notificaciones no autorizadas.');
  }

  return response;
}

export async function getRemoteTasksByQR(
  code: string,
  accessToken: string,
  operatorId: string
): Promise<RemoteTask[]> {

  const normalizedCode = code.trim().toUpperCase();

  if (!/^ORD-\d{6}$/.test(normalizedCode)) {
    throw new Error('Código inválido. Utiliza el formato ORD-005005.');
  }

  const response = await apiRequest<
    RemoteTaskResponse & { orderCode: string }
  >(
    `${getMobileEndpoint('qr')}?code=${normalizedCode}`,
    { accessToken }
  );

  if (
    !operatorId ||
    !response ||
    response.orderCode !== normalizedCode ||
    !Array.isArray(response.tasks) ||
    response.tasks.length === 0 ||
    response.total !== response.tasks.length ||
    response.tasks.some(
      task =>
        !task ||
        task.assigned_to !== operatorId ||
        task.orders?.order_number !== normalizedCode
    )
  ) {
    throw new Error('Pedido no disponible.');
  }

  return response.tasks;
}
