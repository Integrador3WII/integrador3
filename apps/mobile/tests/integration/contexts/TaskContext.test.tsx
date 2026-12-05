
import {
  describe,
  expect,
  test,
  beforeEach,
  afterEach,
  jest,
} from '@jest/globals';

import type {
  ReactNode,
} from 'react';

import {
  renderHook,
  act,
  waitFor,
} from '@testing-library/react-native';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import {
  AuthProvider,
  useAuth,
} from '../../../src/context/AuthContext';

import {
  TaskProvider,
  useTasks,
} from '../../../src/context/TaskContext';

import {
  verifyEvidenceFiles,
} from '../../../src/services/evidence.service';

import {
  MOCK_TASKS,
} from '../../../src/mocks/tasks';

import type {
  Operator,
} from '../../../src/types/auth';

import type {
  Task,
} from '../../../src/types/task';

import type {
  TaskHistory,
} from '../../../src/types/taskHistory';

import type {
  QualityInspection,
  QualityEvidence,
} from '../../../src/types/quality';

// ==========================================
// SIMULAR ALMACENAMIENTO LOCAL
// ==========================================

jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({
    __esModule: true,
    default: {
      getItem: jest.fn(),
      setItem: jest.fn(),
      removeItem: jest.fn(),
    },
  })
);

// ==========================================
// SIMULAR VERIFICACIÓN FÍSICA DE FOTOGRAFÍAS
// ==========================================

jest.mock(
  '../../../src/services/evidence.service',
  () => ({
    ...jest.requireActual<
      typeof import(
        '../../../src/services/evidence.service'
      )
    >(
      '../../../src/services/evidence.service'
    ),

    verifyEvidenceFiles: jest.fn(),
  })
);

const mockGetItem = jest.mocked(
  AsyncStorage.getItem
);

const mockSetItem = jest.mocked(
  AsyncStorage.setItem
);

const mockRemoveItem = jest.mocked(
  AsyncStorage.removeItem
);

const mockVerifyEvidence = jest.mocked(
  verifyEvidenceFiles
);

// ==========================================
// CONFIGURACIÓN
// ==========================================

const OPERATOR_ID = 'operator-demo-001';

const OTHER_OPERATOR = 'operator-demo-002';

const SESSION_KEY =
  '@textilflow/demo-session';

const TASK_KEY =
  `@textilflow/tasks/v1/${OPERATOR_ID}`;

const CREATED_AT =
  '2026-12-01T10:00:00.000Z';

const OPERATOR: Operator = {
  id: OPERATOR_ID,
  fullName: 'Natalia',
  email: 'operador@textilflow.demo',
  role: 'operator',
  isActive: true,
  initials: 'HA',
};

interface TaskSnapshot {
  tasks: Task[];
  history: TaskHistory[];
  inspections: QualityInspection[];
}

const storage = new Map<string, string>();

// ==========================================
// DATOS AUXILIARES
// ==========================================

function taskFixture(
  overrides: Partial<Task> = {}
): Task {
  return {
    ...MOCK_TASKS[0],
    ...overrides,
  };
}

