
import {
  describe,
  expect,
  test,
  beforeEach,
  afterEach,
  jest,
} from '@jest/globals';

import type { ReactNode } from 'react';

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
  NotificationProvider,
  useNotifications,
} from '../../../src/context/NotificationContext';

import {
  createNotification,
} from '../../../src/services/notification.service';

import {
  verifyEvidenceFiles,
} from '../../../src/services/evidence.service';

import { MOCK_TASKS } from
  '../../../src/mocks/tasks';

import type { Operator } from
  '../../../src/types/auth';

import type {
  OperatorNotification,
  NotificationInput,
} from '../../../src/types/notification';

// ==========================================
// SIMULAR ASYNCSTORAGE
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
// SIMULAR VERIFICACIÓN DE EVIDENCIAS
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

const NOTIFICATION_KEY =
  `@textilflow/notifications/v1/${OPERATOR_ID}`;

const ASSIGNMENT_DATE =
  '2026-12-01T10:00:00.000Z';

const OPERATOR: Operator = {
  id: OPERATOR_ID,
  fullName: 'Natalia',
  email: 'operador@textilflow.demo',
  role: 'operator',
  isActive: true,
  initials: 'HA',
};

interface NotificationSnapshot {
  assignmentDate: string;
  notifications: OperatorNotification[];
}

const storage = new Map<string, string>();

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

function notificationFixture(
  overrides: Partial<NotificationInput> = {}
): OperatorNotification {
  return createNotification({
    operatorId: OPERATOR_ID,
    type: 'task_assigned',
    title: 'Nueva tarea',
    message: 'Pedido disponible.',
    eventId: 'assignment-1',
    createdAt: ASSIGNMENT_DATE,
    taskId: '1',
    orderCode: 'TF-2025-048',
    ...overrides,
  });
}

function saveNotifications(
  notifications: OperatorNotification[]
) {
  const snapshot: NotificationSnapshot = {
    assignmentDate: ASSIGNMENT_DATE,
    notifications,
  };

  storage.set(
    NOTIFICATION_KEY,
    JSON.stringify(snapshot)
  );
}

function readNotifications():
  NotificationSnapshot {

  const saved = storage.get(
    NOTIFICATION_KEY
  );

  if (!saved) {
    throw new Error(
      'No existen notificaciones guardadas.'
    );
  }

  return JSON.parse(saved);
}

function saveEmptyTasks() {
  storage.set(
    TASK_KEY,
    JSON.stringify({
      tasks: [],
      history: [],
      inspections: [],
    })
  );
}

function notificationWrites() {
  return mockSetItem.mock.calls.filter(
    ([key]) => key === NOTIFICATION_KEY
  );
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
        <NotificationProvider>
          {children}
        </NotificationProvider>
      </TaskProvider>
    </AuthProvider>
  );
}

