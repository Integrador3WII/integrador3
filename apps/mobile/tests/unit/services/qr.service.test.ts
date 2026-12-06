
import {
  describe,
  expect,
  test,
  beforeEach,
} from '@jest/globals';

import {
  normalizeQRCode,
  isValidQRCode,
  findTaskByQR,
} from '../../../src/services/qr.service';

import type {
  Task,
} from '../../../src/types/task';

import {
  MOCK_TASKS,
} from '../../../src/mocks/tasks';

// ========================================
// CONFIGURACIÓN DE PRUEBAS
// ========================================

const OPERATOR_ID = 'operator-demo-001';
const OTHER_OPERATOR_ID = 'operator-demo-002';

const INVALID_CODE_MESSAGE =
  'Código de pedido inválido.';

const UNAUTHORIZED_MESSAGE =
  'Pedido no encontrado o no autorizado.';

let tasks: Task[];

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
// 1. NORMALIZACIÓN
// 6 PRUEBAS
// ========================================

describe('qr.service - normalización', () => {

  test.each([
    ['TF-2025-048', 'TF-2025-048'],
    ['ORD-005012', 'ORD-005012'],
    ['tf1:ord:ord-005012', 'ORD-005012'],
    ['tf-2025-048', 'TF-2025-048'],
    ['Tf-2025-048', 'TF-2025-048'],
    ['  TF-2025-048  ', 'TF-2025-048'],
    ['\n\t tf-2025-048 \n', 'TF-2025-048'],
    ['   ', ''],
  ])(
    'Normaliza "%s" correctamente',
    (input, expected) => {
      expect(
        normalizeQRCode(input)
      ).toBe(expected);
    }
  );

});

// ========================================
// 2. FORMATOS VÁLIDOS
// 5 PRUEBAS
// ========================================

describe('qr.service - formatos válidos', () => {

  test.each([
    'TF-2025-048',
    'TF-2025-1234',
    'TF-2025-12345',
    'TF-2025-123456',
    'TF-2026-001',
  ])(
    'Acepta el formato %s',
    (code) => {
      expect(
        isValidQRCode(code)
      ).toBe(true);
    }
  );

});

// ========================================
// 3. FORMATOS INVÁLIDOS
// 14 PRUEBAS
// ========================================

describe('qr.service - formatos inválidos', () => {

  test.each([
    '',
    '   ',
    '123456',
    'XX-2025-048',
    'TF-25-048',
    'TF-20255-048',
    'TF-2025-48',
    'TF-2025-1234567',
    'TF-2025-ABC',
    'TF2025048',
    'TF-2025-048-01',
    'https://example.com/TF-2025-048',
    '{"code":"TF-2025-048"}',
    'TF-2025-048<script>',
  ])(
    'Rechaza el formato "%s"',
    (code) => {
      expect(
        isValidQRCode(code)
      ).toBe(false);
    }
  );

});

// ========================================
// 4. BÚSQUEDA DE PEDIDOS
// 7 PRUEBAS
// ========================================

describe('qr.service - búsqueda de pedidos', () => {

  test('QR-26: encuentra un pedido válido', () => {
    const result = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.id).toBe('1');
      expect(result.task.title).toBe(
        'Polos corporativos'
      );
    }
  });

  test('QR-27: encuentra un pedido con código en minúsculas', () => {
    const result = findTaskByQR(
      'tf-2025-051',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.id).toBe('2');
    }
  });

  test('QR-28: encuentra un pedido con espacios exteriores', () => {
    const result = findTaskByQR(
      '  TF-2025-046  ',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.id).toBe('3');
    }
  });

  test('QR-29: rechaza un pedido inexistente', () => {
    const result = findTaskByQR(
      'TF-2025-999',
      OPERATOR_ID,
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  });

  test('QR-30: rechaza un código vacío', () => {
    const result = findTaskByQR(
      '',
      OPERATOR_ID,
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: INVALID_CODE_MESSAGE,
    });
  });

  test('QR-31: rechaza un código malformado', () => {
    const result = findTaskByQR(
      'PEDIDO-001',
      OPERATOR_ID,
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: INVALID_CODE_MESSAGE,
    });
  });

  test('QR-32: maneja una lista vacía de pedidos', () => {
    const result = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      []
    );

    expect(result).toEqual({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  });

});

