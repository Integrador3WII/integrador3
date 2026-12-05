export type TaskStatus =
  | 'pending'
  | 'production'
  | 'review'
  | 'completed';

export type TaskPriority =
  | 'high'
  | 'medium'
  | 'normal';

export type GarmentType =
  | 'polo'
  | 'shirt'
  | 'hoodie'
  | 'bag';

export type RemoteProductionStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'blocked'
  | 'completed';

export interface Task {
  id: string;
  code: string;
  title: string;
  customer: string;
  quantity: number;
  status: TaskStatus;
  priority: TaskPriority;
  garment: GarmentType;
  deadline: string;
  operatorId: string;

  source?: 'demo' | 'remote';
  remoteStatus?: RemoteProductionStatus;
  orderId?: string;
  orderItemId?: string;
  orderStatus?: string;
  remotePriority?: number;
  color?: string;
  size?: string;
  notes?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  production: 'En producción',
  review: 'En revisión',
  completed: 'Finalizado',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Alta prioridad',
  medium: 'Prioridad media',
  normal: 'Normal',
};
