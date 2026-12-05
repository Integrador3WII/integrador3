
import {
  describe,
  expect,
  test,
  beforeEach,
  jest,
} from '@jest/globals';

import {
  canInspectTask,
  getQualityNextStatus,
  validateQualitySubmission,
  inspectTask,
  getTaskInspections,
  getInspectionById,
  getInspectionEvidence,
  getEvidenceTotal,
  getQualitySummary,
  MAX_QUALITY_OBSERVATION,
} from '../../../src/services/quality.service';

import {
  validateEvidenceList,
} from '../../../src/services/evidence.service';

import type {
  Task,
  TaskStatus,
} from '../../../src/types/task';

import type {
  QualityResult,
  QualitySubmission,
  QualityInspection,
  QualityEvidence,
} from '../../../src/types/quality';

import {
  MOCK_TASKS,
} from '../../../src/mocks/tasks';

// ========================================
// AISLAR EL SERVICIO DE EVIDENCIAS
// ========================================

jest.mock(
  '../../../src/services/evidence.service',
  () => ({
    validateEvidenceList: jest.fn(),
  })
);

const mockValidateEvidenceList =
  jest.mocked(validateEvidenceList);

// ========================================
// CONFIGURACIÓN
// ========================================

const OPERATOR_ID = 'operator-demo-001';
const OTHER_OPERATOR_ID = 'operator-demo-002';
const OPERATOR_NAME = 'Natalia';

const CREATED_AT = '2026-12-01T10:00:00.000Z';

let tasks: Task[];
let inspections: QualityInspection[];

function createSubmission(
  overrides: Partial<QualitySubmission> = {}
): QualitySubmission {
  return {
    taskId: '3',
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    result: 'pending',
    observation: '',
    evidence: [],
    ...overrides,
  };
}

