/// <reference lib="deno.ns" />

import { handleError, HttpError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

import {
  type EvidenceTask,
  MAX_EVIDENCE_SIZE,
  validateEvidence,
} from "./rules.ts";

async function readLimitedBody(
  request: Request,
): Promise<Uint8Array> {
  const declaredSize = request.headers.get("content-length");

  if (
    declaredSize !== null &&
    Number(declaredSize) > MAX_EVIDENCE_SIZE
  ) {
    throw new HttpError(
      413,
      "La evidencia supera el tamaño permitido.",
    );
  }

  if (!request.body) {
    throw new HttpError(
      400,
      "La evidencia está vacía.",
    );
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];

  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      total += value.byteLength;

      if (total > MAX_EVIDENCE_SIZE) {
        await reader.cancel();

        throw new HttpError(
          413,
          "La evidencia supera el tamaño permitido.",
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
}

Deno.serve(
  { hostname: "127.0.0.1", port: 8005 },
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

      const mimeType = request.headers.get("content-type");

      if (
        mimeType !== "image/jpeg" &&
        mimeType !== "image/png"
      ) {
        throw new HttpError(
          415,
          "Formato de imagen no permitido.",
        );
      }

      const { data: task, error } = await supabase
        .from("production_tasks")
        .select("id, assigned_to, status")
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

      if (task.status !== "completed") {
        throw new HttpError(
          409,
          "La producción debe estar terminada.",
        );
      }

      const bytes = await readLimitedBody(request);

      // Conteo provisional para validacion individual.
      // No representa evidencias almacenadas.
      const decision = validateEvidence(
        task as EvidenceTask,
        user.id,
        { mimeType, bytes },
        0,
      );

      return jsonResponse({
        mode: "validation_only",
        persisted: false,
        taskId: task.id,
        evidence: decision,
        countVerified: false,
        message:
          "Validación preliminar completada. No se almacenó la evidencia.",
      });
    } catch (error) {
      return handleError(error);
    }
  },
);
