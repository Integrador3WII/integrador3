import { HttpError } from "../_shared/http.ts";

export type ProductionStatus =
  | "pending"
  | "assigned"
  | "in_progress"
  | "blocked"
  | "completed";

export type OperatorTargetStatus =
  | "in_progress"
  | "completed";

export interface ProductionTask {
  id: string;
  assigned_to: string | null;
  status: ProductionStatus;
  started_at: string | null;
  completed_at: string | null;
}

export interface ProductionUpdate {
  status: OperatorTargetStatus;
  started_at?: string;
  completed_at?: string;
}

export interface ProductionDecision {
  changed: boolean;
  update: ProductionUpdate | null;
}

export function validateProductionTransition(
  task: ProductionTask,
  operatorId: string,
  targetStatus: unknown,
  now: string = new Date().toISOString(),
): ProductionDecision {
  if (
    !operatorId.trim() ||
    task.assigned_to !== operatorId
  ) {
    throw new HttpError(
      404,
      "Tarea no disponible.",
    );
  }

  if (
    targetStatus !== "in_progress" &&
    targetStatus !== "completed"
  ) {
    throw new HttpError(
      400,
      "Estado de producción no permitido.",
    );
  }

  if (task.status === targetStatus) {
    return {
      changed: false,
      update: null,
    };
  }

  if (
    task.status === "assigned" &&
    targetStatus === "in_progress"
  ) {
    return {
      changed: true,
      update: {
        status: "in_progress",
        started_at: task.started_at ?? now,
      },
    };
  }

  if (
    task.status === "in_progress" &&
    targetStatus === "completed"
  ) {
    return {
      changed: true,
      update: {
        status: "completed",
        completed_at: now,
      },
    };
  }

  throw new HttpError(
    409,
    "Transición de producción no permitida.",
  );
}