function createEvidence(
  id = 'evidence-001'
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

function createInspection(
  overrides: Partial<QualityInspection> = {}
): QualityInspection {
  return {
    id: 'inspection-001',
    taskId: '3',
    orderCode: 'TF-2025-046',
    operatorId: OPERATOR_ID,
    operatorName: OPERATOR_NAME,
    result: 'approved',
    observation: '',
    evidence: [],
    createdAt: CREATED_AT,
    ...overrides,
  };
}

beforeEach(() => {
  mockValidateEvidenceList.mockReset();

  tasks = [
    ...MOCK_TASKS.map((task) => ({
      ...task,
    })),

    {
      ...MOCK_TASKS[2],
      id: '5',
      code: 'TF-2025-055',
      operatorId: OTHER_OPERATOR_ID,
      status: 'review',
    },

    {
      ...MOCK_TASKS[2],
      id: '6',
      code: 'TF-2025-056',
      status: 'completed',
    },
  ];

  inspections = [
    createInspection({
      id: 'inspection-001',
      result: 'approved',
      evidence: [
        createEvidence('evidence-001'),
      ],
      createdAt: '2026-12-01T10:00:00.000Z',
    }),

    createInspection({
      id: 'inspection-002',
      result: 'rejected',
      observation: 'Costura defectuosa',
      evidence: [
        createEvidence('evidence-002'),
        createEvidence('evidence-003'),
      ],
      createdAt: '2026-12-02T10:00:00.000Z',
    }),

    createInspection({
      id: 'inspection-003',
      taskId: '5',
      orderCode: 'TF-2025-055',
      operatorId: OTHER_OPERATOR_ID,
      result: 'approved',
      evidence: [
        createEvidence('evidence-004'),
      ],
    }),

    createInspection({
      id: 'inspection-004',
      taskId: '1',
      orderCode: 'TF-2025-048',
      result: 'approved',
      evidence: [],
    }),
  ];
});

// ========================================
// 1. AUTORIZACIÓN
// 6 PRUEBAS
// ========================================

describe('quality.service - autorización', () => {

  test('QC-01: permite inspeccionar un pedido asignado en revisión', () => {
    expect(
      canInspectTask(tasks[2], OPERATOR_ID)
    ).toBe(true);
  });

  test('QC-02: rechaza un pedido ajeno', () => {
    expect(
      canInspectTask(tasks[4], OPERATOR_ID)
    ).toBe(false);
  });

  test('QC-03: rechaza un pedido pendiente', () => {
    expect(
      canInspectTask(tasks[1], OPERATOR_ID)
    ).toBe(false);
  });

  test('QC-04: rechaza un pedido en producción', () => {
    expect(
      canInspectTask(tasks[0], OPERATOR_ID)
    ).toBe(false);
  });

  test('QC-05: rechaza un pedido finalizado', () => {
    expect(
      canInspectTask(tasks[5], OPERATOR_ID)
    ).toBe(false);
  });

  test('QC-06: rechaza un operador sin identificador', () => {
    expect(
      canInspectTask(tasks[2], '')
    ).toBe(false);
  });

});

// ========================================
// 2. ESTADOS RESULTANTES
// 3 PRUEBAS
// ========================================

describe('quality.service - estados resultantes', () => {

  test('QC-07: una aprobación finaliza el pedido', () => {
    expect(
      getQualityNextStatus('approved')
    ).toBe('completed');
  });

  test('QC-08: un rechazo devuelve el pedido a producción', () => {
    expect(
      getQualityNextStatus('rejected')
    ).toBe('production');
  });

  test('QC-09: rechaza un resultado desconocido', () => {
    expect(() =>
      getQualityNextStatus(
        'invalid' as QualityResult
      )
    ).toThrow(
      'Resultado de inspección inválido.'
    );
  });

});

// ========================================
// 3. VALIDACIÓN DE INSPECCIONES
// 15 PRUEBAS
// ========================================

describe('quality.service - validación', () => {

  test('QC-10: acepta una inspección pendiente sin observaciones', () => {
    expect(
      validateQualitySubmission(
        createSubmission()
      )
    ).toBe('');
  });

  test('QC-11: acepta una inspección pendiente con observaciones', () => {
    expect(
      validateQualitySubmission(
        createSubmission({
          observation: 'Producto correcto',
        })
      )
    ).toBe('Producto correcto');
  });


  test('QC-12: impide rechazar una inspección desde el móvil', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          result: 'rejected',
          observation: 'Costura defectuosa',
        })
      )
    ).toThrow('Solo el administrador');
  });



  test('QC-13: impide aprobar una inspección desde el móvil', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          result: 'approved',
          observation: '',
        })
      )
    ).toThrow('Solo el administrador');
  });



  test('QC-14: normaliza observaciones compuestas por espacios', () => {
    expect(
      validateQualitySubmission(
        createSubmission({
          result: 'pending',
          observation: '     ',
        })
      )
    ).toBe('');
  });


  test('QC-15: normaliza las observaciones', () => {
    expect(
      validateQualitySubmission(
        createSubmission({
          observation: '  Calidad correcta  ',
        })
      )
    ).toBe('Calidad correcta');
  });

  test('QC-16: acepta exactamente 500 caracteres', () => {
    const observation = 'A'.repeat(
      MAX_QUALITY_OBSERVATION
    );

    expect(
      validateQualitySubmission(
        createSubmission({ observation })
      )
    ).toHaveLength(500);
  });

  test('QC-17: rechaza observaciones de 501 caracteres', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          observation: 'A'.repeat(501),
        })
      )
    ).toThrow(
      'La observación no puede superar los 500 caracteres.'
    );
  });

  test('QC-18: rechaza una inspección sin pedido', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          taskId: '',
        })
      )
    ).toThrow(
      'La información de la inspección está incompleta.'
    );
  });

  test('QC-19: rechaza una inspección sin operador', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          operatorId: '',
        })
      )
    ).toThrow(
      'La información de la inspección está incompleta.'
    );
  });

  test('QC-20: rechaza una inspección sin nombre del operador', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          operatorName: '   ',
        })
      )
    ).toThrow(
      'La información de la inspección está incompleta.'
    );
  });


  test('QC-21: rechaza resultados de inspección inválidos', () => {
    expect(() =>
      validateQualitySubmission(
        createSubmission({
          result: 'invalid' as QualityResult,
        })
      )
    ).toThrow('Solo el administrador');
  });


  test('QC-22: acepta evidencias opcionales', () => {
    expect(
      validateQualitySubmission(
        createSubmission({
          evidence: undefined,
        })
      )
    ).toBe('');

    expect(
      mockValidateEvidenceList
    ).toHaveBeenCalledWith([]);
  });

  test('QC-23: envía las evidencias al validador', () => {
    const evidence = [createEvidence()];

    validateQualitySubmission(
      createSubmission({ evidence })
    );

    expect(
      mockValidateEvidenceList
    ).toHaveBeenCalledWith(evidence);
  });

  test('QC-24: propaga errores del validador de evidencias', () => {
    mockValidateEvidenceList
      .mockImplementationOnce(() => {
        throw new Error('Evidencia inválida.');
      });

    expect(() =>
      validateQualitySubmission(
        createSubmission({
          evidence: [createEvidence()],
        })
      )
    ).toThrow('Evidencia inválida.');
  });

});

