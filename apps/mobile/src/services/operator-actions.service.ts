import { apiRequest } from '../api/api.client';

import {
  getActiveAccessToken,
} from './active-session.service';

export interface OrderHistoryItem {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  created_at: string;
}

interface HistoryResponse {
  taskId: string;
  orderId: string;
  history: OrderHistoryItem[];
  total: number;
  limit: number;
  scope: 'order';
}

interface ValidationResponse {
  mode: 'validation_only';
  persisted: false;
  message: string;
}

function validateResponse(
  response: ValidationResponse
) {
  if (
    response.mode !== 'validation_only' ||
    response.persisted !== false
  ) {
    throw new Error(
      'Respuesta inesperada del servidor.'
    );
  }

  return response;
}

export async function loadOrderHistory(
  operatorId: string,
  taskId: string
) {
  const response = await apiRequest<HistoryResponse>(
    `operator-history?taskId=${encodeURIComponent(taskId)}`,
    {
      accessToken: await getActiveAccessToken(operatorId),
    }
  );

  if (
    response.taskId !== taskId ||
    response.scope !== 'order' ||
    !Array.isArray(response.history) ||
    response.history.some(
      item => item.order_id !== response.orderId
    )
  ) {
    throw new Error('Historial inválido.');
  }

  return response.history;
}

export async function validateProduction(
  operatorId: string,
  taskId: string,
  status: 'in_progress' | 'completed'
) {
  const response = await apiRequest<ValidationResponse>(
    'operator-production',
    {
      method: 'POST',
      accessToken: await getActiveAccessToken(operatorId),
      body: {
        taskId,
        status,
      },
    }
  );

  return validateResponse(response);
}

export async function validateQuality(
  operatorId: string,
  taskId: string,
  observation: string
) {
  const response = await apiRequest<ValidationResponse>(
    'operator-quality',
    {
      method: 'POST',
      accessToken: await getActiveAccessToken(operatorId),
      body: {
        taskId,
        result: 'pending',
        observation: observation.trim(),
      },
    }
  );

  return validateResponse(response);
}

export async function validateNotificationRead(
  operatorId: string,
  notificationId: string
) {
  const response = await apiRequest<ValidationResponse>(
    'operator-notifications',
    {
      method: 'PATCH',
      accessToken: await getActiveAccessToken(operatorId),
      body: {
        action: 'mark_read',
        notificationId,
      },
    }
  );

  return validateResponse(response);
}

export async function validateAllNotificationsRead(
  operatorId: string
) {
  const response = await apiRequest<ValidationResponse>(
    'operator-notifications',
    {
      method: 'PATCH',
      accessToken: await getActiveAccessToken(operatorId),
      body: {
        action: 'mark_all_read',
      },
    }
  );

  return validateResponse(response);
}
