import type { Task } from '../types/task';

import {
  matchesTaskFilter,
} from './task-filter.service';

export function getTaskStatistics(tasks: Task[]) {
  const total = tasks.length;

  const pending = tasks.filter(task =>
    matchesTaskFilter(task, 'pending')
  ).length;

  const production = tasks.filter(task =>
    matchesTaskFilter(task, 'production')
  ).length;

  const blocked = tasks.filter(task =>
    matchesTaskFilter(task, 'blocked')
  ).length;

  const review = tasks.filter(task =>
    matchesTaskFilter(task, 'review')
  ).length;

  const productionCompleted = tasks.filter(task =>
    task.source === 'remote'
      ? task.remoteStatus === 'completed'
      : task.status === 'review' ||
        task.status === 'completed'
  ).length;

  const completed = tasks.filter(task =>
    matchesTaskFilter(task, 'completed')
  ).length;

  const progress = total > 0
    ? Math.round(
        (productionCompleted / total) * 100
      )
    : 0;

  return {
    total,
    pending,
    production,
    blocked,
    review,
    productionCompleted,
    completed,
    progress,
  };
}
