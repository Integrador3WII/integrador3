
import {
  describe,
  expect,
  test,
  beforeEach,
  afterEach,
  jest,
} from '@jest/globals';

import {
  createNotification,
  sortNotifications,
  getOperatorNotifications,
  addNotification,
  mergeNotifications,
  createTaskAssignedNotification,
  createTaskHistoryNotification,
  createQualityNotification,
  generateNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  filterNotifications,
  getNotificationSummary,
  getUnreadCount,
  formatNotificationDate,
} from '../../../src/services/notification.service';

import type {
  NotificationInput,
  OperatorNotification,
} from '../../../src/types/notification';

import type {
  Task,
} from '../../../src/types/task';

import type {
  TaskHistory,
} from '../../../src/types/taskHistory';

import type {
  QualityInspection,
} from '../../../src/types/quality';

// ==========================================
// DATOS DE PRUEBA
// ==========================================

const OPERATOR_ID = 'operator-demo-001';
const OTHER_OPERATOR = 'operator-demo-002';

const DATE_1 = '2026-12-01T10:00:00.000Z';
const DATE_2 = '2026-12-02T10:00:00.000Z';
const DATE_3 = '2026-12-03T10:00:00.000Z';

function createInput(
  overrides: Partial<NotificationInput> = {}
): NotificationInput {
  return {
    operatorId: OPERATOR_ID,
    type: 'task_assigned',
    title: 'Tarea asignada',
    message: 'Tienes un nuevo pedido.',
    eventId: 'assignment-1',
    createdAt: DATE_1,
    ...overrides,
  };
}

function notificationFixture(
  overrides: Partial<OperatorNotification> = {}
): OperatorNotification {
  return {
    ...createNotification(createInput()),
    ...overrides,
  };
}

function taskFixture(
  overrides: Partial<Task> = {}
): Task {
  return {
    id: '1',
    code: 'TF-2025-048',
    title: 'Polos corporativos',
    customer: 'Estudio Norte',
    quantity: 50,
    status: 'production',
    priority: 'high',
    garment: 'polo',
    deadline: 'Hoy, 14:00',
    operatorId: OPERATOR_ID,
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
    observation: '',
    createdAt: DATE_2,
    source: 'production',
    ...overrides,
  };
}

function inspectionFixture(
  overrides: Partial<QualityInspection> = {}
): QualityInspection {
  return {
    id: 'inspection-001',
    taskId: '1',
    orderCode: 'TF-2025-048',
    operatorId: OPERATOR_ID,
    operatorName: 'Natalia',
    result: 'approved',
    observation: '',
    evidence: [],
    createdAt: DATE_3,
    ...overrides,
  };
}

let notifications: OperatorNotification[];

beforeEach(() => {
  notifications = [
    notificationFixture({
      id: 'notification-1',
      eventId: 'event-1',
      priority: 'normal',
      createdAt: DATE_1,
    }),

    notificationFixture({
      id: 'notification-2',
      eventId: 'event-2',
      priority: 'important',
      createdAt: DATE_2,
      isRead: true,
      readAt: DATE_3,
    }),

    notificationFixture({
      id: 'notification-3',
      eventId: 'event-3',
      priority: 'urgent',
      createdAt: DATE_3,
    }),

    notificationFixture({
      id: 'notification-4',
      eventId: 'event-4',
      operatorId: OTHER_OPERATOR,
      priority: 'urgent',
      createdAt: DATE_3,
    }),
  ];
});

// ==========================================
// 1. CREACIÓN DE NOTIFICACIONES
// 12 PRUEBAS
// ==========================================

