import {
  type EvidenceTask,
  MAX_EVIDENCE_SIZE,
  validateEvidence,
} from "./rules.ts";

import { HttpError } from "../_shared/http.ts";

const operatorId = "operator-test-001";

function makeTask(
  overrides: Partial<EvidenceTask> = {},
): EvidenceTask {
  return {
    id: "task-test-001",
    assigned_to: operatorId,
    status: "completed",
    ...overrides,
  };
}

// Firmas sinteticas para pruebas unitarias.
// No representan fotografias completas.

function jpeg(): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0x01,
    0x02,
    0xff,
    0xd9,
  ]);
}

function png(): Uint8Array {
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    0x01,
  ]);
}

function assert(
  condition: unknown,
  message = "Validacion fallida",
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function expectError(
  action: () => unknown,
  expectedStatus: number,
): void {
  try {
    action();
  } catch (error) {
    assert(error instanceof HttpError);
    assert(error.status === expectedStatus);
    return;
  }

  throw new Error("Se esperaba un error HTTP");
}

Deno.test("EVIDENCE-01 Firma JPEG permitida", () => {
  const result = validateEvidence(
    makeTask(),
    operatorId,
    {
      mimeType: "image/jpeg",
      bytes: jpeg(),
    },
    0,
  );

  assert(result.extension === "jpg");
});

Deno.test("EVIDENCE-02 Firma PNG permitida", () => {
  const result = validateEvidence(
    makeTask(),
    operatorId,
    {
      mimeType: "image/png",
      bytes: png(),
    },
    0,
  );

  assert(result.extension === "png");
});

Deno.test("EVIDENCE-03 Rechazar tarea ajena", () => {
  expectError(() =>
    validateEvidence(
      makeTask({ assigned_to: "other-operator" }),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      0,
    ), 404);
});

Deno.test("EVIDENCE-04 Rechazar tarea sin asignacion", () => {
  expectError(() =>
    validateEvidence(
      makeTask({ assigned_to: null }),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      0,
    ), 404);
});

Deno.test("EVIDENCE-05 Rechazar operador vacio", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      "",
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      0,
    ), 404);
});

Deno.test("EVIDENCE-06 Rechazar produccion incompleta", () => {
  expectError(() =>
    validateEvidence(
      makeTask({ status: "in_progress" }),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      0,
    ), 409);
});

Deno.test("EVIDENCE-07 Rechazar formato PDF", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "application/pdf",
        bytes: jpeg(),
      },
      0,
    ), 415);
});

Deno.test("EVIDENCE-08 Rechazar formato ejecutable", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "application/octet-stream",
        bytes: jpeg(),
      },
      0,
    ), 415);
});

Deno.test("EVIDENCE-09 Rechazar archivo vacio", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: new Uint8Array(0),
      },
      0,
    ), 400);
});

Deno.test("EVIDENCE-10 Rechazar archivo superior a 5 MiB", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: new Uint8Array(MAX_EVIDENCE_SIZE + 1),
      },
      0,
    ), 413);
});

Deno.test("EVIDENCE-11 Rechazar firma JPEG incorrecta", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: new Uint8Array([1, 2, 3, 4]),
      },
      0,
    ), 415);
});

Deno.test("EVIDENCE-12 Rechazar MIME falsificado", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/png",
        bytes: jpeg(),
      },
      0,
    ), 415);
});

Deno.test("EVIDENCE-13 Permitir quinta evidencia", () => {
  const result = validateEvidence(
    makeTask(),
    operatorId,
    {
      mimeType: "image/jpeg",
      bytes: jpeg(),
    },
    4,
  );

  assert(result.size === jpeg().length);
});

Deno.test("EVIDENCE-14 Rechazar sexta evidencia", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      5,
    ), 409);
});

Deno.test("EVIDENCE-15 Rechazar cantidad negativa", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      -1,
    ), 400);
});

Deno.test("EVIDENCE-16 Rechazar cantidad decimal", () => {
  expectError(() =>
    validateEvidence(
      makeTask(),
      operatorId,
      {
        mimeType: "image/jpeg",
        bytes: jpeg(),
      },
      1.5,
    ), 400);
});

Deno.test("EVIDENCE-17 Verificar tamano real", () => {
  const bytes = png();

  const result = validateEvidence(
    makeTask(),
    operatorId,
    {
      mimeType: "image/png",
      bytes,
    },
    0,
  );

  assert(result.size === bytes.byteLength);
});

Deno.test("EVIDENCE-18 Permitir limite exacto de tamano", () => {
  const bytes = new Uint8Array(MAX_EVIDENCE_SIZE);

  bytes.set([0xff, 0xd8, 0xff], 0);

  bytes.set(
    [0xff, 0xd9],
    bytes.length - 2,
  );

  const result = validateEvidence(
    makeTask(),
    operatorId,
    {
      mimeType: "image/jpeg",
      bytes,
    },
    0,
  );

  assert(result.size === MAX_EVIDENCE_SIZE);
});
