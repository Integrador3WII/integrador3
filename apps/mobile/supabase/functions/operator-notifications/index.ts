/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

Deno.serve(
  { hostname: "127.0.0.1", port: 8007 },
  async (request: Request) => {
    if (
      request.method !== "GET" &&
      request.method !== "PATCH"
    ) {
      return jsonResponse(
        { error: "Método no permitido." },
        405,
        { Allow: "GET, PATCH" },
      );
    }

    try {
      const { user, supabase } = await requireOperator(request);

      if (request.method === "GET") {
        const {
          data: notifications,
          error,
        } = await supabase
          .from("notifications")
          .select(`
            id,
            recipient_id,
            type,
            title,
            message,
            order_id,
            quote_id,
            read_at,
            created_at
          `)
          .eq("recipient_id", user.id)
          .order("created_at", {
            ascending: false,
          })
          .order("id", {
            ascending: false,
          })
          .limit(100);

        if (error) {
          throw new HttpError(
            500,
            "No se pudieron consultar las notificaciones.",
          );
        }

        const {
          count,
          error: countError,
        } = await supabase
          .from("notifications")
          .select("id", {
            count: "exact",
            head: true,
          })
          .eq("recipient_id", user.id)
          .is("read_at", null);

        if (countError) {
          throw new HttpError(
            500,
            "No se pudo consultar el contador.",
          );
        }

        return jsonResponse({
          notifications: notifications ?? [],
          total: notifications?.length ?? 0,
          unread: count ?? 0,
          limit: 100,
        });
      }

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

      if (
        Object.keys(input).some(
          (key) => !["action", "notificationId"].includes(key),
        )
      ) {
        throw new HttpError(
          400,
          "La solicitud contiene campos no permitidos.",
        );
      }

      if (
        input.action !== "mark_read" &&
        input.action !== "mark_all_read"
      ) {
        throw new HttpError(
          400,
          "Acción no permitida.",
        );
      }

      if (input.action === "mark_all_read") {
        if (input.notificationId !== undefined) {
          throw new HttpError(
            400,
            "Identificador no permitido para esta acción.",
          );
        }

        const { count, error } = await supabase
          .from("notifications")
          .select("id", {
            count: "exact",
            head: true,
          })
          .eq("recipient_id", user.id)
          .is("read_at", null);

        if (error) {
          throw new HttpError(
            500,
            "No se pudieron consultar las notificaciones.",
          );
        }

        return jsonResponse({
          mode: "validation_only",
          persisted: false,
          action: "mark_all_read",
          wouldChange: count ?? 0,
          message: "Validación completada. No se guardaron cambios.",
        });
      }

      const notificationId = input.notificationId;

      if (
        typeof notificationId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          notificationId,
        )
      ) {
        throw new HttpError(
          400,
          "Identificador de notificación no válido.",
        );
      }

      const { data: notification, error } = await supabase
        .from("notifications")
        .select("id, recipient_id, read_at")
        .eq("id", notificationId)
        .eq("recipient_id", user.id)
        .maybeSingle();

      if (error) {
        throw new HttpError(
          500,
          "No se pudo consultar la notificación.",
        );
      }

      if (!notification) {
        throw new HttpError(
          404,
          "Notificación no disponible.",
        );
      }

      return jsonResponse({
        mode: "validation_only",
        persisted: false,
        action: "mark_read",
        notificationId: notification.id,
        wouldChange: notification.read_at === null,
        proposedReadAt: notification.read_at ??
          new Date().toISOString(),
        message: "Validación completada. No se guardaron cambios.",
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