describe('notification.service - creación', () => {

  test('NOT-01: crea una notificación válida', () => {
    const result = createNotification(createInput());

    expect(result.operatorId).toBe(OPERATOR_ID);
    expect(result.type).toBe('task_assigned');
    expect(result.title).toBe('Tarea asignada');
    expect(result.message).toBe('Tienes un nuevo pedido.');
  });

  test('NOT-02: genera un identificador estable', () => {
    const result = createNotification(createInput());

    expect(result.id).toBe(
      `notification-${OPERATOR_ID}-assignment-1`
    );
  });

  test('NOT-03: crea una notificación sin leer', () => {
    const result = createNotification(createInput());

    expect(result.isRead).toBe(false);
    expect(result.readAt).toBeNull();
  });

  test('NOT-04: utiliza prioridad normal por defecto', () => {
    const result = createNotification(createInput());

    expect(result.priority).toBe('normal');
  });

  test('NOT-05: conserva la prioridad proporcionada', () => {
    const result = createNotification(
      createInput({ priority: 'urgent' })
    );

    expect(result.priority).toBe('urgent');
  });

  test('NOT-06: normaliza título y mensaje', () => {
    const result = createNotification(
      createInput({
        title: '  Nueva tarea  ',
        message: '  Pedido disponible  ',
      })
    );

    expect(result.title).toBe('Nueva tarea');
    expect(result.message).toBe('Pedido disponible');
  });

  test('NOT-07: rechaza un operador vacío', () => {
    expect(() =>
      createNotification(
        createInput({ operatorId: ' ' })
      )
    ).toThrow(
      'El operador destinatario es obligatorio.'
    );
  });

  test('NOT-08: rechaza un evento vacío', () => {
    expect(() =>
      createNotification(
        createInput({ eventId: '' })
      )
    ).toThrow(
      'El identificador del evento es obligatorio.'
    );
  });

  test('NOT-09: rechaza un título vacío', () => {
    expect(() =>
      createNotification(
        createInput({ title: ' ' })
      )
    ).toThrow(
      'El título de la notificación es obligatorio.'
    );
  });

  test('NOT-10: rechaza un mensaje vacío', () => {
    expect(() =>
      createNotification(
        createInput({ message: '' })
      )
    ).toThrow(
      'El mensaje de la notificación es obligatorio.'
    );
  });

  test('NOT-11: rechaza una fecha inválida', () => {
    expect(() =>
      createNotification(
        createInput({ createdAt: 'invalid-date' })
      )
    ).toThrow(
      'La fecha de la notificación no es válida.'
    );
  });

  test('NOT-12: genera una fecha cuando no se proporciona', () => {
    const result = createNotification(
      createInput({ createdAt: undefined })
    );

    expect(
      new Date(result.createdAt).toISOString()
    ).toBe(result.createdAt);
  });

});

// ==========================================
// 2. ORDENAMIENTO Y AISLAMIENTO
// 6 PRUEBAS
// ==========================================

describe('notification.service - orden y aislamiento', () => {

  test('NOT-13: ordena desde la fecha más reciente', () => {
    const result = sortNotifications(
      notifications.slice(0, 3)
    );

    expect(result.map(item => item.id)).toEqual([
      'notification-3',
      'notification-2',
      'notification-1',
    ]);
  });

  test('NOT-14: no modifica el arreglo original', () => {
    const original = [...notifications];

    sortNotifications(notifications);

    expect(notifications).toEqual(original);
  });

  test('NOT-15: permite ordenar una lista vacía', () => {
    expect(sortNotifications([])).toEqual([]);
  });

  test('NOT-16: devuelve únicamente avisos propios', () => {
    const result = getOperatorNotifications(
      notifications,
      OPERATOR_ID
    );

    expect(result).toHaveLength(3);

    expect(
      result.every(item =>
        item.operatorId === OPERATOR_ID
      )
    ).toBe(true);
  });

  test('NOT-17: separa las notificaciones de otro operador', () => {
    const result = getOperatorNotifications(
      notifications,
      OTHER_OPERATOR
    );

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('notification-4');
  });

  test('NOT-18: devuelve vacío para un operador inexistente', () => {
    expect(
      getOperatorNotifications(
        notifications,
        'unknown-operator'
      )
    ).toEqual([]);
  });

});

