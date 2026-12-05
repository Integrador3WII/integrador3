import {
  describe,
  test,
  expect,
} from '@jest/globals';

import {
  canSubmitQualityInspection,
  validateMobileQualityResult,
} from '../../../src/services/quality-authorization.service';

import type {
  Task,
} from '../../../src/types/task';

import type {
  QualityInspection,
  QualityResult,
} from '../../../src/types/quality';

const task: Task = {
  id: 'task-001',
  code: 'TF-2025-048',
  title: 'Polos corporativos',
  customer: 'Cliente de prueba',
  quantity: 50,
  status: 'review',
  priority: 'high',
  garment: 'polo',
  deadline: 'Hoy',
  operatorId: 'operator-001',
};

const inspection: QualityInspection = {
  id: 'inspection-001',
  taskId: task.id,
  orderCode: task.code,
  operatorId: task.operatorId,
  operatorName: 'Operador',
  result: 'pending',
  observation: 'Control realizado',
  evidence: [],
  createdAt: '2026-12-04T12:00:00Z',
};

describe('Autorización móvil de calidad', () => {

  test('QA-01 permite enviar una inspección pendiente', () => {
    expect(() =>
      validateMobileQualityResult('pending')
    ).not.toThrow();
  });

  test('QA-02 impide aprobar desde el móvil', () => {
    expect(() =>
      validateMobileQualityResult('approved')
    ).toThrow(/administrador/i);
  });

  test('QA-03 impide rechazar desde el móvil', () => {
    expect(() =>
      validateMobileQualityResult('rejected')
    ).toThrow(/administrador/i);
  });

  test('QA-04 rechaza resultados desconocidos', () => {
    expect(() =>
      validateMobileQualityResult(
        'invalid' as QualityResult
      )
    ).toThrow();
  });

  test('QA-05 permite inspeccionar una tarea propia', () => {
    expect(
      canSubmitQualityInspection(
        task,
        task.operatorId,
        []
      )
    ).toBe(true);
  });

  test('QA-06 bloquea tareas de otro operador', () => {
    expect(
      canSubmitQualityInspection(
        task,
        'operator-002',
        []
      )
    ).toBe(false);
  });

  test('QA-07 bloquea operadores sin identidad', () => {
    expect(
      canSubmitQualityInspection(
        task,
        '',
        []
      )
    ).toBe(false);
  });

  test('QA-08 bloquea tareas en producción', () => {
    expect(
      canSubmitQualityInspection(
        { ...task, status: 'production' },
        task.operatorId,
        []
      )
    ).toBe(false);
  });

  test('QA-09 bloquea tareas finalizadas', () => {
    expect(
      canSubmitQualityInspection(
        { ...task, status: 'completed' },
        task.operatorId,
        []
      )
    ).toBe(false);
  });

  test('QA-10 bloquea inspecciones pendientes duplicadas', () => {
    expect(
      canSubmitQualityInspection(
        task,
        task.operatorId,
        [inspection]
      )
    ).toBe(false);
  });

  test('QA-11 permite una nueva inspección tras un rechazo', () => {
    expect(
      canSubmitQualityInspection(
        task,
        task.operatorId,
        [{ ...inspection, result: 'rejected' }]
      )
    ).toBe(true);
  });

  test('QA-12 ignora inspecciones de otras tareas', () => {
    expect(
      canSubmitQualityInspection(
        task,
        task.operatorId,
        [{ ...inspection, taskId: 'task-002' }]
      )
    ).toBe(true);
  });

});
