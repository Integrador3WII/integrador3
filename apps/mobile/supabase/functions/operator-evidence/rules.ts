import { HttpError } from "../_shared/http.ts";

export const MAX_EVIDENCE_SIZE = 5 * 1024 * 1024;
export const MAX_EVIDENCE_COUNT = 5;

export type EvidenceMimeType =
  | "image/jpeg"
  | "image/png";

export interface EvidenceTask {
  id: string;
  assigned_to: string | null;
  status: string;
}

export interface EvidenceInput {
  mimeType: unknown;
  bytes: Uint8Array;
}

export interface EvidenceDecision {
  mimeType: EvidenceMimeType;
  extension: "jpg" | "png";
  size: number;
}

function isJpeg(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  );
}

function isPng(bytes: Uint8Array): boolean {
  const signature = [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
  ];

  return (
    bytes.length > signature.length &&
    signature.every(
      (value, index) => bytes[index] === value,
    )
  );
}

export function validateEvidence(
  task: EvidenceTask,
  operatorId: string,
  input: EvidenceInput,
  existingCount: number,
): EvidenceDecision {
  if (
    !operatorId.trim() ||
    task.assigned_to !== operatorId
  ) {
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

  if (
    !Number.isInteger(existingCount) ||
    existingCount < 0
  ) {
    throw new HttpError(
      400,
      "Cantidad de evidencias no válida.",
    );
  }

  if (existingCount >= MAX_EVIDENCE_COUNT) {
    throw new HttpError(
      409,
      "Se alcanzó el máximo de evidencias.",
    );
  }

  if (
    input.mimeType !== "image/jpeg" &&
    input.mimeType !== "image/png"
  ) {
    throw new HttpError(
      415,
      "Formato de imagen no permitido.",
    );
  }

  if (input.bytes.length === 0) {
    throw new HttpError(
      400,
      "La evidencia está vacía.",
    );
  }

  if (input.bytes.length > MAX_EVIDENCE_SIZE) {
    throw new HttpError(
      413,
      "La evidencia supera el tamaño permitido.",
    );
  }

  const validSignature = input.mimeType === "image/jpeg"
    ? isJpeg(input.bytes)
    : isPng(input.bytes);

  if (!validSignature) {
    throw new HttpError(
      415,
      "El contenido no coincide con el formato declarado.",
    );
  }

  return {
    mimeType: input.mimeType,
    extension: input.mimeType === "image/jpeg" ? "jpg" : "png",
    size: input.bytes.length,
  };
}
