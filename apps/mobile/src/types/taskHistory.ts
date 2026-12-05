
import type { TaskStatus } from './task';

import type {
  QualityResult,
} from './quality';

export type TaskHistorySource =
  | 'production'
  | 'quality';

export interface TaskHistory {
  id: string;

  taskId: string;

  operatorId: string;

  operatorName: string;

  previousStatus: TaskStatus;

  newStatus: TaskStatus;

  observation: string;

  createdAt: string;

  // Campos opcionales para mantener
  // compatibilidad con el historial anterior.

  source?: TaskHistorySource;

  inspectionId?: string;

  qualityResult?: QualityResult;
}

export interface TaskTransition {
  taskId: string;

  operatorId: string;

  operatorName: string;

  newStatus: TaskStatus;

  observation?: string;
}
