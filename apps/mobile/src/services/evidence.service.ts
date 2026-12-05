
import {
  Platform,
} from 'react-native';

import * as Crypto from 'expo-crypto';

import type {
  ImagePickerAsset,
} from 'expo-image-picker';

import {
  QUALITY_EVIDENCE_CONFIG,
  type QualityEvidence,
  type QualityEvidenceSource,
  type QualityEvidenceMimeType,
} from '../types/quality';

import {
  saveEvidenceFile,
  getEvidenceFileSize,
  readEvidenceHeader,
  resolveEvidenceUri,
  deleteEvidenceFile,
  releaseEvidenceUri,
} from './evidenceStorage';

// CONFIGURACIÓN

export const MAX_EVIDENCE_FILES =
  QUALITY_EVIDENCE_CONFIG.maxFiles;

export const MAX_EVIDENCE_SIZE =
  QUALITY_EVIDENCE_CONFIG.maxFileSize;

// DETECTAR FORMATO REAL DE LA IMAGEN

function detectMimeType(
  bytes: Uint8Array
): QualityEvidenceMimeType {
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  if (isJpeg) {
    return 'image/jpeg';
  }

  const pngSignature = [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
  ];

  const isPng =
    bytes.length >= 8 &&
    pngSignature.every(
      (value, index) =>
        bytes[index] === value
    );

  if (isPng) {
    return 'image/png';
  }

  throw new Error(
    'Formato no permitido. Utiliza imágenes JPEG o PNG.'
  );
}

// VALIDAR TAMAÑO

function validateFileSize(
  size: number
): void {
  if (
    !Number.isFinite(size) ||
    size <= 0
  ) {
    throw new Error(
      'La fotografía está vacía o es inválida.'
    );
  }

  if (size > MAX_EVIDENCE_SIZE) {
    throw new Error(
      'La fotografía no puede superar los 5 MiB.'
    );
  }
}

// VALIDAR CANTIDAD

export function validateEvidenceCount(
  currentCount: number,
  newCount: number = 1
): void {
  if (
    !Number.isInteger(currentCount) ||
    !Number.isInteger(newCount) ||
    currentCount < 0 ||
    newCount < 0
  ) {
    throw new Error(
      'Cantidad de evidencias inválida.'
    );
  }

  if (
    currentCount + newCount >
    MAX_EVIDENCE_FILES
  ) {
    throw new Error(
      `Solo puedes adjuntar ${MAX_EVIDENCE_FILES} fotografías por inspección.`
    );
  }
}

// FORMATEAR TAMAÑO PARA LA INTERFAZ

