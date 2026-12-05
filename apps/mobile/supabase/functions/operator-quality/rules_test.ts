import { type QualityTask, validateQualitySubmission } from "./rules.ts";

import { HttpError } from "../_shared/http.ts";

const operatorId = "operator-test-001";
const now = "2026-12-05T03:00:00.000Z";

function makeTask(
  overrides: Partial<QualityTask> = {},
): QualityTask {
  return {
    id: "task-test-001",
    order_id: "order-test-001",
    assigned_to: operatorId,
    status: "completed",
    ...overrides,
  };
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

Deno.test("QUALITY-01 Registrar inspeccion pendiente", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    {
      result: "pending",
      observation: "Costuras verificadas",
    },
    false,
    now,
  );

  assert(result.result === "pending");
  assert(result.notes === "Costuras verificadas");
});

Deno.test("QUALITY-02 Rechazar aprobacion movil", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      { result: "approved" },
      false,
    ), 403);
});

Deno.test("QUALITY-03 Rechazar decision de rechazo", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      { result: "rejected" },
      false,
    ), 403);
});

Deno.test("QUALITY-04 Rechazar decision rework", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      { result: "rework" },
      false,
    ), 403);
});

Deno.test("QUALITY-05 Rechazar tarea ajena", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask({ assigned_to: "other-operator" }),
      operatorId,
      { result: "pending" },
      false,
    ), 404);
});

Deno.test("QUALITY-06 Rechazar tarea sin asignacion", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask({ assigned_to: null }),
      operatorId,
      { result: "pending" },
      false,
    ), 404);
});

Deno.test("QUALITY-07 Rechazar produccion incompleta", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask({ status: "in_progress" }),
      operatorId,
      { result: "pending" },
      false,
    ), 409);
});

Deno.test("QUALITY-08 Rechazar inspeccion duplicada", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      { result: "pending" },
      true,
    ), 409);
});

Deno.test("QUALITY-09 Observacion opcional", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    { result: "pending" },
    false,
  );

  assert(result.notes === null);
});

Deno.test("QUALITY-10 Limite de observacion", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      {
        result: "pending",
        observation: "a".repeat(501),
      },
      false,
    ), 400);
});

Deno.test("QUALITY-11 Observacion no valida", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      {
        result: "pending",
        observation: 123,
      },
      false,
    ), 400);
});

Deno.test("QUALITY-12 Registrar responsable", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    { result: "pending" },
    false,
  );

  assert(result.performed_by === operatorId);
});

Deno.test("QUALITY-13 Registrar fecha", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    { result: "pending" },
    false,
    now,
  );

  assert(result.checked_at === now);
});

Deno.test("QUALITY-14 Registrar pedido correcto", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    { result: "pending" },
    false,
  );

  assert(result.order_id === "order-test-001");
});

Deno.test("QUALITY-15 Rechazar resultado invalido", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      operatorId,
      { result: "invalid" },
      false,
    ), 403);
});

Deno.test("QUALITY-16 Normalizar observacion", () => {
  const result = validateQualitySubmission(
    makeTask(),
    operatorId,
    {
      result: "pending",
      observation: "  Costuras correctas  ",
    },
    false,
  );

  assert(result.notes === "Costuras correctas");
});

Deno.test("QUALITY-17 Rechazar operador vacio", () => {
  expectError(() =>
    validateQualitySubmission(
      makeTask(),
      "",
      { result: "pending" },
      false,
    ), 404);
});

Deno.test("QUALITY-18 No modificar tarea original", () => {
  const task = makeTask();
  const original = JSON.stringify(task);

  validateQualitySubmission(
    task,
    operatorId,
    { result: "pending" },
    false,
  );

  assert(JSON.stringify(task) === original);
});