// ==========================================
// 3. DUPLICADOS Y COMBINACIÓN
// 8 PRUEBAS
// ==========================================

describe('notification.service - duplicados', () => {

  test('NOT-19: agrega una notificación nueva', () => {
    const incoming = createNotification(
      createInput({ eventId: 'new-event' })
    );

    const result = addNotification(
      notifications,
      incoming
    );

    expect(result).toHaveLength(5);
    expect(result).toContainEqual(incoming);
  });

  test('NOT-20: evita repetir el mismo evento', () => {
    const result = addNotification(
      notifications,
      notifications[0]
    );

    expect(result).toHaveLength(4);
  });

  test('NOT-21: detecta duplicados aunque cambie el identificador', () => {
    const result = addNotification(
      notifications,
      {
        ...notifications[0],
        id: 'different-id',
      }
    );

    expect(result).toHaveLength(4);
  });

  test('NOT-22: permite el mismo evento para operadores diferentes', () => {
    const incoming = notificationFixture({
      id: 'other-event',
      eventId: 'event-1',
      operatorId: OTHER_OPERATOR,
    });

    const result = addNotification(
      notifications,
      incoming
    );

    expect(result).toHaveLength(5);
  });

  test('NOT-23: conserva el estado de lectura de un evento existente', () => {
    const incoming = {
      ...notifications[1],
      isRead: false,
      readAt: null,
    };

    const result = addNotification(
      notifications,
      incoming
    );

    const existing = result.find(
      item => item.id === 'notification-2'
    );

    expect(existing?.isRead).toBe(true);
    expect(existing?.readAt).toBe(DATE_3);
  });

  test('NOT-24: combina notificaciones nuevas y existentes', () => {
    const incoming = createNotification(
      createInput({ eventId: 'new-event' })
    );

    const result = mergeNotifications(
      notifications,
      [incoming],
      OPERATOR_ID
    );

    expect(result).toHaveLength(4);
    expect(result).toContainEqual(incoming);
  });

  test('NOT-25: descarta notificaciones ajenas al combinar', () => {
    const result = mergeNotifications(
      notifications,
      [notifications[3]],
      OPERATOR_ID
    );

    expect(result).toHaveLength(3);

    expect(
      result.every(item =>
        item.operatorId === OPERATOR_ID
      )
    ).toBe(true);
  });

  test('NOT-26: evita duplicados al combinar eventos repetidos', () => {
    const result = mergeNotifications(
      notifications,
      [
        notifications[0],
        notifications[0],
        notifications[1],
      ],
      OPERATOR_ID
    );

    expect(result).toHaveLength(3);
  });

});

// ==========================================
// 4. ASIGNACIÓN DE TAREAS
// 4 PRUEBAS
// ==========================================

describe('notification.service - tareas asignadas', () => {

  test('NOT-27: genera un aviso de tarea asignada', () => {
    const result = createTaskAssignedNotification(
      taskFixture(),
      DATE_1
    );

    expect(result.type).toBe('task_assigned');
    expect(result.operatorId).toBe(OPERATOR_ID);
    expect(result.taskId).toBe('1');
    expect(result.orderCode).toBe('TF-2025-048');
    expect(result.message).toContain('Polos corporativos');
  });

  test('NOT-28: asigna prioridad importante a tareas de prioridad alta', () => {
    const result = createTaskAssignedNotification(
      taskFixture({ priority: 'high' }),
      DATE_1
    );

    expect(result.priority).toBe('important');
  });

  test('NOT-29: asigna prioridad normal a tareas de prioridad media', () => {
    const result = createTaskAssignedNotification(
      taskFixture({ priority: 'medium' }),
      DATE_1
    );

    expect(result.priority).toBe('normal');
  });

  test('NOT-30: conserva el identificador del evento y la fecha', () => {
    const result = createTaskAssignedNotification(
      taskFixture(),
      DATE_1
    );

    expect(result.eventId).toBe('assignment-1');
    expect(result.createdAt).toBe(DATE_1);
  });

});