// ========================================
// 4. REGISTRO DE INSPECCIONES
// 16 PRUEBAS
// ========================================

describe('quality.service - registro', () => {


  test('QC-25: mantiene en revisión un pedido inspeccionado', () => {
    const result = inspectTask(
      tasks,
      createSubmission()
    );

    expect(
      result.tasks.find(
        task => task.id === '3'
      )?.status
    ).toBe('review');

    expect(result.inspection.result)
      .toBe('pending');
  });



  test('QC-26: impide modificar el pedido mediante un rechazo no autorizado', () => {
    const original = tasks.map(task => ({ ...task }));

    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          result: 'rejected',
          observation: 'Corregir costuras',
        })
      )
    ).toThrow('Solo el administrador');

    expect(tasks).toEqual(original);

    expect(
      tasks.find(task => task.id === '3')?.status
    ).toBe('review');
  });


  test('QC-27: rechaza inspecciones de pedidos ajenos', () => {
    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          taskId: '5',
        })
      )
    ).toThrow(
      'Pedido no disponible o no autorizado.'
    );
  });

  test('QC-28: rechaza pedidos inexistentes', () => {
    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          taskId: '999',
        })
      )
    ).toThrow(
      'Pedido no disponible o no autorizado.'
    );
  });

  test('QC-29: rechaza pedidos pendientes', () => {
    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          taskId: '2',
        })
      )
    ).toThrow(
      'Solo puedes inspeccionar pedidos que estén en revisión.'
    );
  });

  test('QC-30: rechaza pedidos en producción', () => {
    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          taskId: '1',
        })
      )
    ).toThrow(
      'Solo puedes inspeccionar pedidos que estén en revisión.'
    );
  });

  test('QC-31: rechaza pedidos finalizados', () => {
    expect(() =>
      inspectTask(
        tasks,
        createSubmission({
          taskId: '6',
        })
      )
    ).toThrow(
      'Solo puedes inspeccionar pedidos que estén en revisión.'
    );
  });

  test('QC-32: registra el identificador de inspección', () => {
    const { inspection } = inspectTask(
      tasks,
      createSubmission()
    );

    expect(inspection.id).toMatch(
      /^quality-3-/
    );
  });

  test('QC-33: registra el pedido y su código', () => {
    const { inspection } = inspectTask(
      tasks,
      createSubmission()
    );

    expect(inspection.taskId).toBe('3');

    expect(inspection.orderCode).toBe(
      'TF-2025-046'
    );
  });

  test('QC-34: registra al operador responsable', () => {
    const { inspection } = inspectTask(
      tasks,
      createSubmission()
    );

    expect(inspection.operatorId).toBe(
      OPERATOR_ID
    );

    expect(inspection.operatorName).toBe(
      OPERATOR_NAME
    );
  });

  test('QC-35: registra una fecha ISO válida', () => {
    const before = Date.now();

    const { inspection } = inspectTask(
      tasks,
      createSubmission()
    );

    const after = Date.now();

    const timestamp = Date.parse(
      inspection.createdAt
    );

    expect(timestamp)
      .toBeGreaterThanOrEqual(before);

    expect(timestamp)
      .toBeLessThanOrEqual(after);

    expect(
      new Date(timestamp).toISOString()
    ).toBe(inspection.createdAt);
  });


  test('QC-36: registra el resultado pendiente y la observación', () => {
    const { inspection } = inspectTask(
      tasks,
      createSubmission({
        result: 'pending',
        observation: '  Corregir tejido  ',
      })
    );

    expect(inspection.result).toBe('pending');

    expect(inspection.observation)
      .toBe('Corregir tejido');
  });


  test('QC-37: registra los metadatos de las evidencias', () => {
    const evidence = [createEvidence()];

    const { inspection } = inspectTask(
      tasks,
      createSubmission({ evidence })
    );

    expect(inspection.evidence)
      .toEqual(evidence);

    expect(inspection.evidence)
      .not.toBe(evidence);

    expect(inspection.evidence[0])
      .not.toBe(evidence[0]);
  });

  test('QC-38: genera el historial vinculado a la inspección', () => {
    const {
      inspection,
      history,
    } = inspectTask(
      tasks,
      createSubmission()
    );

    expect(history).toEqual(
      expect.objectContaining({
        taskId: '3',
        operatorId: OPERATOR_ID,
        operatorName: OPERATOR_NAME,
        previousStatus: 'review',
        newStatus: 'review',
        source: 'quality',
        inspectionId: inspection.id,
        qualityResult: 'pending',
        createdAt: inspection.createdAt,
      })
    );

    expect(history.id).toMatch(
      /^history-3-/
    );
  });


  test('QC-39: registra el historial de inspección pendiente', () => {
    const { inspection, history } = inspectTask(
      tasks,
      createSubmission({
        result: 'pending',
        observation: 'Costura defectuosa',
      })
    );

    expect(history.previousStatus).toBe('review');
    expect(history.newStatus).toBe('review');
    expect(history.qualityResult).toBe('pending');

    expect(history.observation)
      .toBe('Costura defectuosa');

    expect(history.inspectionId)
      .toBe(inspection.id);
  });



  test('QC-40: impide aprobar un pedido después de registrar su inspección', () => {
    const first = inspectTask(
      tasks,
      createSubmission()
    );

    expect(() =>
      inspectTask(
        first.tasks,
        createSubmission({
          result: 'approved',
        })
      )
    ).toThrow('Solo el administrador');

    expect(first.inspection.result)
      .toBe('pending');

    expect(
      first.tasks.find(task => task.id === '3')?.status
    ).toBe('review');
  });


});

