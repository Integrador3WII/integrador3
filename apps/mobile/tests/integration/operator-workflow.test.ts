
import {
  describe,
  expect,
  test,
  beforeEach,
  afterEach,
  jest,
} from '@jest/globals';

import {
  loginOperator,
  DEMO_CREDENTIALS,
} from '../../src/services/auth.service';

import {
  getAssignedTasks,
  getAssignedTask,
  transitionTask,
  getProgress,
} from '../../src/services/task.service';

import {
  findTaskByQR,
} from '../../src/services/qr.service';

import {
  inspectTask,
  getTaskInspections,
  getQualitySummary,
  getInspectionEvidence,
} from '../../src/services/quality.service';

import {
  validateEvidenceList,
} from '../../src/services/evidence.service';

import {
  generateNotifications,
  mergeNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadCount,
} from '../../src/services/notification.service';

import {
  MOCK_TASKS,
} from '../../src/mocks/tasks';

import type {
  Task,
} from '../../src/types/task';

import type {
  TaskHistory,
} from '../../src/types/taskHistory';

import type {
  QualityEvidence,
  QualityInspection,
} from '../../src/types/quality';

// ==========================================
// CONFIGURACIÓN
// ==========================================

const OPERATOR_ID = 'operator-demo-001';

const OTHER_OPERATOR = 'operator-demo-002';

const OPERATOR_NAME = 'Natalia';

const ASSIGNMENT_DATE =
  '2026-12-01T10:00:00.000Z';

let tasks: Task[];

let history: TaskHistory[];

let inspections: QualityInspection[];

beforeEach(() => {
  tasks = MOCK_TASKS.map(task => ({
    ...task,
  }));

  tasks.push({
    ...tasks[0],
    id: 'foreign-task',
    code: 'TF-2025-999',
    operatorId: OTHER_OPERATOR,
    status: 'pending',
  });

  history = [];

  inspections = [];
});

afterEach(() => {
  jest.useRealTimers();
});

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

async function authenticate() {
  jest.useFakeTimers();

  try {
    const pending = loginOperator(
      DEMO_CREDENTIALS
    );

    await jest.advanceTimersByTimeAsync(600);

    const result = await pending;

    if (!result.success || !result.operator) {
      throw new Error(
        'No se pudo autenticar al operador.'
      );
    }

    return result.operator;

  } finally {
    jest.useRealTimers();
  }
}

function startProduction(taskId: string) {
  const result = transitionTask(tasks, {
    taskId,
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    newStatus: 'production',
    observation: 'Producción iniciada.',
  });

  tasks = result.tasks;

  history.push(result.history);

  return result;
}

function sendToReview(taskId: string) {
  const result = transitionTask(tasks, {
    taskId,
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    newStatus: 'review',
    observation: 'Listo para revisión.',
  });

  tasks = result.tasks;

  history.push(result.history);

  return result;
}

function submitQuality(
  taskId: string,
  evidence: QualityEvidence[] = []
) {
  const result = inspectTask(tasks, {
    taskId,
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    result: 'pending',
    observation: 'Producto conforme.',
    evidence,
  });

  tasks = result.tasks;

  history.push(result.history);

  inspections.push(result.inspection);

  return result;
}

function rejectQuality(taskId: string) {
  const result = inspectTask(tasks, {
    taskId,
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    result: 'rejected',
    observation: 'Costura defectuosa.',
    evidence: [],
  });

  tasks = result.tasks;

  history.push(result.history);

  inspections.push(result.inspection);

  return result;
}

function evidenceFixture(
  id: string
): QualityEvidence {
  return {
    id,
    uri: `file:///quality-evidence/${id}.jpg`,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    size: 102400,
    createdAt: ASSIGNMENT_DATE,
    source: 'camera',
    storage: 'native',
    width: 800,
    height: 600,
  };
}

function buildNotifications() {
  return generateNotifications(
    tasks,
    history,
    inspections,
    OPERATOR_ID,
    ASSIGNMENT_DATE
  );
}

// ==========================================
// 1. AUTENTICACIÓN Y TAREAS
// ==========================================

describe('Integración - autenticación y tareas', () => {

  test('INT-01: el operador autenticado obtiene sus tareas', async () => {
    const operator = await authenticate();

    const assigned = getAssignedTasks(
      tasks,
      operator.id
    );

    expect(operator.isActive).toBe(true);

    expect(assigned).toHaveLength(4);

    expect(
      assigned.every(
        task => task.operatorId === operator.id
      )
    ).toBe(true);
  });

  test('INT-02: el operador no puede consultar pedidos ajenos', async () => {
    const operator = await authenticate();

    const task = getAssignedTask(
      tasks,
      'foreign-task',
      operator.id
    );

    expect(task).toBeUndefined();
  });

  test('INT-03: una autenticación incorrecta no devuelve operador', async () => {
    jest.useFakeTimers();

    const pending = loginOperator({
      email: DEMO_CREDENTIALS.email,
      password: 'incorrect-password',
    });

    await jest.advanceTimersByTimeAsync(600);

    const result = await pending;

    expect(result.success).toBe(false);

    expect(result.operator).toBeUndefined();
  });

  test('INT-04: el operador autenticado puede iniciar una tarea propia', async () => {
    const operator = await authenticate();

    const result = transitionTask(tasks, {
      taskId: '2',
      operatorId: operator.id,
      operatorName: operator.fullName,
      newStatus: 'production',
    });

    const task = getAssignedTask(
      result.tasks,
      '2',
      operator.id
    );

    expect(task?.status).toBe('production');

    expect(result.history.operatorId)
      .toBe(operator.id);
  });

});

