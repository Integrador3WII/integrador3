import { describe, test, expect } from '@jest/globals';

import {
  getTaskStatistics,
} from '../../../src/services/task-statistics.service';

import type {
  Task,
  RemoteProductionStatus,
} from '../../../src/types/task';

function createTask(
  id: string,
  remoteStatus: RemoteProductionStatus,
  orderStatus = 'in_production'
): Task {
  return {
    id,
    code: 'ORD-000001',
    title: 'Pedido de prueba',
    customer: 'No disponible',
    quantity: 10,
    status: 'pending',
    priority: 'normal',
    garment: 'shirt',
    deadline: 'No disponible',
    operatorId: 'operator-test',
    source: 'remote',
    remoteStatus,
    orderStatus,
  };
}

describe('Estadísticas de producción', () => {

  test('Lista vacía', () => {
    const result = getTaskStatistics([]);

    expect(result.total).toBe(0);
    expect(result.progress).toBe(0);
  });

  test('Cuenta tareas pendientes', () => {
    const result = getTaskStatistics([
      createTask('1', 'pending'),
      createTask('2', 'assigned'),
    ]);

    expect(result.pending).toBe(2);
  });

  test('Distingue tareas bloqueadas', () => {
    const result = getTaskStatistics([
      createTask('1', 'blocked'),
    ]);

    expect(result.blocked).toBe(1);
    expect(result.pending).toBe(0);
  });

  test('Cuenta tareas en producción', () => {
    const result = getTaskStatistics([
      createTask('1', 'in_progress'),
    ]);

    expect(result.production).toBe(1);
  });

  test('No confunde producción terminada con entrega', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed', 'quality_check'),
    ]);

    expect(result.productionCompleted).toBe(1);
    expect(result.completed).toBe(0);
  });

  test('Reconoce un pedido entregado', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed', 'delivered'),
    ]);

    expect(result.completed).toBe(1);
  });

  test('Calcula correctamente el avance', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed'),
      createTask('2', 'in_progress'),
      createTask('3', 'assigned'),
      createTask('4', 'blocked'),
    ]);

    expect(result.total).toBe(4);
    expect(result.progress).toBe(25);
  });

  test('Calcula el avance completo', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed'),
      createTask('2', 'completed'),
    ]);

    expect(result.progress).toBe(100);
  });

});

describe('Consistencia de estadísticas remotas', () => {

  test('Reconoce un pedido en control de calidad', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed', 'quality_check'),
    ]);

    expect(result.review).toBe(1);
    expect(result.completed).toBe(0);
    expect(result.productionCompleted).toBe(1);
  });

  test('Producción terminada no implica revisión automática', () => {
    const result = getTaskStatistics([
      createTask('1', 'completed', 'in_production'),
    ]);

    expect(result.review).toBe(0);
    expect(result.completed).toBe(0);
    expect(result.productionCompleted).toBe(1);
  });

  test('Una tarea bloqueada no aumenta el contador pendiente', () => {
    const result = getTaskStatistics([
      createTask('1', 'blocked'),
      createTask('2', 'assigned'),
    ]);

    expect(result.total).toBe(2);
    expect(result.pending).toBe(1);
    expect(result.blocked).toBe(1);
  });

});
