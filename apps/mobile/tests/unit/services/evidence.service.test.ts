
import {
  describe,
  expect,
  test,
  beforeEach,
  jest,
} from '@jest/globals';

import { Platform } from 'react-native';

import * as Crypto from 'expo-crypto';

import type {
  ImagePickerAsset,
} from 'expo-image-picker';

import type {
  QualityEvidence,
  QualityEvidenceSource,
} from '../../../src/types/quality';

import {
  MAX_EVIDENCE_FILES,
  MAX_EVIDENCE_SIZE,
  validateEvidenceCount,
  formatEvidenceSize,
  createEvidence,
  validateEvidenceList,
  verifyEvidenceFiles,
  getEvidencePreview,
  releaseEvidencePreview,
  removeEvidence,
} from '../../../src/services/evidence.service';

import {
  saveEvidenceFile,
  getEvidenceFileSize,
  readEvidenceHeader,
  resolveEvidenceUri,
  deleteEvidenceFile,
  releaseEvidenceUri,
} from '../../../src/services/evidenceStorage';

// ========================================
// SIMULACIONES DE DEPENDENCIAS
// ========================================

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(),
}));

jest.mock(
  '../../../src/services/evidenceStorage',
  () => ({
    saveEvidenceFile: jest.fn(),
    getEvidenceFileSize: jest.fn(),
    readEvidenceHeader: jest.fn(),
    resolveEvidenceUri: jest.fn(),
    deleteEvidenceFile: jest.fn(),
    releaseEvidenceUri: jest.fn(),
  })
);

const mockUUID =
  jest.mocked(Crypto.randomUUID);

const mockSave =
  jest.mocked(saveEvidenceFile);

const mockSize =
  jest.mocked(getEvidenceFileSize);

const mockHeader =
  jest.mocked(readEvidenceHeader);

const mockResolve =
  jest.mocked(resolveEvidenceUri);

const mockDelete =
  jest.mocked(deleteEvidenceFile);

const mockRelease =
  jest.mocked(releaseEvidenceUri);

// ========================================
// DATOS DE PRUEBA
// ========================================

const UUID =
  '12345678-1234-4234-8234-123456789abc';

const SOURCE_URI =
  'file:///temporary/photo.jpg';

const SAVED_URI =
  'file:///quality-evidence/photo.jpg';

const FILE_SIZE = 102400;

const JPEG_HEADER = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0,
  0x00, 0x10, 0x4a, 0x46,
]);

const PNG_HEADER = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
]);

const INVALID_HEADER = new Uint8Array([
  0x00, 0x01, 0x02, 0x03,
]);

const CURRENT_STORAGE =
  Platform.OS === 'web'
    ? 'web'
    : 'native';

function createAsset(
  overrides: Partial<ImagePickerAsset> = {}
): ImagePickerAsset {
  return {
    uri: SOURCE_URI,
    width: 800,
    height: 600,
    type: 'image',
    fileName: 'photo.jpg',
    fileSize: FILE_SIZE,
    mimeType: 'image/jpeg',
    ...overrides,
  };
}

function evidenceFixture(
  overrides: Partial<QualityEvidence> = {}
): QualityEvidence {
  return {
    id: UUID,
    uri: SAVED_URI,
    fileName: `evidence-${UUID}.jpg`,
    mimeType: 'image/jpeg',
    size: FILE_SIZE,
    createdAt: '2026-12-01T10:00:00.000Z',
    source: 'camera',
    storage: CURRENT_STORAGE,
    width: 800,
    height: 600,
    ...overrides,
  };
}

function createEvidenceList(
  count: number
): QualityEvidence[] {
  return Array.from(
    { length: count },
    (_, index) =>
      evidenceFixture({
        id: `evidence-${index}`,
        uri: `file:///evidence-${index}.jpg`,
        fileName: `evidence-${index}.jpg`,
      })
  );
}