// ========================================
// 5. CONSULTA DE INSPECCIONES
// 8 PRUEBAS
// ========================================

describe('quality.service - consultas', () => {

  test('QC-41: obtiene las inspecciones del pedido', () => {
    const result = getTaskInspections(
      inspections,
      '3',
      OPERATOR_ID
    );

    expect(result).toHaveLength(2);
  });

  test('QC-42: ordena las inspecciones de más reciente a más antigua', () => {
    const result = getTaskInspections(
      inspections,
      '3',
      OPERATOR_ID
    );

    expect(result.map((item) => item.id))
      .toEqual([
        'inspection-002',
        'inspection-001',
      ]);
  });

  test('QC-43: excluye inspecciones ajenas', () => {
    expect(
      getTaskInspections(
        inspections,
        '5',
        OPERATOR_ID
      )
    ).toEqual([]);
  });

  test('QC-44: devuelve una lista vacía para pedidos inexistentes', () => {
    expect(
      getTaskInspections(
        inspections,
        '999',
        OPERATOR_ID
      )
    ).toEqual([]);
  });

  test('QC-45: encuentra una inspección autorizada', () => {
    const result = getInspectionById(
      inspections,
      'inspection-001',
      OPERATOR_ID
    );

    expect(result?.id)
      .toBe('inspection-001');
  });

  test('QC-46: no devuelve una inspección ajena', () => {
    expect(
      getInspectionById(
        inspections,
        'inspection-003',
        OPERATOR_ID
      )
    ).toBeUndefined();
  });

  test('QC-47: no encuentra una inspección inexistente', () => {
    expect(
      getInspectionById(
        inspections,
        'inexistente',
        OPERATOR_ID
      )
    ).toBeUndefined();
  });

  test('QC-48: consultar el historial no modifica el orden original', () => {
    const original = inspections.map(
      (item) => item.id
    );

    getTaskInspections(
      inspections,
      '3',
      OPERATOR_ID
    );

    expect(
      inspections.map((item) => item.id)
    ).toEqual(original);
  });

});

