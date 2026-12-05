/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

Deno.serve(
  { hostname: "127.0.0.1", port: 8006 },
  async (request: Request) => {
    if (request.method !== "GET") {
      return jsonResponse(
        { error: "Método no permitido." },
        405,
        { Allow: "GET" },
      );
    }

    try {
      const { user, supabase } = await requireOperator(request);

      const url = new URL(request.url);
      const taskId = url.searchParams.get("taskId");

      if (
        !taskId ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          taskId,
        )
      ) {
        throw new HttpError(
          400,
          "Identificador de tarea no válido.",
        );
      }

      const { data: task, error: taskError } = await supabase
        .from("production_tasks")
        .select("id, order_id, assigned_to")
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

      const { data: history, error: historyError } = await supabase
        .from("order_status_history")
        .select(`
            id,
            order_id,
            from_status,
            to_status,
            created_at
          `)
        .eq("order_id", task.order_id)
        .order("created_at", {
          ascending: false,
        })
        .order("id", {
          ascending: false,
        })
        .limit(100);

      if (historyError) {
        throw new HttpError(
          500,
          "No se pudo consultar el historial.",
        );
      }

      return jsonResponse({
        taskId: task.id,
        orderId: task.order_id,
        history: history ?? [],
        total: history?.length ?? 0,
        limit: 100,
        scope: "order",
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