beforeEach(() => {
  jest.resetAllMocks();

  mockUUID.mockReturnValue(UUID);

  mockSize.mockResolvedValue(FILE_SIZE);

  mockHeader.mockResolvedValue(
    JPEG_HEADER
  );

  mockSave.mockResolvedValue(
    SAVED_URI
  );

  mockResolve.mockResolvedValue(
    SAVED_URI
  );

  mockDelete.mockResolvedValue(
    undefined
  );
});

// ========================================
// 1. CONFIGURACIÓN
// 2 PRUEBAS
// ========================================

describe('evidence.service - configuración', () => {

  test('EV-01: permite máximo cinco fotografías', () => {
    expect(MAX_EVIDENCE_FILES).toBe(5);
  });

  test('EV-02: establece un máximo de 5 MiB', () => {
    expect(MAX_EVIDENCE_SIZE)
      .toBe(5 * 1024 * 1024);
  });

});

// ========================================
// 2. CANTIDAD DE EVIDENCIAS
// 10 PRUEBAS
// ========================================

describe('evidence.service - cantidad', () => {

  test('EV-03: permite agregar la primera fotografía', () => {
    expect(() =>
      validateEvidenceCount(0)
    ).not.toThrow();
  });

  test('EV-04: permite completar cinco fotografías', () => {
    expect(() =>
      validateEvidenceCount(4, 1)
    ).not.toThrow();
  });

  test('EV-05: permite agregar cinco fotografías juntas', () => {
    expect(() =>
      validateEvidenceCount(0, 5)
    ).not.toThrow();
  });

  test('EV-06: rechaza una sexta fotografía', () => {
    expect(() =>
      validateEvidenceCount(5, 1)
    ).toThrow(
      'Solo puedes adjuntar 5 fotografías por inspección.'
    );
  });

  test('EV-07: rechaza seis fotografías simultáneas', () => {
    expect(() =>
      validateEvidenceCount(0, 6)
    ).toThrow(
      'Solo puedes adjuntar 5 fotografías por inspección.'
    );
  });

  test('EV-08: rechaza cantidades actuales negativas', () => {
    expect(() =>
      validateEvidenceCount(-1, 1)
    ).toThrow(
      'Cantidad de evidencias inválida.'
    );
  });

  test('EV-09: rechaza cantidades nuevas negativas', () => {
    expect(() =>
      validateEvidenceCount(0, -1)
    ).toThrow(
      'Cantidad de evidencias inválida.'
    );
  });

  test('EV-10: rechaza cantidades decimales', () => {
    expect(() =>
      validateEvidenceCount(1.5, 1)
    ).toThrow(
      'Cantidad de evidencias inválida.'
    );
  });

  test('EV-11: rechaza cantidades no numéricas', () => {
    expect(() =>
      validateEvidenceCount(NaN, 1)
    ).toThrow(
      'Cantidad de evidencias inválida.'
    );
  });

  test('EV-12: permite mantener cinco fotografías sin agregar nuevas', () => {
    expect(() =>
      validateEvidenceCount(5, 0)
    ).not.toThrow();
  });

});

// ========================================
// 3. FORMATEO DE TAMAÑOS
// 8 PRUEBAS
// ========================================

describe('evidence.service - tamaños', () => {

  test.each([
    [0, '0 KB'],
    [-100, '0 KB'],
    [NaN, '0 KB'],
    [Infinity, '0 KB'],
    [512, '512 B'],
    [1024, '1.0 KB'],
    [1536, '1.5 KB'],
    [5 * 1024 * 1024, '5.00 MB'],
  ])(
    'Formatea %s bytes como %s',
    (bytes, expected) => {
      expect(
        formatEvidenceSize(bytes)
      ).toBe(expected);
    }
  );

});

// ========================================
// 4. CREACIÓN DE EVIDENCIAS
// 16 PRUEBAS
// ========================================

