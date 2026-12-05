import {
  STATUS_LABELS,
  PRIORITY_LABELS,
  type Task,
} from '../types/task';

import {
  REMOTE_STATUS_LABELS,
} from '../adapters/remote-task.adapter';

export function getTaskStatusLabel(
  task: Task
): string {
  if (
    task.source === 'remote' &&
    task.remoteStatus
  ) {
    return REMOTE_STATUS_LABELS[
      task.remoteStatus
    ];
  }

  return STATUS_LABELS[task.status];
}

export function getTaskPriorityLabel(
  task: Task
): string {
  if (task.source === 'remote') {
    return task.remotePriority !== undefined
      ? `Prioridad ${task.remotePriority}`
      : 'No disponible';
  }

  return PRIORITY_LABELS[task.priority];
}

export function canAdvanceTask(
  task: Task
): boolean {
  if (task.source === 'remote') {
    return (
      task.remoteStatus === 'assigned' ||
      task.remoteStatus === 'in_progress'
    );
  }

  return (
    task.status === 'pending' ||
    task.status === 'production'
  );
}

export function canInspectTask(
  task: Task
): boolean {
  if (task.source === 'remote') {
    return task.remoteStatus === 'completed';
  }

  return task.status === 'review';
}

export function getRemoteTaskSummary(
  tasks: Task[]
) {
  const remote = tasks.filter(
    task => task.source === 'remote'
  );

  return {
    total: remote.length,

    pending: remote.filter(
      task => task.remoteStatus === 'pending'
    ).length,

    assigned: remote.filter(
      task => task.remoteStatus === 'assigned'
    ).length,

    production: remote.filter(
      task => task.remoteStatus === 'in_progress'
    ).length,

    blocked: remote.filter(
      task => task.remoteStatus === 'blocked'
    ).length,

    productionCompleted: remote.filter(
      task => task.remoteStatus === 'completed'
    ).length,
  };
}