function historyFixture(
  overrides: Partial<TaskHistory> = {}
): TaskHistory {
  return {
    id: 'history-001',
    taskId: '1',
    operatorId: OPERATOR_ID,
    operatorName: 'Natalia',
    previousStatus: 'pending',
    newStatus: 'production',
    observation: 'Producción iniciada.',
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function inspectionFixture(
  overrides: Partial<QualityInspection> = {}
): QualityInspection {
  return {
    id: 'inspection-001',
    taskId: '3',
    orderCode: 'TF-2025-046',
    operatorId: OPERATOR_ID,
    operatorName: 'Natalia',
    result: 'approved',
    observation: 'Producto conforme.',
    evidence: [],
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function evidenceFixture(
  id = 'photo-001'
): QualityEvidence {
  return {
    id,
    uri: `file:///quality-evidence/${id}.jpg`,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    size: 102400,
    createdAt: CREATED_AT,
    source: 'camera',
    storage: 'native',
    width: 800,
    height: 600,
  };
}

function saveSnapshot(
  overrides: Partial<TaskSnapshot> = {}
) {
  const snapshot: TaskSnapshot = {
    tasks: MOCK_TASKS.map(task => ({
      ...task,
    })),
    history: [],
    inspections: [],
    ...overrides,
  };

  storage.set(
    TASK_KEY,
    JSON.stringify(snapshot)
  );
}

function readSnapshot(): TaskSnapshot {
  const saved = storage.get(TASK_KEY);

  if (!saved) {
    throw new Error(
      'No existe un snapshot guardado.'
    );
  }

  return JSON.parse(saved);
}

// ==========================================
// PROVEEDORES REALES
// ==========================================

function Wrapper({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      <TaskProvider>
        {children}
      </TaskProvider>
    </AuthProvider>
  );
}

async function renderTasks() {
  const hook = await renderHook(
    () => ({
      auth: useAuth(),
      tasks: useTasks(),
    }),
    {
      wrapper: Wrapper,
    }
  );

  await waitFor(() => {
    expect(
      hook.result.current.auth.isLoading
    ).toBe(false);

    expect(
      hook.result.current.tasks.isLoading
    ).toBe(false);
  });

  return hook;
}

// ==========================================
// PREPARAR CADA PRUEBA
// ==========================================

beforeEach(() => {
  jest.resetAllMocks();

  storage.clear();

  storage.set(
    SESSION_KEY,
    JSON.stringify(OPERATOR)
  );

  mockGetItem.mockImplementation(
    async (key) =>
      storage.get(key) ?? null
  );

  mockSetItem.mockImplementation(
    async (key, value) => {
      storage.set(key, value);
    }
  );

  mockRemoveItem.mockImplementation(
    async (key) => {
      storage.delete(key);
    }
  );

  mockVerifyEvidence.mockResolvedValue(
    undefined
  );

  jest.spyOn(console, 'error')
    .mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ==========================================
// 1. INICIALIZACIÓN Y RESTAURACIÓN
// 8 PRUEBAS
// ==========================================

describe('TaskContext - inicialización', () => {

  test('TASK-CTX-01: carga los pedidos iniciales', async () => {
    const { result } = await renderTasks();

    expect(
      result.current.tasks.tasks
    ).toHaveLength(4);

    expect(
      result.current.tasks.error
    ).toBe('');
  });

  test('TASK-CTX-02: guarda los pedidos durante el primer inicio', async () => {
    await renderTasks();

    expect(mockSetItem)
      .toHaveBeenCalledWith(
        TASK_KEY,
        expect.any(String)
      );

    const saved = readSnapshot();

    expect(saved.tasks).toHaveLength(4);
    expect(saved.history).toEqual([]);
    expect(saved.inspections).toEqual([]);
  });

  test('TASK-CTX-03: restaura pedidos previamente guardados', async () => {
    saveSnapshot({
      tasks: [
        taskFixture({
          status: 'completed',
        }),
      ],
    });

    const { result } = await renderTasks();

    expect(
      result.current.tasks.tasks
    ).toHaveLength(1);

    expect(
      result.current.tasks.getTask('1')
        ?.status
    ).toBe('completed');
  });

  test('TASK-CTX-04: restaura el historial de producción', async () => {
    saveSnapshot({
      history: [historyFixture()],
    });

    const { result } = await renderTasks();

    expect(
      result.current.tasks.history
    ).toHaveLength(1);

    expect(
      result.current.tasks.getHistory('1')
    ).toEqual([historyFixture()]);
  });

  test('TASK-CTX-05: restaura las inspecciones guardadas', async () => {
    saveSnapshot({
      inspections: [
        inspectionFixture(),
      ],
    });

    const { result } = await renderTasks();

    expect(
      result.current.tasks.inspections
    ).toHaveLength(1);

    expect(
      result.current.tasks.getInspections('3')
    ).toHaveLength(1);
  });

  test('TASK-CTX-06: migra datos antiguos sin inspecciones', async () => {
    storage.set(
      TASK_KEY,
      JSON.stringify({
        tasks: MOCK_TASKS,
        history: [],
      })
    );

    const { result } = await renderTasks();

    expect(
      result.current.tasks.inspections
    ).toEqual([]);

    expect(
      readSnapshot().inspections
    ).toEqual([]);
  });

  test('TASK-CTX-07: migra inspecciones antiguas sin evidencias', async () => {
    const oldInspection = {
      ...inspectionFixture(),
      evidence: undefined,
    };

    storage.set(
      TASK_KEY,
      JSON.stringify({
        tasks: MOCK_TASKS,
        history: [],
        inspections: [oldInspection],
      })
    );

    const { result } = await renderTasks();

    expect(
      result.current.tasks
        .inspections[0].evidence
    ).toEqual([]);

    expect(
      readSnapshot()
        .inspections[0].evidence
    ).toEqual([]);
  });

  test('TASK-CTX-08: inicia sin pedidos cuando no hay sesión', async () => {
    storage.delete(SESSION_KEY);

    const { result } = await renderTasks();

    expect(
      result.current.auth.isAuthenticated
    ).toBe(false);

    expect(
      result.current.tasks.tasks
    ).toEqual([]);

    expect(
      result.current.tasks.history
    ).toEqual([]);

    expect(
      result.current.tasks.inspections
    ).toEqual([]);
  });

});

// ==========================================
// 2. CONSULTAS Y AUTORIZACIÓN
// 4 PRUEBAS
// ==========================================

describe('TaskContext - autorización', () => {

  test('TASK-CTX-09: devuelve un pedido asignado', async () => {
    const { result } = await renderTasks();

    const task =
      result.current.tasks.getTask('1');

    expect(task).toBeDefined();

    expect(task?.operatorId)
      .toBe(OPERATOR_ID);
  });

  test('TASK-CTX-10: no devuelve pedidos inexistentes', async () => {
    const { result } = await renderTasks();

    expect(
      result.current.tasks.getTask('999')
    ).toBeUndefined();
  });

  test('TASK-CTX-11: excluye pedidos pertenecientes a otro operador', async () => {
    saveSnapshot({
      tasks: [
        ...MOCK_TASKS,
        taskFixture({
          id: 'foreign-task',
          operatorId: OTHER_OPERATOR,
        }),
      ],
    });

    const { result } = await renderTasks();

    expect(
      result.current.tasks.tasks
    ).toHaveLength(4);

    expect(
      result.current.tasks.getTask(
        'foreign-task'
      )
    ).toBeUndefined();
  });

  test('TASK-CTX-12: excluye historial e inspecciones no autorizados', async () => {
    saveSnapshot({
      history: [
        historyFixture(),

        historyFixture({
          id: 'foreign-history',
          operatorId: OTHER_OPERATOR,
        }),

        historyFixture({
          id: 'missing-task-history',
          taskId: '999',
        }),
      ],

      inspections: [
        inspectionFixture(),

        inspectionFixture({
          id: 'foreign-inspection',
          operatorId: OTHER_OPERATOR,
        }),

        inspectionFixture({
          id: 'missing-task-inspection',
          taskId: '999',
        }),
      ],
    });

    const { result } = await renderTasks();

    expect(
      result.current.tasks.history
    ).toHaveLength(1);

    expect(
      result.current.tasks.inspections
    ).toHaveLength(1);

    expect(
      result.current.tasks.getHistory('999')
    ).toEqual([]);

    expect(
      result.current.tasks.getInspections('999')
    ).toEqual([]);
  });

});

// ==========================================
// 3. CAMBIOS DE ESTADO
// 6 PRUEBAS
// ==========================================

describe('TaskContext - producción', () => {

  test('TASK-CTX-13: inicia la producción de un pedido pendiente', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await result.current.tasks.updateStatus(
        '2',
        'production'
      );
    });

    expect(
      result.current.tasks.getTask('2')
        ?.status
    ).toBe('production');
  });

  test('TASK-CTX-14: envía un pedido a revisión', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await result.current.tasks.updateStatus(
        '1',
        'review'
      );
    });

    expect(
      result.current.tasks.getTask('1')
        ?.status
    ).toBe('review');
  });

  test('TASK-CTX-15: registra el historial y la observación', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await result.current.tasks.updateStatus(
        '2',
        'production',
        '  Producción iniciada.  '
      );
    });

    const history =
      result.current.tasks.getHistory('2');

    expect(history).toHaveLength(1);

    expect(history[0]).toMatchObject({
      taskId: '2',
      operatorId: OPERATOR_ID,
      operatorName: OPERATOR.fullName,
      previousStatus: 'pending',
      newStatus: 'production',
      observation: 'Producción iniciada.',
    });
  });

  test('TASK-CTX-16: persiste conjuntamente el pedido y su historial', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await result.current.tasks.updateStatus(
        '2',
        'production'
      );
    });

    const saved = readSnapshot();

    expect(
      saved.tasks.find(
        task => task.id === '2'
      )?.status
    ).toBe('production');

    expect(saved.history).toHaveLength(1);

    expect(saved.history[0].taskId)
      .toBe('2');
  });

  test('TASK-CTX-17: rechaza transiciones inválidas', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await expect(
        result.current.tasks.updateStatus(
          '2',
          'completed'
        )
      ).rejects.toThrow(
        'El cambio de estado no está permitido.'
      );
    });

    expect(
      result.current.tasks.getTask('2')
        ?.status
    ).toBe('pending');

    expect(
      result.current.tasks.history
    ).toHaveLength(0);

    expect(
      result.current.tasks.isSaving
    ).toBe(false);
  });

  test('TASK-CTX-18: rechaza cambios sobre pedidos no autorizados', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      await expect(
        result.current.tasks.updateStatus(
          'foreign-task',
          'production'
        )
      ).rejects.toThrow(
        'Pedido no disponible o no autorizado.'
      );
    });

    expect(
      result.current.tasks.history
    ).toHaveLength(0);
  });

});

