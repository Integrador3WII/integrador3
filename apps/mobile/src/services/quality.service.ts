import {
  validateMobileQualityResult,
} from './quality-authorization.service';


import type {
  Task,
  TaskStatus,
} from '../types/task';

import type {
  TaskHistory,
} from '../types/taskHistory';

import type {
  QualityInspection,
  QualitySubmission,
  QualityResult,
  QualityEvidence,
} from '../types/quality';

import {
  getAssignedTask,
} from './task.service';

import {
  validateEvidenceList,
} from './evidence.service';

// ==========================================
// CONFIGURACIÓN
// ==========================================

export const MAX_QUALITY_OBSERVATION = 500;

// ==========================================
// VERIFICAR AUTORIZACIÓN DE INSPECCIÓN
// ==========================================

export function canInspectTask(
  task: Task,
  operatorId: string
): boolean {
  return (
    task.operatorId === operatorId &&
    task.status === 'review'
  );
}

// ==========================================
// OBTENER EL ESTADO RESULTANTE
// ==========================================

export function getQualityNextStatus(
  result: QualityResult
): TaskStatus {

  if (result === 'pending') {
    return 'review';
  }

  if (result === 'approved') {
    return 'completed';
  }

  if (result === 'rejected') {
    return 'production';
  }

  throw new Error(
    'Resultado de inspección inválido.'
  );
}

// ==========================================
// VALIDAR LA INSPECCIÓN
// ==========================================

export function validateQualitySubmission(
  submission: QualitySubmission
): string {

  // 1. VALIDAR RESULTADO

  validateMobileQualityResult(submission.result);

  // 2. VALIDAR INFORMACIÓN DEL OPERADOR

  if (
    !submission.taskId?.trim() ||
    !submission.operatorId?.trim() ||
    !submission.operatorName?.trim()
  ) {
    throw new Error(
      'La información de la inspección está incompleta.'
    );
  }

  // 3. NORMALIZAR OBSERVACIÓN

  const observation =
    submission.observation?.trim() || '';

  // 4. VALIDAR LONGITUD

  if (
    observation.length >
    MAX_QUALITY_OBSERVATION
  ) {
    throw new Error(
      'La observación no puede superar los 500 caracteres.'
    );
  }

  // 5. VALIDAR MOTIVO DEL RECHAZO

  // La decisión administrativa corresponde al administrador.

  // 6. VALIDAR EVIDENCIAS

  const evidence =
    submission.evidence ?? [];

  validateEvidenceList(evidence);

  return observation;
}

// ==========================================
// PREPARAR EVIDENCIAS
// ==========================================

function prepareEvidence(
  evidence: QualityEvidence[]
): QualityEvidence[] {

  validateEvidenceList(evidence);

  return evidence.map((item) => ({
    id: item.id,

    uri: item.uri,

    fileName: item.fileName,

    mimeType: item.mimeType,

    size: item.size,

    createdAt: item.createdAt,

    source: item.source,

    storage: item.storage,

    width: item.width,

    height: item.height,
  }));
}

// ==========================================
// REGISTRAR INSPECCIÓN
// ==========================================

