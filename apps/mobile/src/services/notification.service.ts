
import type {
  NotificationInput,
  NotificationFilter,
  NotificationSummary,
  OperatorNotification,
} from '../types/notification';

import type {
  Task,
} from '../types/task';

import type {
  TaskHistory,
} from '../types/taskHistory';

import type {
  QualityInspection,
} from '../types/quality';

// ==========================================
// CREAR NOTIFICACIÓN
// ==========================================

export function createNotification(
  input: NotificationInput
): OperatorNotification {

  if (!input.operatorId.trim()) {
    throw new Error(
      'El operador destinatario es obligatorio.'
    );
  }

  if (!input.eventId.trim()) {
    throw new Error(
      'El identificador del evento es obligatorio.'
    );
  }

  if (!input.title.trim()) {
    throw new Error(
      'El título de la notificación es obligatorio.'
    );
  }

  if (!input.message.trim()) {
    throw new Error(
      'El mensaje de la notificación es obligatorio.'
    );
  }

  const createdAt =
    input.createdAt ??
    new Date().toISOString();

  if (
    !Number.isFinite(
      Date.parse(createdAt)
    )
  ) {
    throw new Error(
      'La fecha de la notificación no es válida.'
    );
  }

  return {

    id:
      `notification-${input.operatorId}-${input.eventId}`,

    operatorId: input.operatorId,

    type: input.type,

    title: input.title.trim(),

    message: input.message.trim(),

    priority:
      input.priority ?? 'normal',

    taskId: input.taskId,

    orderCode: input.orderCode,

    eventId: input.eventId,

    createdAt,

    isRead: false,

    readAt: null,
  };
}

// ==========================================
// ORDENAR NOTIFICACIONES
// ==========================================

export function sortNotifications(
  notifications: OperatorNotification[]
): OperatorNotification[] {

  return [...notifications].sort(
    (a, b) =>

      new Date(b.createdAt).getTime() -

      new Date(a.createdAt).getTime()
  );
}

// ==========================================
// AISLAMIENTO POR OPERADOR
// ==========================================

export function getOperatorNotifications(
  notifications: OperatorNotification[],
  operatorId: string
): OperatorNotification[] {

  return sortNotifications(

    notifications.filter(
      (notification) =>

        notification.operatorId ===
        operatorId
    )
  );
}

// ==========================================
// EVITAR DUPLICADOS
// ==========================================

export function addNotification(
  notifications: OperatorNotification[],
  notification: OperatorNotification
): OperatorNotification[] {

  const alreadyExists =
    notifications.some(

      (item) =>

        item.operatorId ===
          notification.operatorId &&

        item.eventId ===
          notification.eventId
    );

  if (alreadyExists) {
    return notifications;
  }

  return sortNotifications([

    notification,

    ...notifications,
  ]);
}

// ==========================================
// COMBINAR NOTIFICACIONES
// ==========================================

export function mergeNotifications(
  current: OperatorNotification[],
  incoming: OperatorNotification[],
  operatorId: string
): OperatorNotification[] {

  let result =
    getOperatorNotifications(
      current,
      operatorId
    );

  for (const notification of incoming) {

    if (
      notification.operatorId !==
      operatorId
    ) {
      continue;
    }

    result = addNotification(
      result,
      notification
    );
  }

  return sortNotifications(result);
}

// ==========================================
// NOTIFICACIÓN DE TAREA ASIGNADA
// ==========================================

export function createTaskAssignedNotification(
  task: Task,
  createdAt: string
): OperatorNotification {

  return createNotification({

    operatorId: task.operatorId,

    type: 'task_assigned',

    title: 'Tarea asignada',

    message:
      `Tienes asignado el pedido ${task.code}: ${task.title}.`,

    priority:
      task.priority === 'high'
        ? 'important'
        : 'normal',

    taskId: task.id,

    orderCode: task.code,

    eventId:
      `assignment-${task.id}`,

    createdAt,
  });
}

// ==========================================
// NOTIFICACIONES DE CAMBIO DE ESTADO
// ==========================================

