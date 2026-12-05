
import {
  describe,
  expect,
  test,
  beforeEach,
} from '@jest/globals';

import {
  getAllowedTransitions,
  canTransition,
  getAssignedTasks,
  getAssignedTask,
  transitionTask,
  getProgress,
  getActionLabel,
} from '../../../src/services/task.service';

import type {
  Task,
  TaskStatus,
} from '../../../src/types/task';

import type {
  TaskTransition,
} from '../../../src/types/taskHistory';

import {
  MOCK_TASKS,
} from '../../../src/mocks/tasks';

// ========================================
// CONFIGURACIÓN DE PRUEBAS
// ========================================

const OPERATOR_ID = 'operator-demo-001';
const OTHER_OPERATOR_ID = 'operator-demo-002';
const OPERATOR_NAME = 'Natalia';

let tasks: Task[];

function createTransition(
  overrides: Partial<TaskTransition> = {}
): TaskTransition {
  return {
    taskId: '2',
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    newStatus: 'production',
    observation: '',
    ...overrides,
  };
}

beforeEach(() => {
  tasks = [
    ...MOCK_TASKS.map((task) => ({ ...task })),

    {
      ...MOCK_TASKS[0],
      id: '5',
      code: 'TF-2025-055',
      operatorId: OTHER_OPERATOR_ID,
      status: 'pending',
    },

    {
      ...MOCK_TASKS[0],
      id: '6',
      code: 'TF-2025-056',
      operatorId: OPERATOR_ID,
      status: 'completed',
    },
  ];
});

// ========================================
// 1. ASIGNACIÓN Y AUTORIZACIÓN
// 8 PRUEBAS
// ========================================

describe('task.service - asignación de pedidos', () => {

  test('TASK-01: obtiene las tareas del operador', () => {
    const result = getAssignedTasks(
      tasks,
      OPERATOR_ID
    );

    expect(result).toHaveLength(5);
  });

  test('TASK-02: excluye las tareas de otros operadores', () => {
    const result = getAssignedTasks(
      tasks,
      OPERATOR_ID
    );

    expect(
      result.every(
        (task) => task.operatorId === OPERATOR_ID
      )
    ).toBe(true);

    expect(
      result.some((task) => task.id === '5')
    ).toBe(false);
  });

  test('TASK-03: obtiene las tareas de otro operador', () => {
    const result = getAssignedTasks(
      tasks,
      OTHER_OPERATOR_ID
    );

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('5');
  });

  test('TASK-04: devuelve una lista vacía para un operador inexistente', () => {
    expect(
      getAssignedTasks(tasks, 'inexistente')
    ).toEqual([]);
  });

  test('TASK-05: devuelve una lista vacía cuando no existen pedidos', () => {
    expect(
      getAssignedTasks([], OPERATOR_ID)
    ).toEqual([]);
  });

  test('TASK-06: encuentra un pedido autorizado', () => {
    const result = getAssignedTask(
      tasks,
      '2',
      OPERATOR_ID
    );

    expect(result?.id).toBe('2');
    expect(result?.code).toBe('TF-2025-051');
  });

  test('TASK-07: no permite consultar un pedido ajeno', () => {
    expect(
      getAssignedTask(tasks, '5', OPERATOR_ID)
    ).toBeUndefined();
  });

  test('TASK-08: no encuentra un pedido inexistente', () => {
    expect(
      getAssignedTask(
        tasks,
        '999',
        OPERATOR_ID
      )
    ).toBeUndefined();
  });

});

// ========================================
// 2. TRANSICIONES DISPONIBLES
// 4 PRUEBAS
// ========================================