describe('evidence.service - creación', () => {

  test('EV-21: crea una evidencia JPEG válida', async () => {
    const result = await createEvidence(
      createAsset(),
      'camera'
    );

    expect(result).toEqual(
      expect.objectContaining({
        id: UUID,
        uri: SAVED_URI,
        mimeType: 'image/jpeg',
        size: FILE_SIZE,
        source: 'camera',
        storage: CURRENT_STORAGE,
        width: 800,
        height: 600,
      })
    );
  });

  test('EV-22: crea una evidencia PNG válida', async () => {
    mockHeader.mockResolvedValue(
      PNG_HEADER
    );

    const result = await createEvidence(
      createAsset({
        mimeType: 'image/png',
        fileName: 'photo.png',
      }),
      'gallery'
    );

    expect(result.mimeType)
      .toBe('image/png');

    expect(result.fileName)
      .toBe(`evidence-${UUID}.png`);

    expect(result.source)
      .toBe('gallery');
  });

  test('EV-23: detecta el formato real independientemente del nombre', async () => {
    mockHeader.mockResolvedValue(
      PNG_HEADER
    );

    const result = await createEvidence(
      createAsset({
        mimeType: 'image/jpeg',
        fileName: 'incorrect.jpg',
      }),
      'camera'
    );

    expect(result.mimeType)
      .toBe('image/png');

    expect(result.fileName)
      .toMatch(/\.png$/);
  });

  test('EV-24: rechaza fotografías sin URI', async () => {
    await expect(
      createEvidence(
        createAsset({ uri: '' }),
        'camera'
      )
    ).rejects.toThrow(
      'No se recibió ninguna fotografía.'
    );
  });

  test('EV-25: rechaza un origen inválido', async () => {
    await expect(
      createEvidence(
        createAsset(),
        'invalid' as QualityEvidenceSource
      )
    ).rejects.toThrow(
      'Origen de fotografía inválido.'
    );
  });

  test('EV-26: rechaza archivos de video', async () => {
    await expect(
      createEvidence(
        createAsset({ type: 'video' }),
        'gallery'
      )
    ).rejects.toThrow(
      'Solo se permiten fotografías.'
    );
  });

  test('EV-27: rechaza fotografías vacías', async () => {
    mockSize.mockResolvedValue(0);

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'La fotografía está vacía o es inválida.'
    );

    expect(mockSave)
      .not.toHaveBeenCalled();
  });

  test('EV-28: rechaza fotografías demasiado grandes', async () => {
    mockSize.mockResolvedValue(
      MAX_EVIDENCE_SIZE + 1
    );

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'La fotografía no puede superar los 5 MiB.'
    );
  });

  test('EV-29: acepta exactamente 5 MiB', async () => {
    mockSize.mockResolvedValue(
      MAX_EVIDENCE_SIZE
    );

    const result = await createEvidence(
      createAsset(),
      'camera'
    );

    expect(result.size)
      .toBe(MAX_EVIDENCE_SIZE);
  });

  test('EV-30: rechaza contenido incompatible con JPEG y PNG', async () => {
    mockHeader.mockResolvedValue(
      INVALID_HEADER
    );

    await expect(
      createEvidence(
        createAsset(),
        'gallery'
      )
    ).rejects.toThrow(
      'Formato no permitido. Utiliza imágenes JPEG o PNG.'
    );

    expect(mockSave)
      .not.toHaveBeenCalled();
  });

  test('EV-31: genera un nombre de archivo mediante UUID', async () => {
    const result = await createEvidence(
      createAsset(),
      'camera'
    );

    expect(mockUUID)
      .toHaveBeenCalledTimes(1);

    expect(result.fileName)
      .toBe(`evidence-${UUID}.jpg`);

    expect(mockSave)
      .toHaveBeenCalledWith(
        SOURCE_URI,
        `evidence-${UUID}.jpg`
      );
  });

  test('EV-32: registra una fecha ISO válida', async () => {
    const result = await createEvidence(
      createAsset(),
      'camera'
    );

    expect(
      new Date(
        result.createdAt
      ).toISOString()
    ).toBe(result.createdAt);
  });

  test('EV-33: propaga errores de lectura del archivo', async () => {
    mockSize.mockRejectedValueOnce(
      new Error('Archivo inexistente.')
    );

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'Archivo inexistente.'
    );

    expect(mockSave)
      .not.toHaveBeenCalled();
  });

  test('EV-34: propaga errores de almacenamiento', async () => {
    mockSave.mockRejectedValueOnce(
      new Error('No se pudo guardar.')
    );

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'No se pudo guardar.'
    );
  });

  test('EV-35: elimina una fotografía guardada parcialmente', async () => {
    mockSize
      .mockResolvedValueOnce(FILE_SIZE)
      .mockResolvedValueOnce(FILE_SIZE - 1);

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'La fotografía no se guardó completamente.'
    );

    expect(mockDelete)
      .toHaveBeenCalledWith(SAVED_URI);
  });

  test('EV-36: elimina una fotografía guardada con tamaño inválido', async () => {
    mockSize
      .mockResolvedValueOnce(FILE_SIZE)
      .mockResolvedValueOnce(0);

    await expect(
      createEvidence(
        createAsset(),
        'camera'
      )
    ).rejects.toThrow(
      'La fotografía está vacía o es inválida.'
    );

    expect(mockDelete)
      .toHaveBeenCalledWith(SAVED_URI);
  });

});

