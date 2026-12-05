
import {
  Directory,
  File,
  Paths,
} from 'expo-file-system';

import type {
  QualityEvidence,
} from '../types/quality';

// ==========================================
// CONFIGURACIÓN
// ==========================================

const MAX_FILE_SIZE = 5 * 1024 * 1024;

// ==========================================
// DIRECTORIO PERMANENTE DE EVIDENCIAS
// ==========================================

const evidenceDirectory = new Directory(
  Paths.document,
  'textilflow',
  'quality-evidence'
);

// ==========================================
// CREAR DIRECTORIO
// ==========================================

function ensureDirectory(): void {

  if (!evidenceDirectory.exists) {

    evidenceDirectory.create({
      intermediates: true,
      idempotent: true,
    });
  }
}

// ==========================================
// GUARDAR FOTOGRAFÍA
// ==========================================

export async function saveEvidenceFile(
  sourceUri: string,
  fileName: string
): Promise<string> {

  ensureDirectory();

  if (
    !/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png)$/.test(
      fileName
    )
  ) {
    throw new Error(
      'Nombre de archivo inválido.'
    );
  }

  const source = new File(sourceUri);

  if (!source.exists) {
    throw new Error(
      'La fotografía seleccionada no existe.'
    );
  }

  const destination = new File(
    evidenceDirectory,
    fileName
  );

  if (destination.exists) {
    throw new Error(
      'Ya existe una evidencia con ese identificador.'
    );
  }

  try {

    await source.copy(destination);

    if (!destination.exists) {
      throw new Error(
        'No se pudo guardar la fotografía.'
      );
    }

    return destination.uri;

  } catch (error) {

    try {

      if (destination.exists) {
        await destination.delete();
      }

    } catch (cleanupError) {

      console.error(
        'Error limpiando evidencia:',
        cleanupError
      );
    }

    throw error;
  }
}

// ==========================================
// OBTENER TAMAÑO REAL
// ==========================================

export async function getEvidenceFileSize(
  uri: string
): Promise<number> {

  const file = new File(uri);

  if (!file.exists) {
    throw new Error(
      'No se encontró la fotografía.'
    );
  }

  const size = file.size;

  if (
    !Number.isFinite(size) ||
    size <= 0
  ) {
    throw new Error(
      'La fotografía está vacía o no es válida.'
    );
  }

  return size;
}

// ==========================================
// LEER CABECERA DE LA FOTOGRAFÍA
// SIN FILE SYSTEM FILE HANDLE
// ==========================================

export async function readEvidenceHeader(
  uri: string
): Promise<Uint8Array> {

  const file = new File(uri);

  if (!file.exists) {
    throw new Error(
      'No se encontró la fotografía.'
    );
  }

  const size = file.size;

  if (
    !Number.isFinite(size) ||
    size <= 0
  ) {
    throw new Error(
      'La fotografía está vacía.'
    );
  }

  if (size > MAX_FILE_SIZE) {
    throw new Error(
      'La fotografía supera el máximo de 5 MiB.'
    );
  }

  try {

    console.log(
      '[EVIDENCE NATIVE] Leyendo fotografía:',
      size,
      'bytes'
    );

    // NUEVO MÉTODO DE LECTURA DIRECTA

    const bytes = await file.bytes();

    if (!bytes || bytes.length === 0) {

      throw new Error(
        'La fotografía no contiene datos.'
      );
    }

    if (bytes.length > MAX_FILE_SIZE) {

      throw new Error(
        'La fotografía supera el tamaño permitido.'
      );
    }

    const header = bytes.slice(0, 12);

    console.log(
      '[EVIDENCE NATIVE] Lectura correcta:',
      header.length,
      'bytes de cabecera'
    );

    return header;

  } catch (error) {

    console.error(
      '[EVIDENCE NATIVE] Error de lectura:',
      error
    );

    throw new Error(
      'No se pudo leer la fotografía. Intenta capturarla nuevamente.'
    );
  }
}

// ==========================================
// OBTENER URI PARA VISUALIZACIÓN
// ==========================================

export async function resolveEvidenceUri(
  evidence: QualityEvidence
): Promise<string> {

  if (evidence.storage !== 'native') {

    throw new Error(
      'Tipo de almacenamiento incompatible.'
    );
  }

  const file = new File(evidence.uri);

  if (!file.exists) {

    throw new Error(
      'La evidencia ya no está disponible.'
    );
  }

  return file.uri;
}

// ==========================================
// ELIMINAR FOTOGRAFÍA
// ==========================================

export async function deleteEvidenceFile(
  uri: string
): Promise<void> {

  ensureDirectory();

  const directoryUri =
    evidenceDirectory.uri.replace(
      /\/$/,
      ''
    ) + '/';

  if (!uri.startsWith(directoryUri)) {

    throw new Error(
      'No se puede eliminar un archivo externo.'
    );
  }

  const file = new File(uri);

  if (file.exists) {
    await file.delete();
  }
}

// ==========================================
// LIBERAR URI
// ==========================================

export function releaseEvidenceUri(
  _uri: string
): void {

  // Android utiliza archivos permanentes.
  // No necesita liberar URLs temporales.
}