// ==========================================
// 4. CONTROL DE CALIDAD
// 6 PRUEBAS
// ==========================================

describe('TaskContext - control de calidad', () => {


  test('TASK-CTX-19: registra una inspección pendiente sin finalizar el pedido', async () => {
    const { result } = await renderTasks();

    await act(async () => {
      const inspection =
        await result.current.tasks.submitInspection(
          '3',
          'pending',
          'Producto conforme.'
        );

      expect(inspection.result).toBe('pending');
    });

    expect(
      result.current.tasks.getTask('3')?.status
    ).toBe('review');

    expect(
      result.current.tasks.inspections
    ).toHaveLength(1);

    expect(
      result.current.tasks.history
    ).toHaveLength(1);

    expect(
      result.current.tasks.history[0]
    ).toMatchObject({
      previousStatus: 'review',
      newStatus: 'review',
      qualityResult: 'pending',
      source: 'quality',
    });

    expect(
      readSnapshot().inspections[0].result
    ).toBe('pending');
  });


  test('TASK-CTX-20: impide rechazar un pedido desde el móvil', async () => {
    const { result } = await renderTasks();

    const previous = storage.get(TASK_KEY);

    await act(async () => {
      await expect(
        result.current.tasks.submitInspection(
          '3',
          'rejected',
          'Costura defectuosa.'
        )
      ).rejects.toThrow('Solo el administrador');
    });

    expect(
      result.current.tasks.getTask('3')?.status
    ).toBe('review');

    expect(
      result.current.tasks.inspections
    ).toHaveLength(0);

    expect(
      result.current.tasks.history
    ).toHaveLength(0);

    expect(storage.get(TASK_KEY)).toBe(previous);
  });


  test('TASK-CTX-21: impide aprobar un pedido desde el móvil', async () => {
    const { result } = await renderTasks();

    const previous = storage.get(TASK_KEY);

    await act(async () => {
      await expect(
        result.current.tasks.submitInspection(
          '3',
          'approved',
          'Producto conforme.'
        )
      ).rejects.toThrow('Solo el administrador');
    });

    expect(
      result.current.tasks.getTask('3')?.status
    ).toBe('review');

    expect(
      result.current.tasks.inspections
    ).toHaveLength(0);

    expect(
      result.current.tasks.history
    ).toHaveLength(0);

    expect(storage.get(TASK_KEY)).toBe(previous);
  });

  test('TASK-CTX-22: registra una inspección con evidencias', async () => {
    const { result } = await renderTasks();

    const evidence = [
      evidenceFixture(),
    ];

    await act(async () => {
      await result.current.tasks.submitInspection(
        '3',
        'pending',
        'Producto conforme.',
        evidence
      );
    });

    expect(mockVerifyEvidence)
      .toHaveBeenCalledWith(evidence);

    expect(
      result.current.tasks.inspections[0]
        .evidence
    ).toEqual(evidence);

    const saved = readSnapshot();

    expect(saved.inspections)
      .toHaveLength(1);

    expect(saved.history)
      .toHaveLength(1);

    expect(
      saved.tasks.find(
        task => task.id === '3'
      )?.status
    ).toBe('review');
  });

  test('TASK-CTX-23: impide reutilizar evidencias de otra inspección', async () => {
    const evidence = evidenceFixture();

    saveSnapshot({
      inspections: [
        inspectionFixture({
          taskId: '1',
          orderCode: 'TF-2025-048',
          evidence: [evidence],
        }),
      ],
    });

    const { result } = await renderTasks();

    await act(async () => {
      await expect(
        result.current.tasks.submitInspection(
          '3',
          'pending',
          '',
          [evidence]
        )
      ).rejects.toThrow(
        'Una fotografía ya pertenece a otra inspección.'
      );
    });

    expect(mockVerifyEvidence)
      .not.toHaveBeenCalled();

    expect(
      result.current.tasks.inspections
    ).toHaveLength(1);
  });

  test('TASK-CTX-24: impide completar una inspección si falla la verificación de archivos', async () => {
    const { result } = await renderTasks();

    mockVerifyEvidence.mockRejectedValueOnce(
      new Error('Fotografía no disponible.')
    );

    await act(async () => {
      await expect(
        result.current.tasks.submitInspection(
          '3',
          'pending',
          '',
          [evidenceFixture()]
        )
      ).rejects.toThrow(
        'Fotografía no disponible.'
      );
    });

    expect(
      result.current.tasks.getTask('3')
        ?.status
    ).toBe('review');

    expect(
      result.current.tasks.inspections
    ).toHaveLength(0);

    expect(
      result.current.tasks.history
    ).toHaveLength(0);

    expect(
      result.current.tasks.isSaving
    ).toBe(false);
  });

});

