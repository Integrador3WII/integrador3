export type NotificationType =
  | 'task_assigned'
  | 'task_started'
  | 'task_review'
  | 'task_completed'
  | 'quality_approved'
  | 'quality_rejected'
  | 'remote_notice';

export type NotificationFilter =
  | 'all'
  | 'unread'
  | 'read';

export type NotificationPriority =
  | 'normal'
  | 'important'
  | 'urgent';

export interface OperatorNotification {
  id: string;

  operatorId: string;

  type: NotificationType;

  title: string;

  message: string;

  priority: NotificationPriority;

  taskId?: string;

  orderCode?: string;

  eventId: string;

  createdAt: string;

  isRead: boolean;

  readAt: string | null;

  source?: 'demo' | 'remote';

  remoteType?: string;

  orderId?: string | null;

  quoteId?: string | null;
}

export interface NotificationInput {
  operatorId: string;

  type: NotificationType;

  title: string;

  message: string;

  priority?: NotificationPriority;

  taskId?: string;

  orderCode?: string;

  eventId: string;

  createdAt?: string;
}

export interface NotificationSummary {
  total: number;

  unread: number;

  read: number;

  important: number;
}

export const NOTIFICATION_LABELS:
  Record<NotificationType, string> = {

  task_assigned:
    'Nueva tarea asignada',

  task_started:
    'Producción iniciada',

  task_review:
    'Pedido enviado a revisión',

  task_completed:
    'Pedido finalizado',

  quality_approved:
    'Control de calidad aprobado',

  quality_rejected:
    'Corrección requerida',

  remote_notice:
    'Notificación del sistema',
};

export const NOTIFICATION_FILTER_LABELS:
  Record<NotificationFilter, string> = {

  all: 'Todas',

  unread: 'Sin leer',

  read: 'Leídas',
};

export const NOTIFICATION_PRIORITY_LABELS:
  Record<NotificationPriority, string> = {

  normal: 'Normal',

  important: 'Importante',

  urgent: 'Urgente',
};