async function renderNotifications(
  expectedTotal?: number
) {
  const hook = await renderHook(
    () => ({
      auth: useAuth(),
      tasks: useTasks(),
      notifications: useNotifications(),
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

    expect(
      hook.result.current.notifications
        .isLoading
    ).toBe(false);

    expect(
      hook.result.current.notifications
        .isSaving
    ).toBe(false);

    if (expectedTotal !== undefined) {
      expect(
        hook.result.current.notifications
          .summary.total
      ).toBe(expectedTotal);
    }
  });

  return hook;
}

// ==========================================
// CONFIGURACIÓN DE CADA PRUEBA
// ==========================================

beforeEach(() => {
  jest.resetAllMocks();

  storage.clear();

  storage.set(
    SESSION_KEY,
    JSON.stringify(OPERATOR)
  );

  mockGetItem.mockImplementation(
    async key =>
      storage.get(key) ?? null
  );

  mockSetItem.mockImplementation(
    async (key, value) => {
      storage.set(key, value);
    }
  );

  mockRemoveItem.mockImplementation(
    async key => {
      storage.delete(key);
    }
  );

  mockVerifyEvidence.mockResolvedValue(
    undefined
  );

  jest.spyOn(console, 'error')
    .mockImplementation(() => {});

  jest.spyOn(console, 'log')
    .mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ==========================================
// 1. INICIALIZACIÓN Y RESTAURACIÓN
// 5 PRUEBAS
// ==========================================

describe(
  'NotificationContext - inicialización',
  () => {

    test('NOT-CTX-01: genera los avisos iniciales', async () => {
      const { result } =
        await renderNotifications(4);

      const context =
        result.current.notifications;

      expect(context.notifications)
        .toHaveLength(4);

      expect(context.unreadCount)
        .toBe(4);

      expect(context.error)
        .toBe('');
    });

    test('NOT-CTX-02: utiliza la clave de almacenamiento del operador', async () => {
      await renderNotifications(4);

      expect(mockGetItem)
        .toHaveBeenCalledWith(
          NOTIFICATION_KEY
        );

      expect(mockSetItem)
        .toHaveBeenCalledWith(
          NOTIFICATION_KEY,
          expect.any(String)
        );
    });

    test('NOT-CTX-03: restaura notificaciones previamente guardadas', async () => {
      saveEmptyTasks();

      const notification =
        notificationFixture();

      saveNotifications([
        notification,
      ]);

      const { result } =
        await renderNotifications(1);

      expect(
        result.current.notifications
          .notifications
      ).toEqual([notification]);
    });

    test('NOT-CTX-04: excluye notificaciones de otros operadores', async () => {
      saveEmptyTasks();

      const own = notificationFixture();

      const foreign = notificationFixture({
        operatorId: OTHER_OPERATOR,
        eventId: 'foreign-event',
      });

      saveNotifications([
        own,
        foreign,
      ]);

      const { result } =
        await renderNotifications(1);

      expect(
        result.current.notifications
          .notifications
      ).toEqual([own]);
    });

    test('NOT-CTX-05: inicia sin notificaciones cuando no hay sesión', async () => {
      storage.delete(SESSION_KEY);

      const { result } =
        await renderNotifications(0);

      expect(
        result.current.auth.isAuthenticated
      ).toBe(false);

      expect(
        result.current.notifications
          .notifications
      ).toEqual([]);

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(0);
    });

  }
);

// ==========================================
// 2. GENERACIÓN AUTOMÁTICA
// 5 PRUEBAS
// ==========================================

describe(
  'NotificationContext - generación automática',
  () => {

    test('NOT-CTX-06: genera un aviso por cada pedido asignado', async () => {
      const { result } =
        await renderNotifications(4);

      const notifications =
        result.current.notifications
          .notifications;

      expect(
        notifications.every(
          item =>
            item.type === 'task_assigned'
        )
      ).toBe(true);

      expect(
        notifications.map(
          item => item.taskId
        )
      ).toEqual(
        expect.arrayContaining(
          MOCK_TASKS.map(task => task.id)
        )
      );
    });

    test('NOT-CTX-07: genera un aviso al iniciar producción', async () => {
      const { result } =
        await renderNotifications(4);

      await act(async () => {
        await result.current.tasks
          .updateStatus(
            '2',
            'production'
          );
      });

      await waitFor(() => {
        expect(
          result.current.notifications
            .notifications
        ).toContainEqual(
          expect.objectContaining({
            taskId: '2',
            type: 'task_started',
            operatorId: OPERATOR_ID,
          })
        );
      });
    });

    test('NOT-CTX-08: genera un aviso al enviar un pedido a revisión', async () => {
      const { result } =
        await renderNotifications(4);

      await act(async () => {
        await result.current.tasks
          .updateStatus(
            '1',
            'review'
          );
      });

      await waitFor(() => {
        expect(
          result.current.notifications
            .notifications
        ).toContainEqual(
          expect.objectContaining({
            taskId: '1',
            type: 'task_review',
          })
        );
      });
    });


    test('NOT-CTX-09: genera un aviso de inspección pendiente', async () => {
      const { result } = await renderNotifications(4);

      await act(async () => {
        await result.current.tasks.submitInspection(
          '3',
          'pending',
          'Producto conforme.'
        );
      });

      await waitFor(() => {
        expect(
          result.current.notifications.notifications
        ).toContainEqual(
          expect.objectContaining({
            taskId: '3',
            type: 'task_review',
            priority: 'normal',
            title: 'Inspección pendiente de autorización',
          })
        );
      });

      expect(
        result.current.tasks.getTask('3')?.status
      ).toBe('review');

      expect(
        result.current.tasks.getInspections('3')[0].result
      ).toBe('pending');
    });



    test('NOT-CTX-10: no genera avisos por decisiones administrativas no autorizadas', async () => {
      const { result } = await renderNotifications(4);

      await act(async () => {
        await expect(
          result.current.tasks.submitInspection(
            '3',
            'rejected',
            'Costura defectuosa.'
          )
        ).rejects.toThrow('Solo el administrador');

        await expect(
          result.current.tasks.submitInspection(
            '3',
            'approved',
            'Producto conforme.'
          )
        ).rejects.toThrow('Solo el administrador');
      });

      expect(
        result.current.notifications.notifications
          .filter(item =>
            item.type === 'quality_rejected' ||
            item.type === 'quality_approved'
          )
      ).toHaveLength(0);

      expect(
        result.current.notifications.summary.total
      ).toBe(4);

      expect(
        result.current.tasks.getTask('3')?.status
      ).toBe('review');

      expect(
        result.current.tasks.getInspections('3')
      ).toHaveLength(0);
    });


  }
);

// ==========================================
// 3. LECTURA Y FILTROS
// 5 PRUEBAS
// ==========================================

describe(
  'NotificationContext - lectura y filtros',
  () => {

    test('NOT-CTX-11: marca una notificación como leída', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const notification =
        result.current.notifications
          .notifications.find(
            item => item.id === id
          );

      expect(notification?.isRead)
        .toBe(true);

      expect(notification?.readAt)
        .not.toBeNull();

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(3);
    });

    test('NOT-CTX-12: marca todas las notificaciones como leídas', async () => {
      const { result } =
        await renderNotifications(4);

      await act(async () => {
        await result.current.notifications
          .markAllAsRead();
      });

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(0);

      expect(
        result.current.notifications
          .notifications.every(
            item => item.isRead
          )
      ).toBe(true);
    });

    test('NOT-CTX-13: filtra las notificaciones sin leer', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const unread =
        result.current.notifications
          .getNotifications('unread');

      expect(unread).toHaveLength(3);

      expect(
        unread.every(
          item => !item.isRead
        )
      ).toBe(true);
    });

    test('NOT-CTX-14: filtra las notificaciones leídas', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const read =
        result.current.notifications
          .getNotifications('read');

      expect(read).toHaveLength(1);

      expect(read[0].id).toBe(id);

      expect(read[0].isRead).toBe(true);
    });

    test('NOT-CTX-15: actualiza las estadísticas de lectura', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      expect(
        result.current.notifications
          .summary
      ).toMatchObject({
        total: 4,
        unread: 3,
        read: 1,
      });

      expect(
        result.current.notifications
          .getNotifications('all')
      ).toHaveLength(4);
    });

  }
);