// ==========================================
// 5. CAMBIOS DE ESTADO
// 8 PRUEBAS
// ==========================================

describe('notification.service - historial', () => {

  test('NOT-31: genera un aviso al iniciar producción', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture()
    );

    expect(result?.type).toBe('task_started');
    expect(result?.priority).toBe('normal');
  });

  test('NOT-32: genera un aviso al enviar a revisión', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({
        previousStatus: 'production',
        newStatus: 'review',
      })
    );

    expect(result?.type).toBe('task_review');
    expect(result?.priority).toBe('normal');
  });

  test('NOT-33: genera un aviso al finalizar un pedido', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({
        previousStatus: 'review',
        newStatus: 'completed',
      })
    );

    expect(result?.type).toBe('task_completed');
    expect(result?.priority).toBe('important');
  });

  test('NOT-34: ignora un historial de otro pedido', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({ taskId: '999' })
    );

    expect(result).toBeNull();
  });

  test('NOT-35: ignora un historial de otro operador', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({
        operatorId: OTHER_OPERATOR,
      })
    );

    expect(result).toBeNull();
  });

  test('NOT-36: evita duplicar avisos provenientes de calidad', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({ source: 'quality' })
    );

    expect(result).toBeNull();
  });

  test('NOT-37: ignora historiales asociados a una inspección', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({
        inspectionId: 'inspection-001',
      })
    );

    expect(result).toBeNull();
  });

  test('NOT-38: no genera avisos para el estado pendiente', () => {
    const result = createTaskHistoryNotification(
      taskFixture(),
      historyFixture({
        newStatus: 'pending',
      })
    );

    expect(result).toBeNull();
  });

});

// ==========================================
// 6. CONTROL DE CALIDAD
// 5 PRUEBAS
// ==========================================

describe('notification.service - calidad', () => {

  test('NOT-39: genera un aviso de inspección aprobada', () => {
    const result = createQualityNotification(
      inspectionFixture()
    );

    expect(result.type).toBe('quality_approved');
    expect(result.priority).toBe('important');
    expect(result.title).toBe(
      'Control de calidad aprobado'
    );
  });

  test('NOT-40: genera un aviso urgente por rechazo', () => {
    const result = createQualityNotification(
      inspectionFixture({
        result: 'rejected',
        observation: 'Costura defectuosa',
      })
    );

    expect(result.type).toBe('quality_rejected');
    expect(result.priority).toBe('urgent');
    expect(result.title).toBe('Corrección requerida');
  });

  test('NOT-41: incluye el motivo del rechazo', () => {
    const result = createQualityNotification(
      inspectionFixture({
        result: 'rejected',
        observation: '  Costura defectuosa  ',
      })
    );

    expect(result.message).toContain(
      'Motivo: Costura defectuosa'
    );
  });

  test('NOT-42: evita agregar un motivo vacío al mensaje', () => {
    const result = createQualityNotification(
      inspectionFixture({
        result: 'rejected',
        observation: ' ',
      })
    );

    expect(result.message).not.toContain('Motivo:');
  });

  test('NOT-43: conserva los datos de la inspección', () => {
    const result = createQualityNotification(
      inspectionFixture()
    );

    expect(result.eventId).toBe(
      'quality-inspection-001'
    );

    expect(result.taskId).toBe('1');
    expect(result.orderCode).toBe('TF-2025-048');
    expect(result.operatorId).toBe(OPERATOR_ID);
    expect(result.createdAt).toBe(DATE_3);
  });

});

// ==========================================
// 7. GENERACIÓN AUTOMÁTICA
// 7 PRUEBAS
// ==========================================

