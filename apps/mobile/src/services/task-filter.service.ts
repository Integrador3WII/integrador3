import type { Task } from '../types/task';

export type OperatorTaskFilter =
  | 'all'
  | 'pending'
  | 'production'
  | 'review'
  | 'completed'
  | 'blocked'
  | 'production_completed';

export function matchesTaskFilter(
  task: Task,
  filter: OperatorTaskFilter
): boolean {

  if (filter === 'all') {
    return true;
  }

  if (task.source !== 'remote') {
    return task.status === filter;
  }

  switch (filter) {
    case 'pending':
      return task.remoteStatus === 'pending' ||
        task.remoteStatus === 'assigned';

    case 'production':
      return task.remoteStatus === 'in_progress';

    case 'blocked':
      return task.remoteStatus === 'blocked';

    case 'review':
      return task.remoteStatus === 'completed' &&
        task.orderStatus === 'quality_check';

    case 'completed':
      return task.remoteStatus === 'completed' &&
        task.orderStatus === 'delivered';

    case 'production_completed':
      return task.remoteStatus === 'completed';

    default:
      return false;
  }
}
