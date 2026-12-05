
import {
  describe,
  expect,
  test,
  beforeEach,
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
  DEMO_CREDENTIALS,
} from '../../../src/services/auth.service';

import {
  findTaskByQR,
} from '../../../src/services/qr.service';

import {
  verifyEvidenceFiles,
} from '../../../src/services/evidence.service';

import type {
  QualityEvidence,
} from '../../../src/types/quality';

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

const storage = new Map<string, string>();

const OPERATOR_ID = 'operator-demo-001';

const SESSION_KEY =
  '@textilflow/demo-session';

const TASK_KEY =
  `@textilflow/tasks/v1/${OPERATOR_ID}`;

const NOTIFICATION_KEY =
  `@textilflow/notifications/v1/${OPERATOR_ID}`;

const OPERATOR = {
  id: OPERATOR_ID,
  fullName: 'Natalia',
  email: DEMO_CREDENTIALS.email,
  role: 'operator',
  isActive: true,
  initials: 'HA',
};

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

beforeEach(() => {
  jest.resetAllMocks();

  storage.clear();

  storage.set(
    SESSION_KEY,
    JSON.stringify(OPERATOR)
  );

  jest.mocked(
    AsyncStorage.getItem
  ).mockImplementation(
    async key => storage.get(key) ?? null
  );

  jest.mocked(
    AsyncStorage.setItem
  ).mockImplementation(
    async (key, value) => {
      storage.set(key, value);
    }
  );

  jest.mocked(
    AsyncStorage.removeItem
  ).mockImplementation(
    async key => {
      storage.delete(key);
    }
  );

  jest.mocked(
    verifyEvidenceFiles
  ).mockResolvedValue(undefined);
});

async function mount(
  expectedTotal = 4
) {
  const hook = await renderHook(
    () => ({
      auth: useAuth(),
      tasks: useTasks(),
      notifications: useNotifications(),
    }),
    { wrapper: Wrapper }
  );

  await waitFor(() => {
    const current = hook.result.current;

    expect(current.auth.isLoading)
      .toBe(false);

    expect(current.tasks.isLoading)
      .toBe(false);

    expect(current.notifications.isLoading)
      .toBe(false);

    expect(current.notifications.isSaving)
      .toBe(false);

    expect(current.notifications.summary.total)
      .toBe(expectedTotal);
  });

  return hook;
}

type OperatorHook =
  Awaited<ReturnType<typeof mount>>;

async function waitForTotal(
  hook: OperatorHook,
  total: number
) {
  await waitFor(() => {
    expect(
      hook.result.current.notifications
        .summary.total
    ).toBe(total);

    expect(
      hook.result.current.notifications
        .isSaving
    ).toBe(false);
  });
}

async function start(
  hook: OperatorHook
) {
  await act(async () => {
    await hook.result.current.tasks
      .updateStatus('2', 'production');
  });

  await waitForTotal(hook, 5);
}

async function review(
  hook: OperatorHook
) {
  await act(async () => {
    await hook.result.current.tasks
      .updateStatus('2', 'review');
  });

  await waitForTotal(hook, 6);
}

async function submitPending(
  hook: OperatorHook
) {
  await act(async () => {
    await hook.result.current.tasks
      .submitInspection(
        '2',
        'pending',
        'Producto conforme.'
      );
  });

  await waitForTotal(hook, 7);
}

function photo(): QualityEvidence {
  return {
    id: 'integration-photo-001',
    uri: 'file:///quality-evidence/photo.jpg',
    fileName: 'photo.jpg',
    mimeType: 'image/jpeg',
    size: 102400,
    createdAt: new Date().toISOString(),
    source: 'camera',
    storage: 'native',
    width: 800,
    height: 600,
  };
}