describe('notification.service - generación automática', () => {

  test('NOT-44: genera notificaciones de tareas propias', () => {
    const result = generateNotifications(
      [
        taskFixture(),
        taskFixture({
          id: '2',
          operatorId: OTHER_OPERATOR,
        }),
      ],
      [],
      [],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(1);
    expect(result[0].taskId).toBe('1');
  });

  test('NOT-45: genera avisos de asignación, historial y calidad', () => {
    const result = generateNotifications(
      [taskFixture()],
      [historyFixture()],
      [inspectionFixture()],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(3);

    expect(result.map(item => item.type)).toEqual([
      'quality_approved',
      'task_started',
      'task_assigned',
    ]);
  });

  test('NOT-46: ignora historiales ajenos', () => {
    const result = generateNotifications(
      [taskFixture()],
      [
        historyFixture({
          operatorId: OTHER_OPERATOR,
        }),
      ],
      [],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(1);
  });

  test('NOT-47: ignora historiales de pedidos inexistentes', () => {
    const result = generateNotifications(
      [taskFixture()],
      [historyFixture({ taskId: '999' })],
      [],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(1);
  });

  test('NOT-48: ignora inspecciones ajenas o sin pedido asignado', () => {
    const result = generateNotifications(
      [taskFixture()],
      [],
      [
        inspectionFixture({
          operatorId: OTHER_OPERATOR,
        }),
        inspectionFixture({
          id: 'inspection-002',
          taskId: '999',
        }),
      ],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(1);
  });

  test('NOT-49: evita duplicar eventos durante la generación', () => {
    const task = taskFixture();
    const history = historyFixture();
    const inspection = inspectionFixture();

    const result = generateNotifications(
      [task, task],
      [history, history],
      [inspection, inspection],
      OPERATOR_ID,
      DATE_1
    );

    expect(result).toHaveLength(3);

    expect(
      new Set(result.map(item => item.eventId)).size
    ).toBe(3);
  });

  test('NOT-50: devuelve vacío cuando no existen actividades', () => {
    expect(
      generateNotifications(
        [],
        [],
        [],
        OPERATOR_ID,
        DATE_1
      )
    ).toEqual([]);
  });

});

// ==========================================
// 8. REGISTRO DE LECTURA
// 7 PRUEBAS
// ==========================================

describe('notification.service - lectura', () => {

  test('NOT-51: marca una notificación propia como leída', () => {
    const result = markNotificationAsRead(
      notifications,
      'notification-1',
      OPERATOR_ID
    );

    const item = result.find(
      notification =>
        notification.id === 'notification-1'
    );

    expect(item?.isRead).toBe(true);
    expect(item?.readAt).not.toBeNull();

    expect(
      Number.isFinite(Date.parse(item?.readAt ?? ''))
    ).toBe(true);
  });

  test('NOT-52: rechaza notificaciones inexistentes', () => {
    expect(() =>
      markNotificationAsRead(
        notifications,
        'unknown-notification',
        OPERATOR_ID
      )
    ).toThrow(
      'Notificación no disponible o no autorizada.'
    );
  });

  test('NOT-53: impide marcar una notificación ajena', () => {
    expect(() =>
      markNotificationAsRead(
        notifications,
        'notification-4',
        OPERATOR_ID
      )
    ).toThrow(
      'Notificación no disponible o no autorizada.'
    );
  });

  test('NOT-54: conserva la fecha de una notificación ya leída', () => {
    const result = markNotificationAsRead(
      notifications,
      'notification-2',
      OPERATOR_ID
    );

    expect(result).toBe(notifications);
    expect(result[1].readAt).toBe(DATE_3);
  });

  test('NOT-55: no modifica las notificaciones originales', () => {
    const result = markNotificationAsRead(
      notifications,
      'notification-1',
      OPERATOR_ID
    );

    expect(notifications[0].isRead).toBe(false);
    expect(result[0].isRead).toBe(true);
    expect(result[2]).toEqual(notifications[2]);
  });

  test('NOT-56: marca todas las notificaciones propias como leídas', () => {
    const result = markAllNotificationsAsRead(
      notifications,
      OPERATOR_ID
    );

    const assigned = result.filter(
      item => item.operatorId === OPERATOR_ID
    );

    expect(
      assigned.every(item => item.isRead)
    ).toBe(true);

    expect(result[1].readAt).toBe(DATE_3);
  });

  test('NOT-57: protege notificaciones ajenas al marcar todas', () => {
    const result = markAllNotificationsAsRead(
      notifications,
      OPERATOR_ID
    );

    expect(result[3].isRead).toBe(false);
    expect(result[3].readAt).toBeNull();
    expect(notifications[0].isRead).toBe(false);
  });

});

// ==========================================
// 9. FILTROS Y ESTADÍSTICAS
// 5 PRUEBAS
// ==========================================

describe('notification.service - filtros y estadísticas', () => {

  test('NOT-58: devuelve todas las notificaciones propias', () => {
    const result = filterNotifications(
      notifications,
      OPERATOR_ID,
      'all'
    );

    expect(result).toHaveLength(3);
  });

  test('NOT-59: filtra notificaciones sin leer', () => {
    const result = filterNotifications(
      notifications,
      OPERATOR_ID,
      'unread'
    );

    expect(result).toHaveLength(2);

    expect(
      result.every(item => !item.isRead)
    ).toBe(true);
  });

  test('NOT-60: filtra notificaciones leídas', () => {
    const result = filterNotifications(
      notifications,
      OPERATOR_ID,
      'read'
    );

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('notification-2');
  });

  test('NOT-61: calcula correctamente las estadísticas', () => {
    const result = getNotificationSummary(
      notifications,
      OPERATOR_ID
    );

    expect(result).toEqual({
      total: 3,
      unread: 2,
      read: 1,
      important: 2,
    });

    expect(
      getUnreadCount(notifications, OPERATOR_ID)
    ).toBe(2);
  });

  test('NOT-62: devuelve estadísticas vacías sin notificaciones', () => {
    expect(
      getNotificationSummary([], OPERATOR_ID)
    ).toEqual({
      total: 0,
      unread: 0,
      read: 0,
      important: 0,
    });

    expect(
      getUnreadCount([], OPERATOR_ID)
    ).toBe(0);
  });

});

// ==========================================
// 10. FORMATO DE FECHAS
// 8 PRUEBAS
// ==========================================

describe('notification.service - fechas relativas', () => {

  const NOW = new Date(
    '2026-12-03T12:00:00.000Z'
  );

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function minutesAgo(minutes: number): string {
    return new Date(
      NOW.getTime() - minutes * 60000
    ).toISOString();
  }

  test('NOT-63: muestra Ahora mismo para eventos recientes', () => {
    expect(
      formatNotificationDate(minutesAgo(0))
    ).toBe('Ahora mismo');
  });

  test('NOT-64: formatea un minuto', () => {
    expect(
      formatNotificationDate(minutesAgo(1))
    ).toBe('Hace 1 minuto');
  });

  test('NOT-65: formatea varios minutos', () => {
    expect(
      formatNotificationDate(minutesAgo(15))
    ).toBe('Hace 15 minutos');
  });

  test('NOT-66: formatea una hora', () => {
    expect(
      formatNotificationDate(minutesAgo(60))
    ).toBe('Hace 1 hora');
  });

  test('NOT-67: formatea varias horas', () => {
    expect(
      formatNotificationDate(minutesAgo(180))
    ).toBe('Hace 3 horas');
  });

  test('NOT-68: formatea uno o varios días', () => {
    expect(
      formatNotificationDate(minutesAgo(1440))
    ).toBe('Hace 1 día');

    expect(
      formatNotificationDate(minutesAgo(4320))
    ).toBe('Hace 3 días');
  });

  test('NOT-69: utiliza el formato local para fechas antiguas', () => {
    const date = minutesAgo(8 * 1440);

    const expected = new Date(date).toLocaleDateString(
      'es-BO',
      {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }
    );

    expect(
      formatNotificationDate(date)
    ).toBe(expected);
  });

  test('NOT-70: controla fechas inválidas', () => {
    expect(
      formatNotificationDate('invalid-date')
    ).toBe('Fecha no disponible');
  });

});