// ========================================
// 6. CONSULTA DE EVIDENCIAS
// 6 PRUEBAS
// ========================================

describe('quality.service - evidencias', () => {

  test('QC-49: obtiene las evidencias autorizadas', () => {
    const result = getInspectionEvidence(
      inspections,
      'inspection-002',
      OPERATOR_ID
    );

    expect(result).toHaveLength(2);
  });

  test('QC-50: rechaza evidencias de inspecciones ajenas', () => {
    expect(() =>
      getInspectionEvidence(
        inspections,
        'inspection-003',
        OPERATOR_ID
      )
    ).toThrow(
      'Inspección no disponible o no autorizada.'
    );
  });

  test('QC-51: rechaza evidencias de inspecciones inexistentes', () => {
    expect(() =>
      getInspectionEvidence(
        inspections,
        'inexistente',
        OPERATOR_ID
      )
    ).toThrow(
      'Inspección no disponible o no autorizada.'
    );
  });

  test('QC-52: devuelve una lista vacía si no existen fotografías', () => {
    expect(
      getInspectionEvidence(
        inspections,
        'inspection-004',
        OPERATOR_ID
      )
    ).toEqual([]);
  });

  test('QC-53: devuelve copias independientes de las evidencias', () => {
    const result = getInspectionEvidence(
      inspections,
      'inspection-001',
      OPERATOR_ID
    );

    expect(result)
      .toEqual(inspections[0].evidence);

    expect(result)
      .not.toBe(inspections[0].evidence);

    expect(result[0])
      .not.toBe(inspections[0].evidence[0]);

    result[0].fileName = 'modificado.jpg';

    expect(
      inspections[0].evidence[0].fileName
    ).toBe('evidence-001.jpg');
  });

  test('QC-54: contabiliza solamente evidencias del operador', () => {
    expect(
      getEvidenceTotal(
        inspections,
        OPERATOR_ID
      )
    ).toBe(3);

    expect(
      getEvidenceTotal(
        inspections,
        OTHER_OPERATOR_ID
      )
    ).toBe(1);
  });

});

// ========================================
// 7. ESTADÍSTICAS DE CALIDAD
// 4 PRUEBAS
// ========================================

