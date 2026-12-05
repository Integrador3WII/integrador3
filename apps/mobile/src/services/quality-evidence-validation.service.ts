import {
  validateEvidenceList,
} from './evidence.service';

import {
  readEvidenceBytes,
} from './evidence-reader.service';

import {
  validateRemoteEvidence,
} from './remote-evidence.service';

import type {
  QualityEvidence,
} from '../types/quality';

import type { Task } from '../types/task';

export async function validateQualityEvidence(
  operatorId: string,
  task: Task,
  evidence: QualityEvidence[]
): Promise<number> {

  if (
    task.source !== 'remote' ||
    task.operatorId !== operatorId
  ) {
    throw new Error('Tarea no autorizada.');
  }

  if (task.remoteStatus !== 'completed') {
    throw new Error(
      'La producción debe estar terminada.'
    );
  }

  validateEvidenceList(evidence);

  let validated = 0;

  for (const item of evidence) {

    const bytes = await readEvidenceBytes(item);

    await validateRemoteEvidence(
      operatorId,
      task,
      item,
      bytes
    );

    validated += 1;
  }

  return validated;
}