// ========================================
// 5. AUTORIZACIÓN
// 7 PRUEBAS
// ========================================

describe('qr.service - autorización', () => {

  test('QR-33: rechaza un operador sin sesión', () => {
    const result = findTaskByQR(
      'TF-2025-048',
      '',
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: 'Debes iniciar sesión.',
    });
  });

  test('QR-34: rechaza un pedido de otro operador', () => {
    const result = findTaskByQR(
      'TF-2025-055',
      OPERATOR_ID,
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  });

  test('QR-35: permite al propietario consultar su pedido', () => {
    const result = findTaskByQR(
      'TF-2025-055',
      OTHER_OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.id).toBe('5');

      expect(result.task.operatorId).toBe(
        OTHER_OPERATOR_ID
      );
    }
  });

  test('QR-36: rechaza un operador inexistente', () => {
    const result = findTaskByQR(
      'TF-2025-048',
      'operator-inexistente',
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  });

  test('QR-37: no revela datos de pedidos ajenos', () => {
    const result = findTaskByQR(
      'TF-2025-055',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(false);
    expect(result).not.toHaveProperty('task');
    expect(result).not.toHaveProperty('customer');
    expect(result).not.toHaveProperty('operatorId');
  });

  test('QR-38: utiliza la misma respuesta para pedidos ajenos e inexistentes', () => {
    const foreign = findTaskByQR(
      'TF-2025-055',
      OPERATOR_ID,
      tasks
    );

    const missing = findTaskByQR(
      'TF-2025-999',
      OPERATOR_ID,
      tasks
    );

    expect(foreign.success).toBe(false);
    expect(missing.success).toBe(false);
    expect(foreign).toEqual(missing);
  });

  test('QR-39: prioriza la validación de sesión', () => {
    const result = findTaskByQR(
      'CODIGO-INVALIDO',
      '',
      tasks
    );

    expect(result).toEqual({
      success: false,
      message: 'Debes iniciar sesión.',
    });
  });

});

// ========================================
// 6. INTEGRIDAD Y ESCANEO REPETIDO
// 6 PRUEBAS
// ========================================

describe('qr.service - integridad de datos', () => {

  test('QR-40: escanear repetidamente devuelve el mismo pedido', () => {
    const first = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      tasks
    );

    const second = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      tasks
    );

    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    expect(first).toEqual(second);
  });

  test('QR-41: escanear no cambia el estado del pedido', () => {
    const result = findTaskByQR(
      'TF-2025-051',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.status).toBe(
        'pending'
      );
    }

    expect(
      tasks.find((task) => task.id === '2')
        ?.status
    ).toBe('pending');
  });

  test('QR-42: no modifica los datos originales', () => {
    const original = tasks.map(
      (task) => ({ ...task })
    );

    const result = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);
    expect(tasks).toEqual(original);
  });

  test('QR-43: un escaneo inválido no modifica los pedidos', () => {
    const original = tasks.map(
      (task) => ({ ...task })
    );

    const result = findTaskByQR(
      'INVALIDO',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(false);
    expect(tasks).toEqual(original);
  });

  test('QR-44: permite consultar un pedido finalizado sin modificarlo', () => {
    const result = findTaskByQR(
      'TF-2025-056',
      OPERATOR_ID,
      tasks
    );

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task.status).toBe(
        'completed'
      );
    }
  });

  test('QR-45: conserva toda la información del pedido', () => {
    const original = tasks.find(
      (task) => task.id === '1'
    );

    const result = findTaskByQR(
      'TF-2025-048',
      OPERATOR_ID,
      tasks
    );

    expect(original).toBeDefined();
    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.task).toEqual(original);
    }
  });

});