describe('task.service - transiciones disponibles', () => {

  test('TASK-09: pendiente permite iniciar producción', () => {
    expect(
      getAllowedTransitions('pending')
    ).toEqual(['production']);
  });

  test('TASK-10: producción permite enviar a revisión', () => {
    expect(
      getAllowedTransitions('production')
    ).toEqual(['review']);
  });

  test('TASK-11: revisión no permite cambios normales', () => {
    expect(
      getAllowedTransitions('review')
    ).toEqual([]);
  });

  test('TASK-12: finalizado no permite cambios', () => {
    expect(
      getAllowedTransitions('completed')
    ).toEqual([]);
  });

});

// ========================================
// 3. MATRIZ DE TRANSICIONES
// 16 PRUEBAS
// ========================================

describe('task.service - matriz de estados', () => {

  const cases: [
    TaskStatus,
    TaskStatus,
    boolean
  ][] = [
    ['pending', 'pending', false],
    ['pending', 'production', true],
    ['pending', 'review', false],
    ['pending', 'completed', false],

    ['production', 'pending', false],
    ['production', 'production', false],
    ['production', 'review', true],
    ['production', 'completed', false],

    ['review', 'pending', false],
    ['review', 'production', false],
    ['review', 'review', false],
    ['review', 'completed', false],

    ['completed', 'pending', false],
    ['completed', 'production', false],
    ['completed', 'review', false],
    ['completed', 'completed', false],
  ];

  test.each(cases)(
    'Transición %s → %s: permitido = %s',
    (current, next, expected) => {
      expect(
        canTransition(current, next)
      ).toBe(expected);
    }
  );

});

// ========================================
// 4. EJECUCIÓN DE TRANSICIONES
// 8 PRUEBAS
// ========================================

describe('task.service - cambio de estado', () => {

  test('TASK-29: cambia pendiente a producción', () => {
    const result = transitionTask(
      tasks,
      createTransition()
    );

    const updated = result.tasks.find(
      (task) => task.id === '2'
    );

    expect(updated?.status).toBe('production');
  });

  test('TASK-30: cambia producción a revisión', () => {
    const result = transitionTask(
      tasks,
      createTransition({
        taskId: '1',
        newStatus: 'review',
      })
    );

    expect(
      result.tasks.find(
        (task) => task.id === '1'
      )?.status
    ).toBe('review');
  });

  test('TASK-31: rechaza cambios en pedidos ajenos', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          taskId: '5',
        })
      )
    ).toThrow(
      'Pedido no disponible o no autorizado.'
    );
  });

  test('TASK-32: rechaza pedidos inexistentes', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          taskId: '999',
        })
      )
    ).toThrow(
      'Pedido no disponible o no autorizado.'
    );
  });

  test('TASK-33: impide saltar directamente a finalizado', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          newStatus: 'completed',
        })
      )
    ).toThrow(
      'El cambio de estado no está permitido.'
    );
  });

  test('TASK-34: impide regresar de producción a pendiente', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          taskId: '1',
          newStatus: 'pending',
        })
      )
    ).toThrow(
      'El cambio de estado no está permitido.'
    );
  });

  test('TASK-35: reserva la aprobación para control de calidad', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          taskId: '3',
          newStatus: 'completed',
        })
      )
    ).toThrow(
      'El cambio de estado no está permitido.'
    );
  });

  test('TASK-36: protege los pedidos finalizados', () => {
    expect(() =>
      transitionTask(
        tasks,
        createTransition({
          taskId: '6',
          newStatus: 'production',
        })
      )
    ).toThrow(
      'El cambio de estado no está permitido.'
    );
  });

});

// ========================================
// 5. HISTORIAL Y TRAZABILIDAD
// 6 PRUEBAS
// ========================================

