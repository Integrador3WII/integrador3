
import type { Operator } from '../types/auth';

import type {
  ProfileRow,
  ProductionTaskRow,
  MobileOrderRow,
  MobileOrderItemRow,
  QualityCheckRow,
  NotificationRow,
  OrderStatusHistoryRow,
  ProductionTaskStatus,
  OrderStatus,
  SupabaseQualityResult,
  SupabaseNotificationType,
  Json,
} from '../types/supabase';

import { getInitials } from '../utils/getInitials';

// ==================================================
// MODELOS DE LECTURA PARA LA APP
// ==================================================

export interface MobileProductionTask {
  id: string;
  orderId: string;
  orderItemId: string;
  operatorId: string;
  orderCode: string;
  title: string;
  quantity: number;
  color: string;
  size: string;
  status: ProductionTaskStatus;
  orderStatus: OrderStatus;
  priority: number;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MobileQualityCheck {
  id: string;
  orderId: string;
  performedBy: string | null;
  result: SupabaseQualityResult;
  checklist: Json;
  observation: string;
  checkedAt: string;
  createdAt: string;
}

export interface MobileNotification {
  id: string;
  operatorId: string;
  type: SupabaseNotificationType;
  title: string;
  message: string;
  orderId: string | null;
  quoteId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface MobileOrderHistory {
  id: string;
  orderId: string;
  previousStatus: OrderStatus | null;
  newStatus: OrderStatus;
  changedBy: string | null;
  observation: string;
  createdAt: string;
}

// ==================================================
// VALIDACIÓN LOCAL DE PERFIL
// No sustituye la autorización del servidor.
// ==================================================

export function canAccessOperatorApp(
  profile: ProfileRow | null | undefined,
  authenticatedUserId: string,
): boolean {
  return Boolean(
    authenticatedUserId &&
    profile &&
    profile.id === authenticatedUserId &&
    profile.role === 'operator' &&
    profile.is_active === true &&
    profile.is_superadmin === false
  );
}

// ==================================================
// ADAPTADOR DE OPERADOR
// ==================================================

export function adaptOperatorProfile(
  profile: ProfileRow,
  authenticatedUserId: string,
  authenticatedEmail: string,
): Operator {
  if (!canAccessOperatorApp(
    profile,
    authenticatedUserId,
  )) {
    throw new Error(
      'El usuario no está autorizado como operador.',
    );
  }

  const email = authenticatedEmail.trim();

  if (!email) {
    throw new Error(
      'El usuario no tiene un correo disponible.',
    );
  }

  const fullName =
    profile.full_name?.trim() || 'Operador';

  return {
    id: profile.id,
    fullName,
    email,
    role: 'operator',
    isActive: true,
    initials: getInitials(fullName),
  };
}

// ==================================================
// VALIDACIÓN LOCAL DE ASIGNACIÓN
// ==================================================

export function isTaskAssignedToOperator(
  task: ProductionTaskRow,
  operatorId: string,
): boolean {
  return Boolean(
    operatorId &&
    task.assigned_to === operatorId
  );
}

// ==================================================
// ADAPTADOR DE PRODUCCIÓN
// ==================================================

export function adaptProductionTask(
  task: ProductionTaskRow,
  order: MobileOrderRow,
  item: MobileOrderItemRow,
  operatorId: string,
): MobileProductionTask {
  if (!isTaskAssignedToOperator(task, operatorId)) {
    throw new Error(
      'La tarea no está asignada al operador.',
    );
  }

  if (
    task.order_id !== order.id ||
    task.order_item_id !== item.id ||
    item.order_id !== order.id
  ) {
    throw new Error(
      'Las relaciones de producción son inconsistentes.',
    );
  }

  return {
    id: task.id,
    orderId: order.id,
    orderItemId: item.id,
    operatorId,
    orderCode: order.order_number,
    title: item.product_name_snapshot,
    quantity: item.quantity,
    color: item.color_snapshot,
    size: item.size_snapshot,
    status: task.status,
    orderStatus: order.status,
    priority: task.priority,
    notes: task.notes,
    startedAt: task.started_at,
    completedAt: task.completed_at,
    createdAt: task.created_at,
    updatedAt: task.updated_at,
  };
}

// ==================================================
// ADAPTADOR DE CALIDAD
// Recibe registros previamente autorizados por la API.
// ==================================================

export function adaptQualityCheck(
  check: QualityCheckRow,
): MobileQualityCheck {
  return {
    id: check.id,
    orderId: check.order_id,
    performedBy: check.performed_by,
    result: check.result,
    checklist: check.checklist,
    observation: check.notes ?? '',
    checkedAt: check.checked_at,
    createdAt: check.created_at,
  };
}

// ==================================================
// ADAPTADOR DE NOTIFICACIONES
// ==================================================

export function adaptNotification(
  notification: NotificationRow,
  operatorId: string,
): MobileNotification {
  if (
    !operatorId ||
    notification.recipient_id !== operatorId
  ) {
    throw new Error(
      'La notificación no pertenece al operador.',
    );
  }

  return {
    id: notification.id,
    operatorId,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    orderId: notification.order_id,
    quoteId: notification.quote_id,
    isRead: notification.read_at !== null,
    readAt: notification.read_at,
    createdAt: notification.created_at,
  };
}

// ==================================================
// ADAPTADOR DE HISTORIAL
// Recibe registros previamente autorizados por la API.
// ==================================================

export function adaptOrderHistory(
  history: OrderStatusHistoryRow,
): MobileOrderHistory {
  return {
    id: history.id,
    orderId: history.order_id,
    previousStatus: history.from_status,
    newStatus: history.to_status,
    changedBy: history.changed_by,
    observation: history.note ?? '',
    createdAt: history.created_at,
  };
}
