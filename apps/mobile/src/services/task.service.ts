import type {
  Task,
  TaskStatus,
} from '../types/task';

import type {
  TaskHistory,
  TaskTransition,
} from '../types/taskHistory';

const ALLOWED_TRANSITIONS: Record<
  TaskStatus,
  readonly TaskStatus[]
> = {
  pending: ['production'],
  production: ['review'],
  review: [],
  completed: [],
};

export function getAllowedTransitions(
  status: TaskStatus
): readonly TaskStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function canTransition(
  currentStatus: TaskStatus,
  newStatus: TaskStatus
): boolean {
  return ALLOWED_TRANSITIONS[
    currentStatus
  ].includes(newStatus);
}

export function getAssignedTasks(
  tasks: Task[],
  operatorId: string
): Task[] {
  return tasks.filter(
    (task) => task.operatorId === operatorId
  );
}

export function getAssignedTask(
  tasks: Task[],
  taskId: string,
  operatorId: string
): Task | undefined {
  return tasks.find(
    (task) =>
      task.id === taskId &&
      task.operatorId === operatorId
  );
}

export function transitionTask(
  tasks: Task[],
  transition: TaskTransition
): {
  tasks: Task[];
  history: TaskHistory;
} {
  const task = getAssignedTask(
    tasks,
    transition.taskId,
    transition.operatorId
  );

  if (!task) {
    throw new Error(
      'Pedido no disponible o no autorizado.'
    );
  }

  if (
    !canTransition(
      task.status,
      transition.newStatus
    )
  ) {
    throw new Error(
      'El cambio de estado no está permitido.'
    );
  }

  const history: TaskHistory = {
    id: `${task.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`,

    taskId: task.id,

    operatorId: transition.operatorId,

    operatorName: transition.operatorName,

    previousStatus: task.status,

    newStatus: transition.newStatus,

    observation:
      transition.observation?.trim() || '',

    createdAt: new Date().toISOString(),
  };

  const updatedTasks = tasks.map(
    (item) =>
      item.id === task.id
        ? {
            ...item,
            status: transition.newStatus,
          }
        : item
  );

  return {
    tasks: updatedTasks,
    history,
  };
}

export function getProgress(
  status: TaskStatus
): number {
  const progress: Record<TaskStatus, number> = {
    pending: 0,
    production: 33,
    review: 67,
    completed: 100,
  };

  return progress[status];
}

export function getActionLabel(
  status: TaskStatus
): string {
  const labels: Record<TaskStatus, string> = {
    pending: 'Iniciar producción',
    production: 'Enviar a revisión',
    review: 'Pendiente de control de calidad',
    completed: 'Pedido finalizado',
  };

  return labels[status];
}