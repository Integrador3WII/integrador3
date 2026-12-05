import { Platform } from 'react-native';
import { File } from 'expo-file-system';

import {
  getEvidencePreview,
  releaseEvidencePreview,
  verifyEvidenceFiles,
  MAX_EVIDENCE_SIZE,
} from './evidence.service';

import type {
  QualityEvidence,
} from '../types/quality';

export async function readEvidenceBytes(
  evidence: QualityEvidence
): Promise<ArrayBuffer> {

  await verifyEvidenceFiles([evidence]);

  let bytes: ArrayBuffer;

  if (Platform.OS === 'web') {

    const uri = await getEvidencePreview(evidence);

    try {
      if (!uri.startsWith('blob:')) {
        throw new Error(
          'Origen de fotografía no autorizado.'
        );
      }

      const response = await fetch(uri);

      if (!response.ok) {
        throw new Error(
          'No se pudo leer la fotografía.'
        );
      }

      bytes = await response.arrayBuffer();

    } finally {
      releaseEvidencePreview(uri);
    }

  } else {

    const file = new File(evidence.uri);

    if (!file.exists) {
      throw new Error(
        'La fotografía no existe.'
      );
    }

    bytes = await file.arrayBuffer();
  }

  if (
    bytes.byteLength <= 0 ||
    bytes.byteLength > MAX_EVIDENCE_SIZE ||
    bytes.byteLength !== evidence.size
  ) {
    throw new Error(
      'El tamaño de la fotografía no es válido.'
    );
  }

  return bytes;
}