// ========================================
// 5. VALIDACIÓN DE METADATOS
// 12 PRUEBAS
// ========================================

describe('evidence.service - metadatos', () => {

  test('EV-37: acepta una lista vacía', () => {
    expect(() =>
      validateEvidenceList([])
    ).not.toThrow();
  });

  test('EV-38: acepta cinco evidencias válidas', () => {
    expect(() =>
      validateEvidenceList(
        createEvidenceList(5)
      )
    ).not.toThrow();
  });

  test('EV-39: rechaza seis evidencias', () => {
    expect(() =>
      validateEvidenceList(
        createEvidenceList(6)
      )
    ).toThrow(
      'Solo puedes adjuntar 5 fotografías por inspección.'
    );
  });

  test('EV-40: rechaza una lista inválida', () => {
    expect(() =>
      validateEvidenceList(
        null as unknown as QualityEvidence[]
      )
    ).toThrow(
      'Lista de evidencias inválida.'
    );
  });

  test('EV-41: rechaza evidencias sin identificador', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({ id: '' }),
      ])
    ).toThrow(
      'Existe una evidencia incompleta.'
    );
  });

  test('EV-42: rechaza evidencias sin URI', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({ uri: '' }),
      ])
    ).toThrow(
      'Existe una evidencia incompleta.'
    );
  });

  test('EV-43: rechaza evidencias sin nombre', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({
          fileName: '   ',
        }),
      ])
    ).toThrow(
      'Existe una evidencia incompleta.'
    );
  });

  test('EV-44: rechaza identificadores duplicados', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture(),
        evidenceFixture({
          uri: 'file:///different.jpg',
        }),
      ])
    ).toThrow(
      'No se permiten evidencias duplicadas.'
    );
  });

  test('EV-45: rechaza URI duplicadas', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture(),
        evidenceFixture({
          id: 'different-id',
        }),
      ])
    ).toThrow(
      'No se permiten evidencias duplicadas.'
    );
  });

  test('EV-46: rechaza formatos no permitidos', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({
          mimeType: 'image/gif',
        }),
      ])
    ).toThrow(
      'Existe una fotografía con formato inválido.'
    );
  });

  test('EV-47: rechaza tamaños superiores al máximo', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({
          size: MAX_EVIDENCE_SIZE + 1,
        }),
      ])
    ).toThrow(
      'La fotografía no puede superar los 5 MiB.'
    );
  });

  test('EV-48: rechaza almacenamiento remoto en el modo local actual', () => {
    expect(() =>
      validateEvidenceList([
        evidenceFixture({
          storage: 'remote',
        }),
      ])
    ).toThrow(
      'Almacenamiento de evidencia inválido.'
    );
  });

});

// ========================================
// 6. VERIFICACIÓN DE ARCHIVOS
// 8 PRUEBAS
// ========================================