describe('quality.service - estadísticas', () => {

  test('QC-55: calcula correctamente el resumen del operador', () => {
    expect(
      getQualitySummary(
        inspections,
        OPERATOR_ID
      )
    ).toEqual({
      total: 3,
      approved: 2,
      rejected: 1,
      pending: 0,
      totalEvidence: 3,
      inspectionsWithEvidence: 2,
      approvalRate: 67,
    });
  });

  test('QC-56: calcula el resumen de otro operador', () => {
    expect(
      getQualitySummary(
        inspections,
        OTHER_OPERATOR_ID
      )
    ).toEqual({
      total: 1,
      approved: 1,
      rejected: 0,
      pending: 0,
      totalEvidence: 1,
      inspectionsWithEvidence: 1,
      approvalRate: 100,
    });
  });

  test('QC-57: maneja una lista vacía sin dividir entre cero', () => {
    expect(
      getQualitySummary([], OPERATOR_ID)
    ).toEqual({
      total: 0,
      approved: 0,
      rejected: 0,
      pending: 0,
      totalEvidence: 0,
      inspectionsWithEvidence: 0,
      approvalRate: 0,
    });
  });

  test('QC-58: calcula una tasa de aprobación de cero', () => {
    const rejected = [
      createInspection({
        result: 'rejected',
        observation: 'Defecto detectado',
      }),
    ];

    const result = getQualitySummary(
      rejected,
      OPERATOR_ID
    );

    expect(result.total).toBe(1);
    expect(result.approved).toBe(0);
    expect(result.rejected).toBe(1);
    expect(result.approvalRate).toBe(0);
  });

});

// ========================================
// 8. INTEGRIDAD DE DATOS
// 2 PRUEBAS
// ========================================

describe('quality.service - integridad', () => {

  test('QC-59: no modifica los pedidos originales', () => {
    const original = tasks.map(
      (task) => ({ ...task })
    );

    const result = inspectTask(
      tasks,
      createSubmission()
    );

    expect(tasks).toEqual(original);

    expect(result.tasks).not.toBe(tasks);

    expect(
      result.tasks.filter(
        (task) => task.id !== '3'
      )
    ).toEqual(
      original.filter(
        (task) => task.id !== '3'
      )
    );
  });


  test('QC-60: permite registrar una inspección después del reprocesamiento', () => {
    // Estado de revisión recibido después
    // de un reprocesamiento autorizado.
    const reprocessed = tasks.map(
      (task): Task =>
        task.id === '3'
          ? {
              ...task,
              status: 'review' as TaskStatus,
            }
          : task
    );

    const previous = createInspection({
      result: 'rejected',
      observation: 'Corregir costuras',
    });

    const next = inspectTask(
      reprocessed,
      createSubmission({
        result: 'pending',
        observation: 'Defectos corregidos',
      })
    );

    expect(
      next.tasks.find(task => task.id === '3')?.status
    ).toBe('review');

    expect(previous.result).toBe('rejected');
    expect(next.inspection.result).toBe('pending');
  });


});


describe('quality.service - autorización pendiente', () => {

  test('QC-61: una inspección pendiente mantiene el pedido en revisión', () => {
    expect(
      getQualityNextStatus('pending')
    ).toBe('review');
  });

  test('QC-62: contabiliza las inspecciones pendientes', () => {
    const summary = getQualitySummary([
      ...inspections,
      createInspection({
        id: 'pending-001',
        result: 'pending',
      }),
    ], OPERATOR_ID);

    expect(summary.total).toBe(4);
    expect(summary.pending).toBe(1);
    expect(summary.approved).toBe(2);
    expect(summary.rejected).toBe(1);
  });

  test('QC-63: excluye pendientes de la tasa de aprobación', () => {
    const summary = getQualitySummary([
      ...inspections,
      createInspection({
        id: 'pending-002',
        result: 'pending',
      }),
    ], OPERATOR_ID);

    expect(summary.approvalRate).toBe(67);
  });

  test('QC-64: maneja inspecciones pendientes sin decisiones resueltas', () => {
    const summary = getQualitySummary([
      createInspection({
        result: 'pending',
      }),
    ], OPERATOR_ID);

    expect(summary.total).toBe(1);
    expect(summary.pending).toBe(1);
    expect(summary.approved).toBe(0);
    expect(summary.rejected).toBe(0);
    expect(summary.approvalRate).toBe(0);
  });

  test('QC-65: excluye inspecciones pendientes de otros operadores', () => {
    const summary = getQualitySummary([
      createInspection({
        result: 'pending',
        operatorId: OTHER_OPERATOR_ID,
      }),
    ], OPERATOR_ID);

    expect(summary.total).toBe(0);
    expect(summary.pending).toBe(0);
  });

});
