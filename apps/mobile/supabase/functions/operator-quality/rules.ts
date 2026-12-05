import { HttpError } from "../_shared/http.ts";

export interface QualityTask {
  id: string;
  order_id: string;
  assigned_to: string | null;
  status: string;
}

export interface QualityInput {
  result: unknown;
  observation?: unknown;
}

export interface QualityDecision {
  order_id: string;
  performed_by: string;
  result: "pending";
  notes: string | null;
  checked_at: string;
}

export function validateQualitySubmission(
  task: QualityTask,
  operatorId: string,
  input: QualityInput,
  hasPendingInspection: boolean,
  now: string = new Date().toISOString(),
): QualityDecision {
  if (
    !operatorId.trim() ||
    task.assigned_to !== operatorId
  ) {
    throw new HttpError(
      404,
      "Tarea no disponible.",
    );
  }

  if (input.result !== "pending") {
    throw new HttpError(
      403,
      "Solo el administrador puede aprobar o rechazar inspecciones.",
    );
  }

  if (task.status !== "completed") {
    throw new HttpError(
      409,
      "La producción de la tarea debe estar terminada.",
    );
  }

  if (hasPendingInspection) {
    throw new HttpError(
      409,
      "Existe una inspección pendiente de autorización.",
    );
  }

  if (
    input.observation !== undefined &&
    typeof input.observation !== "string"
  ) {
    throw new HttpError(
      400,
      "Observación no válida.",
    );
  }

  const observation = typeof input.observation === "string"
    ? input.observation.trim()
    : "";

  if (observation.length > 500) {
    throw new HttpError(
      400,
      "La observación no puede superar 500 caracteres.",
    );
  }

  return {
    order_id: task.order_id,
    performed_by: operatorId,
    result: "pending",
    notes: observation || null,
    checked_at: now,
  };
}
