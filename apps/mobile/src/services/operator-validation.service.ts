import {
  validateProduction,
  validateQuality,
  validateNotificationRead,
  validateAllNotificationsRead,
} from './operator-actions.service';

import type { Task } from '../types/task';

export async function validateTaskProgress(
  operatorId: string,
  task: Task
): Promise<string> {
  if (
    task.source !== 'remote' ||
    task.operatorId !== operatorId
  ) {
    throw new Error('Tarea no autorizada.');
  }

  const currentStatus = task.remoteStatus;

  if (
    currentStatus !== 'pending' &&
    currentStatus !== 'assigned' &&
    currentStatus !== 'blocked' &&
    currentStatus !== 'in_progress'
  ) {
    throw new Error(
      'El estado actual no permite avanzar la producción.'
    );
  }

  const targetStatus =
    currentStatus === 'in_progress'
      ? 'completed'
      : 'in_progress';

  const response = await validateProduction(
    operatorId,
    task.id,
    targetStatus
  );

  return response.message;
}

export async function validateTaskInspection(
  operatorId: string,
  task: Task,
  observation: string
): Promise<string> {
  if (
    task.source !== 'remote' ||
    task.operatorId !== operatorId
  ) {
    throw new Error('Tarea no autorizada.');
  }

  if (task.remoteStatus !== 'completed') {
    throw new Error(
      'La producción todavía no ha terminado.'
    );
  }

  if (observation.trim().length > 500) {
    throw new Error(
      'La observación no puede superar 500 caracteres.'
    );
  }

  const response = await validateQuality(
    operatorId,
    task.id,
    observation
  );

  return response.message;
}

export async function validateReadNotice(
  operatorId: string,
  notificationId?: string
): Promise<string> {
  const response = notificationId
    ? await validateNotificationRead(
        operatorId,
        notificationId
      )
    : await validateAllNotificationsRead(
        operatorId
      );

  return response.message;
}