describe('Integración completa del operador', () => {

  test('FLOW-01: restaura sesión, pedidos y avisos', async () => {
    const { result } = await mount();

    expect(result.current.auth.isAuthenticated)
      .toBe(true);

    expect(result.current.tasks.tasks)
      .toHaveLength(4);

    expect(result.current.notifications.unreadCount)
      .toBe(4);
  });

  test('FLOW-02: inicia sesión y carga los módulos', async () => {
    storage.delete(SESSION_KEY);

    const hook = await mount(0);

    await act(async () => {
      const response =
        await hook.result.current.auth
          .login(DEMO_CREDENTIALS);

      expect(response.success).toBe(true);
    });

    await waitForTotal(hook, 4);

    expect(hook.result.current.tasks.tasks)
      .toHaveLength(4);
  });

  test('FLOW-03: localiza un pedido autorizado por QR', async () => {
    const { result } = await mount();

    const qr = findTaskByQR(
      'TF-2025-051',
      OPERATOR_ID,
      result.current.tasks.tasks
    );

    expect(qr.success).toBe(true);
  });

  test('FLOW-04: rechaza un QR inexistente', async () => {
    const { result } = await mount();

    const qr = findTaskByQR(
      'TF-2025-999',
      OPERATOR_ID,
      result.current.tasks.tasks
    );

    expect(qr.success).toBe(false);

    expect(result.current.tasks.history)
      .toHaveLength(0);
  });

  test('FLOW-05: inicia producción y genera un aviso', async () => {
    const hook = await mount();

    await start(hook);

    expect(
      hook.result.current.tasks
        .getTask('2')?.status
    ).toBe('production');

    expect(
      hook.result.current.notifications.notifications
    ).toContainEqual(
      expect.objectContaining({
        taskId: '2',
        type: 'task_started',
      })
    );
  });

  test('FLOW-06: envía a revisión y conserva el historial', async () => {
    const hook = await mount();

    await start(hook);
    await review(hook);

    expect(
      hook.result.current.tasks
        .getTask('2')?.status
    ).toBe('review');

    expect(
      hook.result.current.tasks
        .getHistory('2')
    ).toHaveLength(2);
  });

  test('FLOW-07: registra una inspección pendiente', async () => {
    const hook = await mount();

    await start(hook);
    await review(hook);
    await submitPending(hook);

    expect(
      hook.result.current.tasks
        .getTask('2')?.status
    ).toBe('review');

    expect(
      hook.result.current.tasks
        .getInspections('2')
    ).toHaveLength(1);

    expect(
      hook.result.current.tasks
        .getHistory('2')
    ).toHaveLength(3);
  });


  test('FLOW-08: bloquea decisiones administrativas e inspecciones duplicadas', async () => {
    const hook = await mount();

    await start(hook);
    await review(hook);

    await act(async () => {
      await expect(
        hook.result.current.tasks.submitInspection(
          '2',
          'approved',
          'Producto conforme.'
        )
      ).rejects.toThrow('Solo el administrador');

      await expect(
        hook.result.current.tasks.submitInspection(
          '2',
          'rejected',
          'Costura defectuosa.'
        )
      ).rejects.toThrow('Solo el administrador');
    });

    expect(
      hook.result.current.tasks.getTask('2')?.status
    ).toBe('review');

    expect(
      hook.result.current.tasks.getInspections('2')
    ).toHaveLength(0);

    await submitPending(hook);

    await act(async () => {
      await expect(
        hook.result.current.tasks.submitInspection(
          '2',
          'pending',
          'Inspección duplicada.'
        )
      ).rejects.toThrow('pendiente de autorización');
    });

    expect(
      hook.result.current.tasks.getInspections('2')
    ).toHaveLength(1);

    expect(
      hook.result.current.tasks.getTask('2')?.status
    ).toBe('review');

    await waitForTotal(hook, 7);
  });


  test('FLOW-09: registra una inspección con evidencia', async () => {
    const hook = await mount();

    await act(async () => {
      await hook.result.current.tasks
        .submitInspection(
          '3',
          'pending',
          'Producto conforme.',
          [photo()]
        );
    });

    await waitForTotal(hook, 5);

    expect(
      hook.result.current.tasks
        .getInspections('3')[0].evidence
    ).toHaveLength(1);
  });

  test('FLOW-10: no genera avisos por una operación inválida', async () => {
    const hook = await mount();

    await act(async () => {
      await expect(
        hook.result.current.tasks
          .updateStatus('2', 'completed')
      ).rejects.toThrow();
    });

    expect(
      hook.result.current.notifications.summary.total
    ).toBe(4);

    expect(
      hook.result.current.tasks.history
    ).toHaveLength(0);
  });

  test('FLOW-11: conserva el estado cuando falla una escritura', async () => {
    const hook = await mount();

    jest.mocked(
      AsyncStorage.setItem
    ).mockRejectedValueOnce(
      new Error('Storage error')
    );

    await act(async () => {
      await expect(
        hook.result.current.tasks
          .updateStatus('2', 'production')
      ).rejects.toThrow();
    });

    expect(
      hook.result.current.tasks
        .getTask('2')?.status
    ).toBe('pending');

    expect(
      hook.result.current.notifications.summary.total
    ).toBe(4);
  });

  test('FLOW-12: conserva los datos al reiniciar', async () => {
    const first = await mount();

    await start(first);
    await review(first);
    await submitPending(first);

    await act(async () => {
      await first.result.current.notifications
        .markAllAsRead();
    });

    await first.unmount();

    const second = await mount(7);

    expect(
      second.result.current.tasks
        .getTask('2')?.status
    ).toBe('review');

    expect(
      second.result.current.notifications.unreadCount
    ).toBe(0);

    expect(
      second.result.current.tasks
        .getInspections('2')
    ).toHaveLength(1);
  });

  test('FLOW-13: limpia los módulos al cerrar sesión', async () => {
    const hook = await mount();

    await act(async () => {
      await hook.result.current.auth.logout();
    });

    await waitFor(() => {
      expect(
        hook.result.current.auth.isAuthenticated
      ).toBe(false);

      expect(
        hook.result.current.tasks.tasks
      ).toEqual([]);

      expect(
        hook.result.current.notifications.notifications
      ).toEqual([]);
    });

    expect(storage.has(SESSION_KEY))
      .toBe(false);
  });

  test('FLOW-14: recupera datos al iniciar sesión nuevamente', async () => {
    const hook = await mount();

    await start(hook);

    await act(async () => {
      await hook.result.current.auth.logout();
    });

    await waitFor(() => {
      expect(
        hook.result.current.tasks.tasks
      ).toHaveLength(0);
    });

    await act(async () => {
      await hook.result.current.auth
        .login(DEMO_CREDENTIALS);
    });

    await waitForTotal(hook, 5);

    expect(
      hook.result.current.tasks
        .getTask('2')?.status
    ).toBe('production');
  });

  test('FLOW-15: conserva los tres registros de persistencia', async () => {
    const hook = await mount();

    await start(hook);
    await review(hook);
    await submitPending(hook);

    expect(storage.has(SESSION_KEY))
      .toBe(true);

    expect(storage.has(TASK_KEY))
      .toBe(true);

    expect(storage.has(NOTIFICATION_KEY))
      .toBe(true);

    const savedTasks = JSON.parse(
      storage.get(TASK_KEY)!
    );

    const savedNotifications = JSON.parse(
      storage.get(NOTIFICATION_KEY)!
    );

    expect(savedTasks.history)
      .toHaveLength(3);

    expect(savedTasks.inspections)
      .toHaveLength(1);

    expect(savedNotifications.notifications)
      .toHaveLength(7);
  });

});