export function createTaskHistoryNotification(
  task: Task,
  history: TaskHistory
): OperatorNotification | null {

  if (
    task.id !== history.taskId ||

    task.operatorId !==
      history.operatorId
  ) {
    return null;
  }

  // Las inspecciones generan sus propios avisos.
  // Evitamos duplicar eventos de calidad.

  if (
    history.source === 'quality' ||
    history.inspectionId
  ) {
    return null;
  }

  const base = {

    operatorId: history.operatorId,

    taskId: task.id,

    orderCode: task.code,

    eventId:
      `history-${history.id}`,

    createdAt: history.createdAt,
  };

  switch (history.newStatus) {

    case 'production':

      return createNotification({

        ...base,

        type: 'task_started',

        title: 'Producción iniciada',

        message:
          `El pedido ${task.code} se encuentra en producción.`,

        priority: 'normal',
      });

    case 'review':

      return createNotification({

        ...base,

        type: 'task_review',

        title: 'Pedido enviado a revisión',

        message:
          `El pedido ${task.code} está pendiente de control de calidad.`,

        priority: 'normal',
      });

    case 'completed':

      return createNotification({

        ...base,

        type: 'task_completed',

        title: 'Pedido finalizado',

        message:
          `El pedido ${task.code} ha finalizado correctamente.`,

        priority: 'important',
      });

    default:

      return null;
  }
}

// ==========================================
// NOTIFICACIONES DE CONTROL DE CALIDAD
// ==========================================

export function createQualityNotification(
  inspection: QualityInspection
): OperatorNotification {

  if (inspection.result === 'pending') {
    return createNotification({
      operatorId: inspection.operatorId,
      type: 'task_review',
      title: 'Inspección pendiente de autorización',
      message:
        'La inspección del pedido ' +
        inspection.orderCode +
        ' está registrada y pendiente de revisión administrativa.',
      priority: 'normal',
      taskId: inspection.taskId,
      orderCode: inspection.orderCode,
      eventId: 'quality-pending-' + inspection.id,
      createdAt: inspection.createdAt,
    });
  }

  const approved =
    inspection.result === 'approved';

  const observation =
    inspection.observation.trim();

  return createNotification({

    operatorId: inspection.operatorId,

    type: approved

      ? 'quality_approved'

      : 'quality_rejected',

    title: approved

      ? 'Control de calidad aprobado'

      : 'Corrección requerida',

    message: approved

      ? `El pedido ${inspection.orderCode} ha superado el control de calidad.`

      : `El pedido ${inspection.orderCode} requiere correcciones.${
          observation
            ? ` Motivo: ${observation}`
            : ''
        }`,

    priority: approved

      ? 'important'

      : 'urgent',

    taskId: inspection.taskId,

    orderCode: inspection.orderCode,

    eventId:
      `quality-${inspection.id}`,

    createdAt: inspection.createdAt,
  });
}

// ==========================================
// GENERAR NOTIFICACIONES AUTOMÁTICAS
// ==========================================

export function generateNotifications(
  tasks: Task[],
  history: TaskHistory[],
  inspections: QualityInspection[],
  operatorId: string,
  assignmentDate: string
): OperatorNotification[] {

  const assignedTasks = tasks.filter(

    (task) =>

      task.operatorId === operatorId
  );

  const taskMap = new Map(

    assignedTasks.map(

      (task) => [task.id, task]
    )
  );

  let notifications:
    OperatorNotification[] = [];

  // 1. Tareas asignadas

  for (const task of assignedTasks) {

    notifications = addNotification(

      notifications,

      createTaskAssignedNotification(
        task,
        assignmentDate
      )
    );
  }

  // 2. Cambios de estado

  for (const item of history) {

    if (
      item.operatorId !== operatorId
    ) {
      continue;
    }

    const task =
      taskMap.get(item.taskId);

    if (!task) {
      continue;
    }

    const notification =
      createTaskHistoryNotification(
        task,
        item
      );

    if (notification) {

      notifications = addNotification(

        notifications,

        notification
      );
    }
  }

  // 3. Inspecciones de calidad

  for (const inspection of inspections) {

    if (
      inspection.operatorId !== operatorId ||

      !taskMap.has(inspection.taskId)
    ) {
      continue;
    }

    notifications = addNotification(

      notifications,

      createQualityNotification(
        inspection
      )
    );
  }

  return sortNotifications(
    notifications
  );
}