// ==========================================
// 2. TAREAS Y ESCANEO QR
// ==========================================

describe('Integración - tareas y QR', () => {

  test('INT-05: localiza un pedido y permite iniciar producción', () => {
    const qr = findTaskByQR(
      'TF-2025-051',
      OPERATOR_ID,
      tasks
    );

    expect(qr.success).toBe(true);

    if (!qr.success) {
      throw new Error(qr.message);
    }

    startProduction(qr.task.id);

    const updated = getAssignedTask(
      tasks,
      qr.task.id,
      OPERATOR_ID
    );

    expect(updated?.status).toBe('production');
  });

  test('INT-06: rechaza un QR perteneciente a otro operador', () => {
    const result = findTaskByQR(
      'TF-2025-999',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(false);
  });

  test('INT-07: el QR refleja el estado actualizado del pedido', () => {
    startProduction('2');

    sendToReview('2');

    const result = findTaskByQR(
      'TF-2025-051',
      OPERATOR_ID,
      tasks
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(result.task.status).toBe('review');

    expect(
      getProgress(result.task.status)
    ).toBe(67);
  });

  test('INT-08: escanear varias veces no modifica el historial', () => {
    startProduction('2');

    const original = JSON.stringify(tasks);

    for (let index = 0; index < 5; index++) {
      const result = findTaskByQR(
        'TF-2025-051',
        OPERATOR_ID,
        tasks
      );

      expect(result.success).toBe(true);
    }

    expect(history).toHaveLength(1);

    expect(JSON.stringify(tasks)).toBe(original);
  });

});

// ==========================================
// 3. PRODUCCIÓN Y CONTROL DE CALIDAD
// ==========================================

describe('Integración - producción y calidad', () => {

  test('INT-09: completa el flujo móvil hasta la autorización', () => {
    startProduction('2');

    sendToReview('2');

    submitQuality('2');

    const task = getAssignedTask(
      tasks,
      '2',
      OPERATOR_ID
    );

    expect(task?.status).toBe('review');

    expect(history).toHaveLength(3);

    expect(inspections).toHaveLength(1);

    expect(
      getProgress(task!.status)
    ).toBe(67);
  });


  test('INT-10: impide devolver un pedido a producción mediante un rechazo móvil', () => {
    startProduction('2');
    sendToReview('2');

    const previous = JSON.stringify(tasks);

    expect(() =>
      rejectQuality('2')
    ).toThrow('Solo el administrador');

    expect(
      getAssignedTask(tasks, '2', OPERATOR_ID)
        ?.status
    ).toBe('review');

    expect(inspections).toHaveLength(0);
    expect(history).toHaveLength(2);
    expect(JSON.stringify(tasks)).toBe(previous);
  });


  test('INT-11: permite reinspeccionar después de un reprocesamiento autorizado', () => {
    startProduction('2');
    sendToReview('2');

    const first = submitQuality('2');

    // Simular una decisión administrativa recibida.
    // No representa una autorización desde el móvil.

    inspections = inspections.map(item =>
      item.id === first.inspection.id
        ? {
            ...item,
            result: 'rejected' as const,
            observation: 'Costura defectuosa.',
          }
        : item
    );

    tasks = tasks.map(task =>
      task.id === '2'
        ? {
            ...task,
            status: 'production' as const,
          }
        : task
    );

    sendToReview('2');

    submitQuality('2');

    expect(
      getAssignedTask(tasks, '2', OPERATOR_ID)
        ?.status
    ).toBe('review');

    const result = getTaskInspections(
      inspections,
      '2',
      OPERATOR_ID
    );

    expect(result).toHaveLength(2);

    expect(
      result.map(item => item.result)
    ).toEqual(
      expect.arrayContaining([
        'pending',
        'rejected',
      ])
    );

    expect(history).toHaveLength(5);
  });

  test('INT-12: impide inspeccionar un pedido que no está en revisión', () => {
    expect(() =>
      submitQuality('2')
    ).toThrow();

    expect(inspections).toHaveLength(0);

    expect(history).toHaveLength(0);

    expect(
      getAssignedTask(tasks, '2', OPERATOR_ID)
        ?.status
    ).toBe('pending');
  });

});

// ==========================================
// 4. CALIDAD Y EVIDENCIAS
// ==========================================

describe('Integración - calidad y evidencias', () => {

  test('INT-13: registra una inspección con evidencias válidas', () => {
    const evidence = [
      evidenceFixture('photo-1'),
      evidenceFixture('photo-2'),
    ];

    expect(() =>
      validateEvidenceList(evidence)
    ).not.toThrow();

    const result = submitQuality(
      '3',
      evidence
    );

    expect(result.inspection.evidence)
      .toHaveLength(2);

    const stored = getInspectionEvidence(
      inspections,
      result.inspection.id,
      OPERATOR_ID
    );

    expect(stored).toEqual(evidence);
  });

  test('INT-14: impide registrar evidencias duplicadas', () => {
    const evidence = evidenceFixture('photo-1');

    expect(() =>
      submitQuality('3', [
        evidence,
        evidence,
      ])
    ).toThrow(
      'No se permiten evidencias duplicadas.'
    );

    expect(inspections).toHaveLength(0);

    expect(history).toHaveLength(0);

    expect(
      getAssignedTask(tasks, '3', OPERATOR_ID)
        ?.status
    ).toBe('review');
  });

  test('INT-15: impide superar el máximo de fotografías', () => {
    const evidence = Array.from(
      { length: 6 },
      (_, index) =>
        evidenceFixture(`photo-${index}`)
    );

    expect(() =>
      submitQuality('3', evidence)
    ).toThrow();

    expect(inspections).toHaveLength(0);
  });

  test('INT-16: protege las evidencias de otro operador', () => {
    const result = submitQuality('3', [
      evidenceFixture('photo-1'),
    ]);

    expect(() =>
      getInspectionEvidence(
        inspections,
        result.inspection.id,
        OTHER_OPERATOR
      )
    ).toThrow(
      'Inspección no disponible o no autorizada.'
    );

    const summary = getQualitySummary(
      inspections,
      OTHER_OPERATOR
    );

    expect(summary.total).toBe(0);

    expect(summary.totalEvidence).toBe(0);
  });

});

// ==========================================
// 5. TAREAS, CALIDAD Y NOTIFICACIONES
// ==========================================

describe('Integración - notificaciones', () => {


  test('INT-17: genera avisos durante el flujo de producción e inspección pendiente', () => {
    startProduction('2');
    sendToReview('2');
    submitQuality('2');

    const notifications = buildNotifications();

    const assigned = notifications.filter(
      item => item.taskId === '2'
    );

    expect(
      assigned.map(item => item.type)
    ).toEqual(
      expect.arrayContaining([
        'task_assigned',
        'task_started',
        'task_review',
      ])
    );

    expect(assigned).toContainEqual(
      expect.objectContaining({
        type: 'task_review',
        title: 'Inspección pendiente de autorización',
        priority: 'normal',
      })
    );

    expect(
      assigned.some(item =>
        item.type === 'quality_approved' ||
        item.type === 'quality_rejected'
      )
    ).toBe(false);

    expect(assigned).toHaveLength(4);
  });


  test('INT-18: genera un aviso urgente al recibir un rechazo administrativo', () => {
    const submitted = submitQuality('3');

    // Simular un resultado administrativo recibido.
    inspections = inspections.map(item =>
      item.id === submitted.inspection.id
        ? {
            ...item,
            result: 'rejected' as const,
            observation: 'Costura defectuosa.',
          }
        : item
    );

    const notifications = buildNotifications();

    const rejected = notifications.find(
      item => item.type === 'quality_rejected'
    );

    expect(rejected?.priority).toBe('urgent');

    expect(rejected?.message)
      .toContain('Costura defectuosa');

    expect(rejected?.operatorId)
      .toBe(OPERATOR_ID);
  });

  test('INT-19: conserva la lectura y evita duplicados al regenerar avisos', () => {
    startProduction('2');

    const first = buildNotifications();

    const selected = first.find(
      item => item.type === 'task_started'
    );

    expect(selected).toBeDefined();

    const read = markNotificationAsRead(
      first,
      selected!.id,
      OPERATOR_ID
    );

    const regenerated = buildNotifications();

    const merged = mergeNotifications(
      read,
      regenerated,
      OPERATOR_ID
    );

    expect(merged).toHaveLength(first.length);

    expect(
      merged.find(
        item => item.id === selected!.id
      )?.isRead
    ).toBe(true);

    expect(
      getUnreadCount(merged, OPERATOR_ID)
    ).toBe(first.length - 1);
  });


  test('INT-20: registra una inspección pendiente y marca todos los avisos como leídos', () => {
    startProduction('2');
    sendToReview('2');

    submitQuality('2', [
      evidenceFixture('final-photo'),
    ]);

    const notifications = buildNotifications();

    expect(
      notifications.every(
        item => item.operatorId === OPERATOR_ID
      )
    ).toBe(true);

    const read = markAllNotificationsAsRead(
      notifications,
      OPERATOR_ID
    );

    expect(
      getUnreadCount(read, OPERATOR_ID)
    ).toBe(0);

    const summary = getQualitySummary(
      inspections,
      OPERATOR_ID
    );

    expect(summary.total).toBe(1);
    expect(summary.approved).toBe(0);
    expect(summary.rejected).toBe(0);
    expect(summary.pending).toBe(1);
    expect(summary.approvalRate).toBe(0);
    expect(summary.totalEvidence).toBe(1);

    expect(
      getAssignedTask(tasks, '2', OPERATOR_ID)
        ?.status
    ).toBe('review');
  });

});
