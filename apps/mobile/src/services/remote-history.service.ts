import { getActiveAccessToken } from './active-session.service';

import {
  querySupabase,
  querySupabaseRows,
} from './remote-operator.service';

export interface RemoteHistoryItem {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  created_at: string;
}

interface AssignedTask {
  id: string;
  order_id: string;
  assigned_to: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadRemoteHistory(
  operatorId: string,
  taskId: string,
  orderId: string
): Promise<RemoteHistoryItem[]> {

  if (
    !UUID_PATTERN.test(operatorId) ||
    !UUID_PATTERN.test(taskId) ||
    !UUID_PATTERN.test(orderId)
  ) {
    throw new Error('Identificadores inválidos.');
  }

  const token = await getActiveAccessToken(
    operatorId
  );

  const tasks = await querySupabase<AssignedTask[]>(
    'production_tasks',
    {
      select: 'id,order_id,assigned_to',
      id: `eq.${taskId}`,
      order_id: `eq.${orderId}`,
      assigned_to: `eq.${operatorId}`,
      limit: '1',
    },
    token
  );

  if (
    !Array.isArray(tasks) ||
    tasks.length !== 1 ||
    tasks[0].id !== taskId ||
    tasks[0].order_id !== orderId ||
    tasks[0].assigned_to !== operatorId
  ) {
    throw new Error(
      'No tienes autorización para consultar este pedido.'
    );
  }

  const history =
    await querySupabaseRows<RemoteHistoryItem>(
      'order_status_history',
      {
        select: [
          'id',
          'order_id',
          'from_status',
          'to_status',
          'created_at',
        ].join(','),
        order_id: `eq.${orderId}`,
        order: 'created_at.desc,id.asc',
      },
      token
    );

  for (const item of history) {
    if (
      !item ||
      !item.id ||
      item.order_id !== orderId ||
      typeof item.to_status !== 'string' ||
      typeof item.created_at !== 'string' ||
      !Number.isFinite(Date.parse(item.created_at))
    ) {
      throw new Error(
        'Registro de historial inválido.'
      );
    }
  }

  return history;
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