// ==========================================
// MARCAR UNA NOTIFICACIÓN COMO LEÍDA
// ==========================================

export function markNotificationAsRead(
  notifications: OperatorNotification[],
  notificationId: string,
  operatorId: string
): OperatorNotification[] {

  const notification =
    notifications.find(

      (item) =>

        item.id === notificationId &&

        item.operatorId === operatorId
    );

  if (!notification) {

    throw new Error(
      'Notificación no disponible o no autorizada.'
    );
  }

  if (notification.isRead) {
    return notifications;
  }

  const readAt =
    new Date().toISOString();

  return notifications.map(

    (item) =>

      item.id === notificationId &&

      item.operatorId === operatorId

        ? {

            ...item,

            isRead: true,

            readAt,
          }

        : item
  );
}

// ==========================================
// MARCAR TODAS COMO LEÍDAS
// ==========================================

export function markAllNotificationsAsRead(
  notifications: OperatorNotification[],
  operatorId: string
): OperatorNotification[] {

  const readAt =
    new Date().toISOString();

  return notifications.map(

    (notification) => {

      if (

        notification.operatorId !==
          operatorId ||

        notification.isRead
      ) {
        return notification;
      }

      return {

        ...notification,

        isRead: true,

        readAt,
      };
    }
  );
}

// ==========================================
// FILTRAR NOTIFICACIONES
// ==========================================

export function filterNotifications(
  notifications: OperatorNotification[],
  operatorId: string,
  filter: NotificationFilter
): OperatorNotification[] {

  const assigned =
    getOperatorNotifications(
      notifications,
      operatorId
    );

  switch (filter) {

    case 'unread':

      return assigned.filter(

        (item) => !item.isRead
      );

    case 'read':

      return assigned.filter(

        (item) => item.isRead
      );

    default:

      return assigned;
  }
}

// ==========================================
// RESUMEN DE NOTIFICACIONES
// ==========================================

export function getNotificationSummary(
  notifications: OperatorNotification[],
  operatorId: string
): NotificationSummary {

  const assigned =
    getOperatorNotifications(
      notifications,
      operatorId
    );

  const unread = assigned.filter(

    (item) => !item.isRead
  ).length;

  const important = assigned.filter(

    (item) =>

      item.priority === 'important' ||

      item.priority === 'urgent'
  ).length;

  return {

    total: assigned.length,

    unread,

    read:
      assigned.length - unread,

    important,
  };
}

// ==========================================
// CONTADOR DE NOTIFICACIONES NO LEÍDAS
// ==========================================

export function getUnreadCount(
  notifications: OperatorNotification[],
  operatorId: string
): number {

  return getNotificationSummary(

    notifications,

    operatorId
  ).unread;
}

// ==========================================
// FORMATO DE FECHA RELATIVA
// ==========================================

export function formatNotificationDate(
  createdAt: string
): string {

  const date = new Date(createdAt);

  if (
    !Number.isFinite(date.getTime())
  ) {
    return 'Fecha no disponible';
  }

  const difference =
    Date.now() - date.getTime();

  const minutes = Math.floor(
    difference / 60000
  );

  const hours = Math.floor(
    minutes / 60
  );

  const days = Math.floor(
    hours / 24
  );

  if (minutes < 1 && difference >= 0) {

    return 'Ahora mismo';
  }

  if (minutes >= 1 && minutes < 60) {

    return minutes === 1

      ? 'Hace 1 minuto'

      : `Hace ${minutes} minutos`;
  }

  if (hours >= 1 && hours < 24) {

    return hours === 1

      ? 'Hace 1 hora'

      : `Hace ${hours} horas`;
  }

  if (days >= 1 && days < 7) {

    return days === 1

      ? 'Hace 1 día'

      : `Hace ${days} días`;
  }

  return date.toLocaleDateString(
    'es-BO',
    {

      day: '2-digit',

      month: 'short',

      year: 'numeric',
    }
  );
}

