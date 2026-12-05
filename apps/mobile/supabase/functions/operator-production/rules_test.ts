import { type ProductionTask, validateProductionTransition } from "./rules.ts";

import { HttpError } from "../_shared/http.ts";

const operatorId = "operator-test-001";
const now = "2026-12-05T03:00:00.000Z";

function makeTask(
  overrides: Partial<ProductionTask> = {},
): ProductionTask {
  return {
    id: "task-test-001",
    assigned_to: operatorId,
    status: "assigned",
    started_at: null,
    completed_at: null,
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

Deno.test("PROD-01 Iniciar tarea asignada", () => {
  const result = validateProductionTransition(
    makeTask(),
    operatorId,
    "in_progress",
    now,
  );

  assert(result.changed);
  assert(result.update?.status === "in_progress");
  assert(result.update?.started_at === now);
});

Deno.test("PROD-02 Completar produccion", () => {
  const result = validateProductionTransition(
    makeTask({
      status: "in_progress",
      started_at: now,
    }),
    operatorId,
    "completed",
    now,
  );

  assert(result.changed);
  assert(result.update?.status === "completed");
  assert(result.update?.completed_at === now);
});

Deno.test("PROD-03 Rechazar tarea ajena", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ assigned_to: "other-operator" }),
      operatorId,
      "in_progress",
    ), 404);
});

Deno.test("PROD-04 Rechazar tarea sin asignacion", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ assigned_to: null }),
      operatorId,
      "in_progress",
    ), 404);
});

Deno.test("PROD-05 Rechazar operador vacio", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask(),
      "",
      "in_progress",
    ), 404);
});

Deno.test("PROD-06 No saltar estados", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask(),
      operatorId,
      "completed",
    ), 409);
});

Deno.test("PROD-07 No reiniciar tarea completada", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ status: "completed" }),
      operatorId,
      "in_progress",
    ), 409);
});

Deno.test("PROD-08 No iniciar tarea pendiente", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ status: "pending" }),
      operatorId,
      "in_progress",
    ), 409);
});

Deno.test("PROD-09 Rechazar estado invalido", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask(),
      operatorId,
      "invalid",
    ), 400);
});

Deno.test("PROD-10 Rechazar autoasignacion", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask(),
      operatorId,
      "assigned",
    ), 400);
});

Deno.test("PROD-11 Inicio repetido sin cambios", () => {
  const result = validateProductionTransition(
    makeTask({ status: "in_progress" }),
    operatorId,
    "in_progress",
    now,
  );

  assert(!result.changed);
  assert(result.update === null);
});

Deno.test("PROD-12 Finalizacion repetida sin cambios", () => {
  const result = validateProductionTransition(
    makeTask({ status: "completed" }),
    operatorId,
    "completed",
    now,
  );

  assert(!result.changed);
  assert(result.update === null);
});

Deno.test("PROD-13 Conservar fecha de inicio", () => {
  const original = "2026-12-04T10:00:00.000Z";

  const result = validateProductionTransition(
    makeTask({ started_at: original }),
    operatorId,
    "in_progress",
    now,
  );

  assert(result.update?.started_at === original);
});

Deno.test("PROD-14 Rechazar tarea bloqueada", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ status: "blocked" }),
      operatorId,
      "in_progress",
    ), 409);
});

Deno.test("PROD-15 Rechazar aprobacion de calidad", () => {
  expectError(() =>
    validateProductionTransition(
      makeTask({ status: "in_progress" }),
      operatorId,
      "approved",
    ), 400);
});

Deno.test("PROD-16 No modificar tarea original", () => {
  const task = makeTask();
  const original = JSON.stringify(task);

  validateProductionTransition(
    task,
    operatorId,
    "in_progress",
    now,
  );

  assert(JSON.stringify(task) === original);
});