// ==========================================
// 4. PERSISTENCIA Y DUPLICADOS
// 5 PRUEBAS
// ==========================================

describe(
  'NotificationContext - persistencia',
  () => {

    test('NOT-CTX-16: guarda el estado de lectura en AsyncStorage', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const saved = readNotifications();

      const notification =
        saved.notifications.find(
          item => item.id === id
        );

      expect(notification?.isRead)
        .toBe(true);

      expect(notification?.readAt)
        .not.toBeNull();
    });

    test('NOT-CTX-17: conserva la lectura después de reiniciar los proveedores', async () => {
      const first =
        await renderNotifications(4);

      const id =
        first.result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await first.result.current
          .notifications.markAsRead(id);
      });

      await first.unmount();

      const second =
        await renderNotifications(4);

      expect(
        second.result.current.notifications
          .unreadCount
      ).toBe(3);

      expect(
        second.result.current.notifications
          .notifications.find(
            item => item.id === id
          )?.isRead
      ).toBe(true);
    });

    test('NOT-CTX-18: elimina eventos duplicados durante la restauración', async () => {
      saveEmptyTasks();

      const notification =
        notificationFixture();

      saveNotifications([
        notification,
        notification,
        {
          ...notification,
          id: 'different-id',
        },
      ]);

      const { result } =
        await renderNotifications(1);

      expect(
        result.current.notifications
          .notifications
      ).toHaveLength(1);
    });

    test('NOT-CTX-19: conserva la fecha original de lectura', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const firstReadAt =
        result.current.notifications
          .notifications.find(
            item => item.id === id
          )?.readAt;

      const writesBefore =
        notificationWrites().length;

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      const secondReadAt =
        result.current.notifications
          .notifications.find(
            item => item.id === id
          )?.readAt;

      expect(firstReadAt).not.toBeNull();

      expect(secondReadAt)
        .toBe(firstReadAt);

      expect(
        notificationWrites().length
      ).toBe(writesBefore);
    });

    test('NOT-CTX-20: no duplica avisos al volver a cargar los pedidos', async () => {
      const { result } =
        await renderNotifications(4);

      const originalIds =
        result.current.notifications
          .notifications.map(
            item => item.id
          ).sort();

      await act(async () => {
        await result.current.tasks.reload();
      });

      await waitFor(() => {
        expect(
          result.current.notifications
            .isSaving
        ).toBe(false);

        expect(
          result.current.notifications
            .summary.total
        ).toBe(4);
      });

      const currentIds =
        result.current.notifications
          .notifications.map(
            item => item.id
          ).sort();

      expect(currentIds)
        .toEqual(originalIds);

      expect(new Set(currentIds).size)
        .toBe(4);
    });

  }
);

