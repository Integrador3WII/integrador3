
export type QualityResult =
  | 'pending'
  | 'approved'
  | 'rejected';

// FORMATOS DE IMAGEN PERMITIDOS

export type QualityEvidenceMimeType =
  | 'image/jpeg'
  | 'image/png';

// ORIGEN DE LA FOTOGRAFÍA

export type QualityEvidenceSource =
  | 'camera'
  | 'gallery';

// TIPO DE ALMACENAMIENTO

export type QualityEvidenceStorage =
  | 'native'
  | 'web'
  | 'remote';

// EVIDENCIA FOTOGRÁFICA

export interface QualityEvidence {
  id: string;

  uri: string;

  fileName: string;

  mimeType: string;

  size: number;

  createdAt: string;

  source?: QualityEvidenceSource;

  storage?: QualityEvidenceStorage;

  width?: number;

  height?: number;
}

// REGISTRO DE INSPECCIÓN

export interface QualityInspection {
  id: string;

  taskId: string;

  orderCode: string;

  operatorId: string;

  operatorName: string;

  result: QualityResult;

  observation: string;

  evidence: QualityEvidence[];

  createdAt: string;
}

// DATOS PARA REGISTRAR UNA INSPECCIÓN

export interface QualitySubmission {
  taskId: string;

  operatorId: string;

  operatorName: string;

  result: QualityResult;

  observation?: string;

  evidence?: QualityEvidence[];
}

// CONFIGURACIÓN DE EVIDENCIAS

export const QUALITY_EVIDENCE_CONFIG = {
  maxFiles: 5,

  maxFileSize: 5 * 1024 * 1024,

  allowedMimeTypes: [
    'image/jpeg',
    'image/png',
  ] as const,

  allowedExtensions: [
    'jpg',
    'jpeg',
    'png',
  ] as const,
} as const;

// ETIQUETAS DE RESULTADOS

export const QUALITY_LABELS: Record<
  QualityResult,
  string
> = {
  pending: 'Pendiente de autorización',
  approved: 'Aprobado',
  rejected: 'Rechazado',
};

// ETIQUETAS DE ORIGEN

export const EVIDENCE_SOURCE_LABELS: Record<
  QualityEvidenceSource,
  string
> = {
  camera: 'Cámara',
  gallery: 'Galería',
};

// ETIQUETAS DE ALMACENAMIENTO

export const EVIDENCE_STORAGE_LABELS: Record<
  QualityEvidenceStorage,
  string
> = {
  native: 'Dispositivo',
  web: 'Navegador',
  remote: 'Servidor',
};
