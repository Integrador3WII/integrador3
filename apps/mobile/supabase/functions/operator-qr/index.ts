/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

Deno.serve(
  { hostname: "127.0.0.1", port: 8002 },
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

      const code = (
        url.searchParams.get("code") ?? ""
      ).trim().toUpperCase();

      if (!/^ORD-\d{6}$/.test(code)) {
        throw new HttpError(
          400,
          "Código QR no válido.",
        );
      }

      const { data: tasks, error } = await supabase
        .from("production_tasks")
        .select(`
            id,
            order_id,
            order_item_id,
            assigned_to,
            status,
            priority,
            notes,
            started_at,
            completed_at,
            created_at,
            updated_at,
            orders!inner (
              id,
              order_number,
              status
            ),
            order_items (
              id,
              product_name_snapshot,
              sku_snapshot,
              color_snapshot,
              size_snapshot,
              quantity
            )
          `)
        .eq("assigned_to", user.id)
        .eq("orders.order_number", code)
        .order("created_at", {
          ascending: false,
        });

      if (error) {
        throw new HttpError(
          500,
          "No se pudo consultar el pedido.",
        );
      }

      if (!tasks || tasks.length === 0) {
        throw new HttpError(
          404,
          "Pedido no disponible.",
        );
      }

      return jsonResponse({
        orderCode: code,
        tasks,
        total: tasks.length,
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
