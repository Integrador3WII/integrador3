/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

import { type QualityTask, validateQualitySubmission } from "./rules.ts";

Deno.serve(
  { hostname: "127.0.0.1", port: 8004 },
  async (request: Request) => {
    if (request.method !== "POST") {
      return jsonResponse(
        { error: "Método no permitido." },
        405,
        { Allow: "POST" },
      );
    }

    try {
      const { user, supabase } = await requireOperator(request);

      let body: unknown;

      try {
        body = await request.json();
      } catch {
        throw new HttpError(
          400,
          "Solicitud JSON no válida.",
        );
      }

      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
      ) {
        throw new HttpError(
          400,
          "Solicitud no válida.",
        );
      }

      const input = body as Record<string, unknown>;

      const allowedFields = [
        "taskId",
        "result",
        "observation",
      ];

      if (
        Object.keys(input).some(
          (key) => !allowedFields.includes(key),
        )
      ) {
        throw new HttpError(
          400,
          "La solicitud contiene campos no permitidos.",
        );
      }

      const taskId = input.taskId;

      if (
        typeof taskId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          taskId,
        )
      ) {
        throw new HttpError(
          400,
          "Identificador de tarea no válido.",
        );
      }

      if (input.result !== "pending") {
        throw new HttpError(
          403,
          "Solo el administrador puede aprobar o rechazar inspecciones.",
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

      if (
        typeof input.observation === "string" &&
        input.observation.trim().length > 500
      ) {
        throw new HttpError(
          400,
          "La observación no puede superar 500 caracteres.",
        );
      }

      const { data: task, error: taskError } = await supabase
        .from("production_tasks")
        .select(`
            id,
            order_id,
            assigned_to,
            status
          `)
        .eq("id", taskId)
        .eq("assigned_to", user.id)
        .maybeSingle();

      if (taskError) {
        throw new HttpError(
          500,
          "No se pudo consultar la tarea.",
        );
      }

      if (!task) {
        throw new HttpError(
          404,
          "Tarea no disponible.",
        );
      }

      if (task.status !== "completed") {
        throw new HttpError(
          409,
          "La producción de la tarea debe estar terminada.",
        );
      }

      const {
        data: pendingChecks,
        error: qualityError,
      } = await supabase
        .from("quality_checks")
        .select("id")
        .eq("order_id", task.order_id)
        .eq("result", "pending")
        .limit(1);

      if (qualityError) {
        throw new HttpError(
          500,
          "No se pudo consultar el control de calidad.",
        );
      }

      const decision = validateQualitySubmission(
        task as QualityTask,
        user.id,
        {
          result: input.result,
          observation: input.observation,
        },
        (pendingChecks?.length ?? 0) > 0,
      );

      return jsonResponse({
        mode: "validation_only",
        persisted: false,
        taskId: task.id,
        proposedInspection: decision,
        message: "Validación completada. No se guardó la inspección.",
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
