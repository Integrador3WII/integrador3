/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

import { type ProductionTask, validateProductionTransition } from "./rules.ts";

Deno.serve(
  { hostname: "127.0.0.1", port: 8003 },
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

      const allowedFields = ["taskId", "status"];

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
      const targetStatus = input.status;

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

      if (
        targetStatus !== "in_progress" &&
        targetStatus !== "completed"
      ) {
        throw new HttpError(
          400,
          "Estado de producción no permitido.",
        );
      }

      const { data: task, error } = await supabase
        .from("production_tasks")
        .select(`
            id,
            assigned_to,
            status,
            started_at,
            completed_at
          `)
        .eq("id", taskId)
        .eq("assigned_to", user.id)
        .maybeSingle();

      if (error) {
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

      const decision = validateProductionTransition(
        task as ProductionTask,
        user.id,
        targetStatus,
      );

      return jsonResponse({
        mode: "validation_only",
        persisted: false,
        taskId: task.id,
        currentStatus: task.status,
        requestedStatus: targetStatus,
        wouldChange: decision.changed,
        proposedUpdate: decision.update,
        message: "Validación completada. No se guardaron cambios.",
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