// ==========================================
// 5. ERRORES Y CONCURRENCIA
// 5 PRUEBAS
// ==========================================

describe(
  'NotificationContext - errores y concurrencia',
  () => {

    test('NOT-CTX-21: controla errores al cargar notificaciones', async () => {
      mockGetItem.mockImplementation(
        async key => {
          if (key === NOTIFICATION_KEY) {
            throw new Error(
              'Storage read error'
            );
          }

          return storage.get(key) ?? null;
        }
      );

      const { result } =
        await renderNotifications(0);

      expect(
        result.current.notifications.error
      ).toBe(
        'No se pudieron cargar las notificaciones. Intenta nuevamente.'
      );

      expect(
        result.current.notifications
          .isLoading
      ).toBe(false);
    });

    test('NOT-CTX-22: controla registros locales corruptos', async () => {
      storage.set(
        NOTIFICATION_KEY,
        '{invalid-json'
      );

      const { result } =
        await renderNotifications(0);

      expect(
        result.current.notifications.error
      ).not.toBe('');

      expect(
        result.current.notifications
          .notifications
      ).toEqual([]);
    });

    test('NOT-CTX-23: impide marcar una notificación ajena', async () => {
      const foreign = notificationFixture({
        operatorId: OTHER_OPERATOR,
        eventId: 'foreign-event',
      });

      saveNotifications([foreign]);

      const { result } =
        await renderNotifications(4);

      await act(async () => {
        await expect(
          result.current.notifications
            .markAsRead(foreign.id)
        ).rejects.toThrow();
      });

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(4);

      expect(
        result.current.notifications
          .notifications.some(
            item => item.id === foreign.id
          )
      ).toBe(false);
    });

    test('NOT-CTX-24: conserva los datos si falla la escritura y permite reintentar', async () => {
      const { result } =
        await renderNotifications(4);

      const id =
        result.current.notifications
          .notifications[0].id;

      const previous =
        storage.get(NOTIFICATION_KEY);

      mockSetItem.mockRejectedValueOnce(
        new Error('Storage write error')
      );

      await act(async () => {
        await expect(
          result.current.notifications
            .markAsRead(id)
        ).rejects.toThrow(
          'No se pudieron guardar las notificaciones.'
        );
      });

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(4);

      expect(
        storage.get(NOTIFICATION_KEY)
      ).toBe(previous);

      expect(
        result.current.notifications.error
      ).toBe(
        'No se pudo marcar la notificación como leída.'
      );

      await act(async () => {
        await result.current.notifications
          .markAsRead(id);
      });

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(3);

      expect(
        result.current.notifications.error
      ).toBe('');

      expect(
        result.current.notifications
          .isSaving
      ).toBe(false);
    });

    test('NOT-CTX-25: procesa operaciones simultáneas sin perder cambios', async () => {
      const { result } =
        await renderNotifications(4);

      const notifications =
        result.current.notifications
          .notifications;

      const firstId =
        notifications[0].id;

      const secondId =
        notifications[1].id;

      await act(async () => {
        await Promise.all([
          result.current.notifications
            .markAsRead(firstId),

          result.current.notifications
            .markAsRead(secondId),
        ]);
      });

      expect(
        result.current.notifications
          .unreadCount
      ).toBe(2);

      const saved = readNotifications();

      expect(
        saved.notifications.filter(
          item => item.isRead
        )
      ).toHaveLength(2);

      expect(
        saved.notifications.find(
          item => item.id === firstId
        )?.isRead
      ).toBe(true);

      expect(
        saved.notifications.find(
          item => item.id === secondId
        )?.isRead
      ).toBe(true);

      expect(
        result.current.notifications
          .isSaving
      ).toBe(false);
    });

  }
);
