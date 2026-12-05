
import type {
  QualityEvidence,
} from '../types/quality';

// CONTRATO COMÚN DE ALMACENAMIENTO.
//
// Metro seleccionará automáticamente:
// evidenceStorage.native.ts para Android.
// evidenceStorage.web.ts para Web.
//
// Este archivo también proporciona los tipos
// necesarios para la resolución de TypeScript.

function unsupported(): never {
  throw new Error(
    'Almacenamiento no disponible en esta plataforma.'
  );
}

export async function saveEvidenceFile(
  _sourceUri: string,
  _fileName: string
): Promise<string> {
  return unsupported();
}

export async function getEvidenceFileSize(
  _uri: string
): Promise<number> {
  return unsupported();
}

export async function readEvidenceHeader(
  _uri: string
): Promise<Uint8Array> {
  return unsupported();
}

export async function resolveEvidenceUri(
  _evidence: QualityEvidence
): Promise<string> {
  return unsupported();
}

export async function deleteEvidenceFile(
  _uri: string
): Promise<void> {
  unsupported();
}

export function releaseEvidenceUri(
  _uri: string
): void {
  // Sin recursos temporales.
}

