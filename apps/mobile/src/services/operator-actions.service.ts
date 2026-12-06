import { API_CONFIG } from '../config/api.config';
import { querySupabase } from './remote-operator.service';
import { createFetchWithTimeout } from '../api/fetch-with-timeout';
import { getMobileEndpoint } from '../config/mobile-endpoints';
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

export interface RemoteQualityInspection {
  id: string;
  order_id: string;
  performed_by: string | null;
  result: 'pending' | 'approved' | 'rework' | 'rejected';
  notes: string | null;
  evidence_path: string | null;
  checked_at: string;
  created_at: string;
}

interface QualityHistoryResponse {
  taskId: string;
  orderId: string;
  inspections: RemoteQualityInspection[];
  total: number;
}

interface PersistentQualityResponse {
  mode: 'persistent';
  persisted: true;
  taskId: string;
  orderId: string;
  inspection: RemoteQualityInspection;
  message: string;
}

interface PersistentProductionResponse {
  mode: 'persistent';
  persisted: true;
  taskId: string;
  orderId: string;
  status: 'in_progress' | 'completed';
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
  message: string;
}

interface PersistentNotificationResponse {
  mode: 'persistent';
  persisted: true;
  action: 'mark_read' | 'mark_all_read';
  notificationId?: string;
  readAt?: string;
  updated?: number;
  message: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateInspection(
  inspection: RemoteQualityInspection,
  orderId: string
): boolean {
  return Boolean(
    inspection &&
    typeof inspection.id === 'string' &&
    UUID_PATTERN.test(inspection.id) &&
    inspection.order_id === orderId &&
    [
      'pending',
      'approved',
      'rework',
      'rejected',
    ].includes(inspection.result) &&
    (
      inspection.performed_by === null ||
      typeof inspection.performed_by === 'string'
    ) &&
    (
      inspection.notes === null ||
      typeof inspection.notes === 'string'
    ) &&
    (
      inspection.evidence_path === null ||
      typeof inspection.evidence_path === 'string'
    ) &&
    Number.isFinite(
      Date.parse(inspection.checked_at)
    ) &&
    Number.isFinite(
      Date.parse(inspection.created_at)
    )
  );
}

// ==========================================
// HISTORIAL REAL DEL PEDIDO
// ==========================================

export async function loadOrderHistory(
  operatorId: string,
  taskId: string
) {
  const response = await apiRequest<HistoryResponse>(
    `operator-history?taskId=${encodeURIComponent(taskId)}`,
    {
      accessToken:
        await getActiveAccessToken(operatorId),
    }
  );

  if (
    !response ||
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

// ==========================================
// PRODUCCIÓN PERSISTENTE
// ==========================================


export async function validateProduction(
  operatorId: string,
  taskId: string,
  status: 'in_progress' | 'completed'
): Promise<PersistentProductionResponse> {

  const token = await getActiveAccessToken(operatorId);

  const params = {
    select: 'id,order_id,assigned_to,status,started_at,completed_at,updated_at',
    id: 'eq.' + taskId,
    assigned_to: 'eq.' + operatorId,
  };

  const before = await querySupabase<any[]>(
    'production_tasks', params, token
  );

  if (before.length !== 1 ||
      before[0].assigned_to !== operatorId) {
    throw new Error('Tarea no autorizada.');
  }

  const request = createFetchWithTimeout(API_CONFIG.timeout);

  const response = await request(
    new URL(
      '/rest/v1/rpc/staff_update_production_task',
      API_CONFIG.supabaseUrl
    ).toString(),
    {
      method: 'POST',
      redirect: 'error',
      headers: {
        apikey: API_CONFIG.supabasePublishableKey,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_task_id: taskId,
        p_status: status,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(
      error?.message || 'No se pudo actualizar la producción.'
    );
  }

  const rows = await querySupabase<any[]>(
    'production_tasks', params, token
  );

  const task = rows[0];

  if (rows.length !== 1 ||
      task.assigned_to !== operatorId ||
      task.status !== status) {
    throw new Error('No se pudo confirmar el cambio.');
  }

  return {
    mode: 'persistent',
    persisted: true,
    taskId: task.id,
    orderId: task.order_id,
    status,
    startedAt: task.started_at,
    completedAt: task.completed_at,
    updatedAt: task.updated_at,
    message: status === 'in_progress'
      ? 'Producción iniciada correctamente.'
      : 'Producción finalizada correctamente.',
  };
}

export async function validateQuality(
  operatorId: string,
  taskId: string,
  observation: string,
  evidencePath?: string
) {
  const normalizedObservation =
    observation.trim();

  if (normalizedObservation.length > 500) {
    throw new Error(
      'La observación no puede superar los 500 caracteres.'
    );
  }

  const response =
    await apiRequest<PersistentQualityResponse>(
      getMobileEndpoint('quality'),
      {
        method: 'POST',
        accessToken:
          await getActiveAccessToken(operatorId),
        body: {
          taskId,
          result: 'pending',
          observation: normalizedObservation,
          evidencePath: evidencePath ?? null,
        },
      }
    );

  if (
    !response ||
    response.mode !== 'persistent' ||
    response.persisted !== true ||
    response.taskId !== taskId ||
    !validateInspection(
      response.inspection,
      response.orderId
    ) ||
    response.inspection.result !== 'pending' ||
    response.inspection.performed_by !== operatorId ||
    response.inspection.evidence_path !==
      (evidencePath ?? null) ||
    typeof response.message !== 'string'
  ) {
    throw new Error(
      'No se pudo confirmar el registro de la inspección.'
    );
  }

  return response;
}

// ==========================================
// CONSULTAR DECISIONES DE ADMINISTRACIÓN
// ==========================================

export async function loadQualityInspections(
  operatorId: string,
  taskId: string
): Promise<RemoteQualityInspection[]> {

  const response =
    await apiRequest<QualityHistoryResponse>(
      `operator-quality?taskId=${encodeURIComponent(taskId)}`,
      {
        method: 'GET',
        accessToken:
          await getActiveAccessToken(operatorId),
      }
    );

  if (
    !response ||
    response.taskId !== taskId ||
    typeof response.orderId !== 'string' ||
    !UUID_PATTERN.test(response.orderId) ||
    !Array.isArray(response.inspections) ||
    response.total !== response.inspections.length ||
    response.inspections.some(
      inspection =>
        !validateInspection(
          inspection,
          response.orderId
        )
    )
  ) {
    throw new Error(
      'No se pudieron verificar las inspecciones del pedido.'
    );
  }

  return response.inspections;
}

// ==========================================
// MARCAR NOTIFICACIÓN COMO LEÍDA
// ==========================================


interface NotificationReadRow {
  id: string;
  recipient_id: string;
  read_at: string | null;
}

async function updateRemoteNotifications(
  operatorId: string,
  notificationId?: string
): Promise<NotificationReadRow[]> {

  const token = await getActiveAccessToken(operatorId);

  const { API_CONFIG } = await import('../config/api.config');

  const { createFetchWithTimeout } =
    await import('../api/fetch-with-timeout');

  const url = new URL(
    '/rest/v1/notifications',
    API_CONFIG.supabaseUrl
  );

  url.searchParams.set(
    'recipient_id',
    'eq.' + operatorId
  );

  url.searchParams.set('read_at', 'is.null');

  url.searchParams.set(
    'select',
    'id,recipient_id,read_at'
  );

  if (notificationId) {
    url.searchParams.set(
      'id',
      'eq.' + notificationId
    );
  }

  const request = createFetchWithTimeout(
    API_CONFIG.timeout
  );

  const response = await request(url.toString(), {
    method: 'PATCH',
    redirect: 'error',
    headers: {
      apikey: API_CONFIG.supabasePublishableKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      read_at: new Date().toISOString(),
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      error?.message ||
      'No se pudo actualizar la notificación.'
    );
  }

  const rows = await response.json() as NotificationReadRow[];

  if (
    !Array.isArray(rows) ||
    rows.some(item =>
      item.recipient_id !== operatorId ||
      typeof item.read_at !== 'string' ||
      (notificationId && item.id !== notificationId)
    )
  ) {
    throw new Error('Respuesta de notificaciones inválida.');
  }

  return rows;
}

export async function validateNotificationRead(
  operatorId: string,
  notificationId: string
) {

  if (!notificationId.trim()) {
    throw new Error('Notificación inválida.');
  }

  await updateRemoteNotifications(
    operatorId,
    notificationId
  );

  const token = await getActiveAccessToken(operatorId);

  const rows = await querySupabase<NotificationReadRow[]>(
    'notifications',
    {
      select: 'id,recipient_id,read_at',
      id: 'eq.' + notificationId,
      recipient_id: 'eq.' + operatorId,
      limit: '1',
    },
    token
  );

  const row = rows[0];

  if (
    rows.length !== 1 ||
    !row ||
    row.id !== notificationId ||
    row.recipient_id !== operatorId ||
    !row.read_at
  ) {
    throw new Error(
      'No se confirmó la lectura de la notificación.'
    );
  }

  return {
    mode: 'persistent' as const,
    persisted: true as const,
    action: 'mark_read' as const,
    notificationId,
    readAt: row.read_at,
    message: 'Notificación marcada como leída.',
  };
}

export async function validateAllNotificationsRead(
  operatorId: string
) {

  const rows = await updateRemoteNotifications(
    operatorId
  );

  return {
    mode: 'persistent' as const,
    persisted: true as const,
    action: 'mark_all_read' as const,
    updated: rows.length,
    message: 'Notificaciones marcadas como leídas.',
  };
}
