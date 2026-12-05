import { apiRequest } from '../api/api.client';
import { getMobileEndpoint } from '../config/mobile-endpoints';
import { getActiveAccessToken } from './active-session.service';

export interface RemoteHistoryItem {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  created_at: string;
}

interface RemoteHistoryResponse {
  taskId: string;
  orderId: string;
  history: RemoteHistoryItem[];
  total: number;
  limit: number;
  scope: 'order';
}

export async function loadRemoteHistory(
  operatorId: string,
  taskId: string,
  orderId: string
): Promise<RemoteHistoryItem[]> {

  const token = await getActiveAccessToken(operatorId);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) {
    throw new Error('Identificador de tarea inválido.');
  }

  const response = await apiRequest<RemoteHistoryResponse>(
    `${getMobileEndpoint('history')}?taskId=${taskId}`,
    {
      accessToken: token,
    }
  );

  if (
    response.taskId !== taskId ||
    response.orderId !== orderId ||
    response.scope !== 'order' ||
    !Array.isArray(response.history) ||
    response.total !== response.history.length
  ) {
    throw new Error('Historial remoto inválido.');
  }

  for (const item of response.history) {
    if (
      !item.id ||
      item.order_id !== orderId ||
      typeof item.to_status !== 'string' ||
      typeof item.created_at !== 'string' ||
      !Number.isFinite(Date.parse(item.created_at))
    ) {
      throw new Error('Registro de historial inválido.');
    }
  }

  return response.history;
}

export function getRemoteOrderStatusLabel(
  status: string | null
): string {
  switch (status) {
    case null:
      return 'Estado inicial';
    case 'confirmed':
      return 'Confirmado';
    case 'in_production':
      return 'En producción';
    case 'quality_check':
      return 'Control de calidad';
    case 'ready':
      return 'Listo';
    case 'delivered':
      return 'Entregado';
    case 'cancelled':
      return 'Cancelado';
    default:
      return status;
  }
}
