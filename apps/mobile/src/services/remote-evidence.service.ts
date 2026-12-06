import { apiRequest } from '../api/api.client';

import {
  getMobileEndpoint,
} from '../config/mobile-endpoints';

import {
  getActiveAccessToken,
} from './active-session.service';

import {
  QUALITY_EVIDENCE_CONFIG,
  type QualityEvidence,
} from '../types/quality';

import type { Task } from '../types/task';

interface EvidenceValidationResponse {
  mode: 'persistent';

  persisted: true;

  taskId: string;

  orderId: string;

  evidenceId: string;

  evidencePath: string;

  countVerified: boolean;

  evidence: {
    mimeType: string;

    extension: string;

    size: number;
  };

  message: string;
}

export async function validateRemoteEvidence(
  operatorId: string,
  task: Task,
  evidence: QualityEvidence,
  bytes: ArrayBuffer
): Promise<EvidenceValidationResponse> {

  if (
    task.source !== 'remote' ||
    task.operatorId !== operatorId
  ) {
    throw new Error(
      'Tarea no autorizada.'
    );
  }

  if (
    task.remoteStatus !== 'completed'
  ) {
    throw new Error(
      'La producción debe estar terminada.'
    );
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      task.id
    )
  ) {
    throw new Error(
      'Identificador inválido.'
    );
  }

  if (
    evidence.mimeType !== 'image/jpeg' &&
    evidence.mimeType !== 'image/png'
  ) {
    throw new Error(
      'Solo se permiten imágenes JPEG y PNG.'
    );
  }

  if (
    bytes.byteLength <= 0 ||
    bytes.byteLength >
      QUALITY_EVIDENCE_CONFIG.maxFileSize
  ) {
    throw new Error(
      'La imagen debe tener un tamaño máximo de 5 MB.'
    );
  }

  if (
    bytes.byteLength !== evidence.size
  ) {
    throw new Error(
      'El tamaño de la imagen no coincide.'
    );
  }

  const token =
    await getActiveAccessToken(
      operatorId
    );

  const response =
    await apiRequest<EvidenceValidationResponse>(
      `${getMobileEndpoint('evidence')}?taskId=${task.id}`,
      {
        method: 'POST',

        accessToken: token,

        binaryBody: bytes,

        binaryContentType:
          evidence.mimeType,
      }
    );

  if (
    !response ||
    response.mode !== 'persistent' ||
    response.persisted !== true ||
    response.taskId !== task.id ||
    typeof response.orderId !== 'string' ||
    typeof response.evidenceId !== 'string' ||
    typeof response.evidencePath !== 'string' ||
    response.evidence?.size !== bytes.byteLength ||
    response.evidence?.mimeType !== evidence.mimeType ||
    typeof response.message !== 'string'
  ) {
    throw new Error(
      'No se pudo confirmar el almacenamiento de la evidencia.'
    );
  }

  const expectedPath =
    `${response.orderId}/${response.evidenceId}.${response.evidence.extension}`;

  if (
    response.evidencePath !== expectedPath
  ) {
    throw new Error(
      'Ruta de evidencia inválida.'
    );
  }

  return response;
}