export function inspectTask(
  tasks: Task[],
  submission: QualitySubmission
): {
  tasks: Task[];
  inspection: QualityInspection;
  history: TaskHistory;
} {

  // 1. VALIDAR ASIGNACIÓN DEL PEDIDO

  const task = getAssignedTask(
    tasks,
    submission.taskId,
    submission.operatorId
  );

  if (!task) {
    throw new Error(
      'Pedido no disponible o no autorizado.'
    );
  }

  // 2. VALIDAR ESTADO ACTUAL

  if (
    !canInspectTask(
      task,
      submission.operatorId
    )
  ) {
    throw new Error(
      'Solo puedes inspeccionar pedidos que estén en revisión.'
    );
  }

  // 3. VALIDAR RESULTADO Y OBSERVACIÓN

  const observation =
    validateQualitySubmission(
      submission
    );

  // 4. PREPARAR EVIDENCIAS

  const evidence =
    prepareEvidence(
      submission.evidence ?? []
    );

  // 5. DETERMINAR NUEVO ESTADO

  const nextStatus =
    getQualityNextStatus(
      submission.result
    );

  // 6. GENERAR FECHA E IDENTIFICADORES

  const createdAt =
    new Date().toISOString();

  const uniqueId =
    `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`;

  const inspectionId =
    `quality-${task.id}-${uniqueId}`;

  // 7. CREAR REGISTRO DE INSPECCIÓN

  const inspection: QualityInspection = {
    id: inspectionId,

    taskId: task.id,

    orderCode: task.code,

    operatorId: submission.operatorId,

    operatorName: submission.operatorName,

    result: submission.result,

    observation,

    evidence,

    createdAt,
  };

  // 8. CREAR HISTORIAL DE ACTIVIDAD

  const history: TaskHistory = {
    id: `history-${task.id}-${uniqueId}`,

    taskId: task.id,

    operatorId: submission.operatorId,

    operatorName: submission.operatorName,

    previousStatus: task.status,

    newStatus: nextStatus,

    observation,

    createdAt,

    source: 'quality',

    inspectionId,

    qualityResult: submission.result,
  };

  // 9. ACTUALIZAR PEDIDO

  const updatedTasks = tasks.map(
    (item) =>
      item.id === task.id
        ? {
            ...item,
            status: nextStatus,
          }
        : item
  );

  // 10. DEVOLVER RESULTADOS

  return {
    tasks: updatedTasks,

    inspection,

    history,
  };
}

// ==========================================
// OBTENER INSPECCIONES AUTORIZADAS
// ==========================================

export function getTaskInspections(
  inspections: QualityInspection[],
  taskId: string,
  operatorId: string
): QualityInspection[] {

  return inspections
    .filter(
      (inspection) =>
        inspection.taskId === taskId &&
        inspection.operatorId === operatorId
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );
}

// ==========================================
// OBTENER UNA INSPECCIÓN ESPECÍFICA
// ==========================================

export function getInspectionById(
  inspections: QualityInspection[],
  inspectionId: string,
  operatorId: string
): QualityInspection | undefined {

  return inspections.find(
    (inspection) =>
      inspection.id === inspectionId &&
      inspection.operatorId === operatorId
  );
}

// ==========================================
// OBTENER EVIDENCIAS DE UNA INSPECCIÓN
// ==========================================

export function getInspectionEvidence(
  inspections: QualityInspection[],
  inspectionId: string,
  operatorId: string
): QualityEvidence[] {

  const inspection =
    getInspectionById(
      inspections,
      inspectionId,
      operatorId
    );

  if (!inspection) {
    throw new Error(
      'Inspección no disponible o no autorizada.'
    );
  }

  return (inspection.evidence ?? [])
    .map((item) => ({
      ...item,
    }));
}

// ==========================================
// OBTENER TOTAL DE EVIDENCIAS
// ==========================================

export function getEvidenceTotal(
  inspections: QualityInspection[],
  operatorId: string
): number {

  return inspections
    .filter(
      (inspection) =>
        inspection.operatorId === operatorId
    )
    .reduce(
      (total, inspection) =>
        total +
        (inspection.evidence?.length ?? 0),
      0
    );
}

// ==========================================
// RESUMEN DE INSPECCIONES
// ==========================================

export function getQualitySummary(
  inspections: QualityInspection[],
  operatorId: string
) {

  const assignedInspections =
    inspections.filter(
      (inspection) =>
        inspection.operatorId === operatorId
    );

  const approved =
    assignedInspections.filter(
      (inspection) =>
        inspection.result === 'approved'
    ).length;

  const rejected =
    assignedInspections.filter(
      (inspection) =>
        inspection.result === 'rejected'
    ).length;

  const pending = assignedInspections.filter(
    inspection => inspection.result === 'pending'
  ).length;

  const total =
    assignedInspections.length;

  const totalEvidence =
    getEvidenceTotal(
      inspections,
      operatorId
    );

  const inspectionsWithEvidence =
    assignedInspections.filter(
      (inspection) =>
        (inspection.evidence?.length ?? 0) > 0
    ).length;

  return {
    total,

    approved,

    rejected,

    pending,

    totalEvidence,

    inspectionsWithEvidence,

    approvalRate:
      approved + rejected === 0
        ? 0
        : Math.round(
            (approved / (approved + rejected)) * 100
          ),
  };
}