// ==========================================
// 5. ERRORES Y PERSISTENCIA
// 6 PRUEBAS
// ==========================================

describe('TaskContext - persistencia y errores', () => {

  test('TASK-CTX-25: controla errores de lectura', async () => {
    mockGetItem.mockImplementation(
      async (key) => {
        if (key === TASK_KEY) {
          throw new Error(
            'Storage read error'
          );
        }

        return storage.get(key) ?? null;
      }
    );

    const { result } = await renderTasks();

    expect(
      result.current.tasks.isLoading
    ).toBe(false);

    expect(
      result.current.tasks.error
    ).toBe(
      'No se pudieron cargar los pedidos locales. Intenta nuevamente.'
    );

    expect(
      result.current.tasks.tasks
    ).toEqual([]);
  });

  test('TASK-CTX-26: controla datos JSON corruptos', async () => {
    storage.set(
      TASK_KEY,
      '{invalid-json'
    );

    const { result } = await renderTasks();

    expect(
      result.current.tasks.error
    ).not.toBe('');

    expect(
      result.current.tasks.tasks
    ).toEqual([]);
  });

  test('TASK-CTX-27: conserva el estado anterior si falla el guardado', async () => {
    const { result } = await renderTasks();

    const previous =
      storage.get(TASK_KEY);

    mockSetItem.mockRejectedValueOnce(
      new Error('Storage write error')
    );

    await act(async () => {
      await expect(
        result.current.tasks.updateStatus(
          '2',
          'production'
        )
      ).rejects.toThrow(
        'No se pudo guardar la operación. Intenta nuevamente.'
      );
    });

    expect(
      result.current.tasks.getTask('2')
        ?.status
    ).toBe('pending');

    expect(
      result.current.tasks.history
    ).toHaveLength(0);

    expect(
      storage.get(TASK_KEY)
    ).toBe(previous);

    expect(
      result.current.tasks.isSaving
    ).toBe(false);
  });

  test('TASK-CTX-28: permite reintentar una operación fallida', async () => {
    const { result } = await renderTasks();

    mockSetItem.mockRejectedValueOnce(
      new Error('Storage write error')
    );

    await act(async () => {
      await expect(
        result.current.tasks.updateStatus(
          '2',
          'production'
        )
      ).rejects.toThrow();
    });

    await act(async () => {
      await result.current.tasks.updateStatus(
        '2',
        'production'
      );
    });

    expect(
      result.current.tasks.getTask('2')
        ?.status
    ).toBe('production');

    expect(
      result.current.tasks.getHistory('2')
    ).toHaveLength(1);
  });

  test('TASK-CTX-29: bloquea operaciones simultáneas', async () => {
    const { result } = await renderTasks();

    let release!: () => void;

    const pendingWrite =
      new Promise<void>(resolve => {
        release = resolve;
      });

    mockSetItem.mockImplementationOnce(
      async (key, value) => {
        await pendingWrite;
        storage.set(key, value);
      }
    );

    await act(async () => {
      const first =
        result.current.tasks.updateStatus(
          '2',
          'production'
        );

      try {
        await expect(
          result.current.tasks.updateStatus(
            '4',
            'production'
          )
        ).rejects.toThrow(
          'Ya existe una operación en curso.'
        );

      } finally {
        release();
        await first;
      }
    });

    expect(
      result.current.tasks.getTask('2')
        ?.status
    ).toBe('production');

    expect(
      result.current.tasks.getTask('4')
        ?.status
    ).toBe('pending');

    expect(
      result.current.tasks.history
    ).toHaveLength(1);

    expect(
      result.current.tasks.isSaving
    ).toBe(false);
  });

  test('TASK-CTX-30: restaura cambios e inspecciones al reiniciar los proveedores', async () => {
    const first = await renderTasks();

    await act(async () => {
      await first.result.current.tasks
        .updateStatus(
          '2',
          'production'
        );
    });

    await act(async () => {
      await first.result.current.tasks
        .submitInspection(
          '3',
          'pending',
          'Producto conforme.'
        );
    });

    await first.unmount();

    const second = await renderTasks();

    expect(
      second.result.current.tasks
        .getTask('2')?.status
    ).toBe('production');

    expect(
      second.result.current.tasks
        .getTask('3')?.status
    ).toBe('review');

    expect(
      second.result.current.tasks.history
    ).toHaveLength(2);

    expect(
      second.result.current.tasks.inspections
    ).toHaveLength(1);
  });

});