describe('task.service - historial', () => {

  test('TASK-37: registra el identificador del pedido', () => {
    const { history } = transitionTask(
      tasks,
      createTransition()
    );

    expect(history.taskId).toBe('2');
    expect(history.id).toEqual(expect.any(String));
    expect(history.id.length).toBeGreaterThan(0);
  });

  test('TASK-38: registra el estado anterior y nuevo', () => {
    const { history } = transitionTask(
      tasks,
      createTransition()
    );

    expect(history.previousStatus).toBe('pending');
    expect(history.newStatus).toBe('production');
  });

  test('TASK-39: registra el operador responsable', () => {
    const { history } = transitionTask(
      tasks,
      createTransition()
    );

    expect(history.operatorId).toBe(OPERATOR_ID);
    expect(history.operatorName).toBe(OPERATOR_NAME);
  });

  test('TASK-40: registra una fecha válida en formato ISO', () => {
    const before = Date.now();

    const { history } = transitionTask(
      tasks,
      createTransition()
    );

    const after = Date.now();

    const timestamp = Date.parse(
      history.createdAt
    );

    expect(Number.isNaN(timestamp)).toBe(false);
    expect(timestamp).toBeGreaterThanOrEqual(before);
    expect(timestamp).toBeLessThanOrEqual(after);

    expect(
      new Date(timestamp).toISOString()
    ).toBe(history.createdAt);
  });

  test('TASK-41: registra y normaliza las observaciones', () => {
    const { history } = transitionTask(
      tasks,
      createTransition({
        observation: '  Producción iniciada  ',
      })
    );

    expect(history.observation).toBe(
      'Producción iniciada'
    );
  });

  test('TASK-42: permite una observación no definida', () => {
    const { history } = transitionTask(
      tasks,
      createTransition({
        observation: undefined,
      })
    );

    expect(history.observation).toBe('');
  });

});

// ========================================
// 6. PROGRESO Y ACCIONES
// 4 PRUEBAS
// ========================================

describe('task.service - progreso y acciones', () => {

  const cases: [
    TaskStatus,
    number,
    string
  ][] = [
    [
      'pending',
      0,
      'Iniciar producción',
    ],
    [
      'production',
      33,
      'Enviar a revisión',
    ],
    [
      'review',
      67,
      'Pendiente de control de calidad',
    ],
    [
      'completed',
      100,
      'Pedido finalizado',
    ],
  ];

  test.each(cases)(
    'Estado %s: progreso %i y acción %s',
    (status, progress, label) => {
      expect(getProgress(status)).toBe(progress);
      expect(getActionLabel(status)).toBe(label);
    }
  );

});

// ========================================
// 7. INTEGRIDAD DE LOS DATOS
// 4 PRUEBAS
// ========================================

describe('task.service - integridad de datos', () => {

  test('TASK-47: no modifica el arreglo original', () => {
    const original = tasks.map(
      (task) => ({ ...task })
    );

    const result = transitionTask(
      tasks,
      createTransition()
    );

    expect(tasks).toEqual(original);
    expect(result.tasks).not.toBe(tasks);
  });

  test('TASK-48: no modifica otros pedidos', () => {
    const result = transitionTask(
      tasks,
      createTransition()
    );

    const originalOthers = tasks.filter(
      (task) => task.id !== '2'
    );

    const updatedOthers = result.tasks.filter(
      (task) => task.id !== '2'
    );

    expect(updatedOthers).toEqual(originalOthers);
  });

  test('TASK-49: conserva la información del pedido', () => {
    const original = tasks.find(
      (task) => task.id === '2'
    );

    const result = transitionTask(
      tasks,
      createTransition()
    );

    const updated = result.tasks.find(
      (task) => task.id === '2'
    );

    expect(updated).toEqual({
      ...original,
      status: 'production',
    });

    expect(updated).not.toBe(original);
    expect(result.tasks).toHaveLength(tasks.length);
  });

  test('TASK-50: impide repetir una transición ya realizada', () => {
    const first = transitionTask(
      tasks,
      createTransition()
    );

    const snapshot = first.tasks.map(
      (task) => ({ ...task })
    );

    expect(() =>
      transitionTask(
        first.tasks,
        createTransition()
      )
    ).toThrow(
      'El cambio de estado no está permitido.'
    );

    expect(first.tasks).toEqual(snapshot);
  });

});
