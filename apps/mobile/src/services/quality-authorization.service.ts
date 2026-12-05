import type {
  QualityResult,
  QualityInspection,
} from '../types/quality';

import type {
  Task,
} from '../types/task';

export function canSubmitQualityInspection(
  task: Task,
  operatorId: string,
  inspections: QualityInspection[]
): boolean {

  if (
    !operatorId.trim() ||
    task.operatorId !== operatorId ||
    task.status !== 'review'
  ) {
    return false;
  }

  const pendingInspection = inspections.some(
    (inspection) =>
      inspection.taskId === task.id &&
      inspection.result === 'pending'
  );

  return !pendingInspection;
}

export function validateMobileQualityResult(
  result: QualityResult
): void {

  if (result !== 'pending') {
    throw new Error(
      'Solo el administrador puede aprobar o rechazar una inspección.'
    );
  }
}