export function formatEvidenceSize(
  bytes: number
): string {
  if (
    !Number.isFinite(bytes) ||
    bytes <= 0
  ) {
    return '0 KB';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(
    bytes / (1024 * 1024)
  ).toFixed(2)} MB`;
}

// CREAR EVIDENCIA

export async function createEvidence(
  asset: ImagePickerAsset,
  source: QualityEvidenceSource
): Promise<QualityEvidence> {
  if (!asset.uri) {
    throw new Error(
      'No se recibió ninguna fotografía.'
    );
  }

  if (
    source !== 'camera' &&
    source !== 'gallery'
  ) {
    throw new Error(
      'Origen de fotografía inválido.'
    );
  }

  if (
    asset.type &&
    asset.type !== 'image'
  ) {
    throw new Error(
      'Solo se permiten fotografías.'
    );
  }

  // 1. COMPROBAR TAMAÑO REAL

  const size =
    await getEvidenceFileSize(
      asset.uri
    );

  validateFileSize(size);

  // 2. COMPROBAR FORMATO REAL

  const header =
    await readEvidenceHeader(
      asset.uri
    );

  const mimeType =
    detectMimeType(header);

  // 3. GENERAR IDENTIFICADOR

  const id =
    Crypto.randomUUID();

  const extension =
    mimeType === 'image/png'
      ? 'png'
      : 'jpg';

  const fileName =
    `evidence-${id}.${extension}`;

  // 4. GUARDAR FOTOGRAFÍA

  const uri =
    await saveEvidenceFile(
      asset.uri,
      fileName
    );

  // 5. VERIFICAR ARCHIVO GUARDADO

  try {
    const savedSize =
      await getEvidenceFileSize(uri);

    validateFileSize(savedSize);

    if (savedSize !== size) {
      throw new Error(
        'La fotografía no se guardó completamente.'
      );
    }

    // 6. CREAR METADATOS

    const evidence: QualityEvidence = {
      id,

      uri,

      fileName,

      mimeType,

      size: savedSize,

      createdAt:
        new Date().toISOString(),

      source,

      storage:
        Platform.OS === 'web'
          ? 'web'
          : 'native',

      width: asset.width,

      height: asset.height,
    };

    return evidence;

  } catch (error) {
    try {
      await deleteEvidenceFile(uri);
    } catch (cleanupError) {
      console.error(
        'Error limpiando evidencia incompleta:',
        cleanupError
      );
    }

    throw error;
  }
}

// VALIDAR METADATOS DE EVIDENCIAS

export function validateEvidenceList(
  evidence: QualityEvidence[]
): void {
  if (!Array.isArray(evidence)) {
    throw new Error(
      'Lista de evidencias inválida.'
    );
  }

  validateEvidenceCount(
    0,
    evidence.length
  );

  const identifiers =
    new Set<string>();

  const uris =
    new Set<string>();

  for (const item of evidence) {
    if (
      !item.id?.trim() ||
      !item.uri?.trim() ||
      !item.fileName?.trim()
    ) {
      throw new Error(
        'Existe una evidencia incompleta.'
      );
    }

    if (
      identifiers.has(item.id) ||
      uris.has(item.uri)
    ) {
      throw new Error(
        'No se permiten evidencias duplicadas.'
      );
    }

    identifiers.add(item.id);
    uris.add(item.uri);

    if (
      item.mimeType !== 'image/jpeg' &&
      item.mimeType !== 'image/png'
    ) {
      throw new Error(
        'Existe una fotografía con formato inválido.'
      );
    }

    validateFileSize(item.size);

    if (
      item.storage !== 'native' &&
      item.storage !== 'web'
    ) {
      throw new Error(
        'Almacenamiento de evidencia inválido.'
      );
    }
  }
}

// VERIFICAR EVIDENCIAS ANTES DE GUARDAR

export async function verifyEvidenceFiles(
  evidence: QualityEvidence[]
): Promise<void> {
  validateEvidenceList(evidence);

  for (const item of evidence) {
    const expectedStorage =
      Platform.OS === 'web'
        ? 'web'
        : 'native';

    if (
      item.storage !== expectedStorage
    ) {
      throw new Error(
        'La evidencia pertenece a otra plataforma.'
      );
    }

    const size =
      await getEvidenceFileSize(
        item.uri
      );

    validateFileSize(size);

    if (size !== item.size) {
      throw new Error(
        'El tamaño de una evidencia no coincide.'
      );
    }

    const header =
      await readEvidenceHeader(
        item.uri
      );

    const mimeType =
      detectMimeType(header);

    if (mimeType !== item.mimeType) {
      throw new Error(
        'El formato de una evidencia no coincide.'
      );
    }
  }
}

// OBTENER FOTOGRAFÍA PARA VISTA PREVIA

export async function getEvidencePreview(
  evidence: QualityEvidence
): Promise<string> {
  return resolveEvidenceUri(
    evidence
  );
}

// LIBERAR VISTA PREVIA

export function releaseEvidencePreview(
  uri: string
): void {
  releaseEvidenceUri(uri);
}

// ELIMINAR EVIDENCIA

export async function removeEvidence(
  evidence: QualityEvidence
): Promise<void> {
  await deleteEvidenceFile(
    evidence.uri
  );
}
