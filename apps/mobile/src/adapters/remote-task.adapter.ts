import type {
  RemoteTask,
} from '../services/remote-operator.service';

export interface OperatorRemoteTask {
  id: string;
  orderId: string;
  orderItemId: string;
  operatorId: string;
  code: string;
  title: string;
  quantity: number;
  color: string;
  size: string;
  status: RemoteTask['status'];
  orderStatus: string;
  priority: number;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function adaptRemoteTask(
  task: RemoteTask,
  operatorId: string
): OperatorRemoteTask {

  if (
    !operatorId ||
    task.assigned_to !== operatorId
  ) {
    throw new Error('Tarea no autorizada.');
  }

  if (
    !task.orders ||
    !task.order_items ||
    task.orders.id !== task.order_id ||
    task.order_items.id !== task.order_item_id
  ) {
    throw new Error('Pedido incompleto.');
  }

  if (
    !Number.isInteger(task.order_items.quantity) ||
    task.order_items.quantity <= 0
  ) {
    throw new Error('Cantidad de producción inválida.');
  }

  return {
    id: task.id,
    orderId: task.order_id,
    orderItemId: task.order_item_id,
    operatorId: task.assigned_to,
    code: task.orders.order_number,
    title: task.order_items.product_name_snapshot,
    quantity: task.order_items.quantity,
    color: task.order_items.color_snapshot,
    size: task.order_items.size_snapshot,
    status: task.status,
    orderStatus: task.orders.status,
    priority: task.priority,
    notes: task.notes,
    startedAt: task.started_at,
    completedAt: task.completed_at,
    createdAt: task.created_at,
    updatedAt: task.updated_at,
  };
}

export const REMOTE_STATUS_LABELS: Record<
  RemoteTask['status'],
  string
> = {
  pending: 'Pendiente',
  assigned: 'Asignada',
  in_progress: 'En producción',
  blocked: 'Bloqueada',
  completed: 'Producción terminada',
};

import type { Task, TaskStatus } from '../types/task';

export function adaptTaskForInterface(
  task: OperatorRemoteTask
): Task {
  const statusMap: Record<
    OperatorRemoteTask['status'],
    TaskStatus
  > = {
    pending: 'pending',
    assigned: 'pending',
    in_progress: 'production',
    blocked: 'pending',
    completed: 'review',
  };

  return {
    id: task.id,
    code: task.code,
    title: task.title,
    customer: 'No disponible',
    quantity: task.quantity,
    status: statusMap[task.status],
    priority: 'normal',
    garment: 'shirt',
    deadline: 'No disponible',
    operatorId: task.operatorId,

    source: 'remote',
    remoteStatus: task.status,
    orderId: task.orderId,
    orderItemId: task.orderItemId,
    orderStatus: task.orderStatus,
    remotePriority: task.priority,
    color: task.color,
    size: task.size,
    notes: task.notes,
    startedAt: task.startedAt,
    completedAt: task.completedAt,
  };
}