describe('evidence.service - verificación', () => {

  test('EV-49: verifica una evidencia JPEG válida', async () => {
    await expect(
      verifyEvidenceFiles([
        evidenceFixture(),
      ])
    ).resolves.toBeUndefined();

    expect(mockSize)
      .toHaveBeenCalledWith(SAVED_URI);

    expect(mockHeader)
      .toHaveBeenCalledWith(SAVED_URI);
  });

  test('EV-50: verifica una evidencia PNG válida', async () => {
    mockHeader.mockResolvedValue(
      PNG_HEADER
    );

    await expect(
      verifyEvidenceFiles([
        evidenceFixture({
          mimeType: 'image/png',
          fileName: 'photo.png',
        }),
      ])
    ).resolves.toBeUndefined();
  });

  test('EV-51: rechaza evidencias de otra plataforma', async () => {
    const otherStorage =
      CURRENT_STORAGE === 'web'
        ? 'native'
        : 'web';

    await expect(
      verifyEvidenceFiles([
        evidenceFixture({
          storage: otherStorage,
        }),
      ])
    ).rejects.toThrow(
      'La evidencia pertenece a otra plataforma.'
    );

    expect(mockSize)
      .not.toHaveBeenCalled();
  });

  test('EV-52: rechaza archivos cuyo tamaño cambió', async () => {
    mockSize.mockResolvedValue(
      FILE_SIZE + 1
    );

    await expect(
      verifyEvidenceFiles([
        evidenceFixture(),
      ])
    ).rejects.toThrow(
      'El tamaño de una evidencia no coincide.'
    );
  });

  test('EV-53: rechaza archivos cuyo formato cambió', async () => {
    mockHeader.mockResolvedValue(
      PNG_HEADER
    );

    await expect(
      verifyEvidenceFiles([
        evidenceFixture(),
      ])
    ).rejects.toThrow(
      'El formato de una evidencia no coincide.'
    );
  });

  test('EV-54: rechaza archivos inexistentes', async () => {
    mockSize.mockRejectedValueOnce(
      new Error('Archivo inexistente.')
    );

    await expect(
      verifyEvidenceFiles([
        evidenceFixture(),
      ])
    ).rejects.toThrow(
      'Archivo inexistente.'
    );
  });

  test('EV-55: acepta una inspección sin fotografías', async () => {
    await expect(
      verifyEvidenceFiles([])
    ).resolves.toBeUndefined();

    expect(mockSize)
      .not.toHaveBeenCalled();

    expect(mockHeader)
      .not.toHaveBeenCalled();
  });

  test('EV-56: verifica todas las fotografías de la inspección', async () => {
    const evidence =
      createEvidenceList(5);

    await expect(
      verifyEvidenceFiles(evidence)
    ).resolves.toBeUndefined();

    expect(mockSize)
      .toHaveBeenCalledTimes(5);

    expect(mockHeader)
      .toHaveBeenCalledTimes(5);
  });

});

// ========================================
// 7. VISTA PREVIA Y ELIMINACIÓN
// 4 PRUEBAS
// ========================================

describe('evidence.service - operaciones', () => {

  test('EV-57: obtiene la URI de vista previa', async () => {
    const evidence =
      evidenceFixture();

    const result =
      await getEvidencePreview(evidence);

    expect(result).toBe(SAVED_URI);

    expect(mockResolve)
      .toHaveBeenCalledWith(evidence);
  });

  test('EV-58: libera la URI de vista previa', () => {
    releaseEvidencePreview(SAVED_URI);

    expect(mockRelease)
      .toHaveBeenCalledWith(SAVED_URI);
  });

  test('EV-59: elimina una evidencia mediante su URI', async () => {
    await removeEvidence(
      evidenceFixture()
    );

    expect(mockDelete)
      .toHaveBeenCalledWith(SAVED_URI);
  });

  test('EV-60: propaga errores al eliminar una evidencia', async () => {
    mockDelete.mockRejectedValueOnce(
      new Error('No se pudo eliminar.')
    );

    await expect(
      removeEvidence(
        evidenceFixture()
      )
    ).rejects.toThrow(
      'No se pudo eliminar.'
    );
  });

});
