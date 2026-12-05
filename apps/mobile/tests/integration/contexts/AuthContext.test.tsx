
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
  DEMO_CREDENTIALS,
} from '../../../src/services/auth.service';

import type {
  Operator,
} from '../../../src/types/auth';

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

const mockGetItem = jest.mocked(
  AsyncStorage.getItem
);

const mockSetItem = jest.mocked(
  AsyncStorage.setItem
);

const mockRemoveItem = jest.mocked(
  AsyncStorage.removeItem
);

// ==========================================
// CONFIGURACIÓN
// ==========================================

const SESSION_KEY =
  '@textilflow/demo-session';

const OPERATOR: Operator = {
  id: 'operator-demo-001',
  fullName: 'Natalia',
  email: DEMO_CREDENTIALS.email,
  role: 'operator',
  isActive: true,
  initials: 'HA',
};

const storage = new Map<string, string>();

function Wrapper({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      {children}
    </AuthProvider>
  );
}

beforeEach(() => {
  jest.resetAllMocks();

  storage.clear();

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

  jest.spyOn(console, 'error')
    .mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

async function renderAuth() {
  const hook = await renderHook(
    () => useAuth(),
    {
      wrapper: Wrapper,
    }
  );

  await waitFor(() => {
    expect(
      hook.result.current.isLoading
    ).toBe(false);
  });

  return hook;
}

function saveSession(
  operator: unknown = OPERATOR
) {
  storage.set(
    SESSION_KEY,
    JSON.stringify(operator)
  );
}

// ==========================================
// 1. INICIALIZACIÓN Y RESTAURACIÓN
// 8 PRUEBAS
// ==========================================

describe('AuthContext - restauración', () => {

  test('AUTH-CTX-01: inicia sin sesión cuando no existen datos', async () => {
    const { result } = await renderAuth();

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-02: consulta la clave correcta de almacenamiento', async () => {
    await renderAuth();

    expect(mockGetItem)
      .toHaveBeenCalledWith(SESSION_KEY);
  });

  test('AUTH-CTX-03: finaliza el estado de carga', async () => {
    const { result } = await renderAuth();

    expect(result.current.isLoading)
      .toBe(false);
  });

  test('AUTH-CTX-04: restaura una sesión válida', async () => {
    saveSession();

    const { result } = await renderAuth();

    expect(result.current.operator)
      .toEqual(OPERATOR);

    expect(result.current.isAuthenticated)
      .toBe(true);
  });

  test('AUTH-CTX-05: rechaza una cuenta inactiva', async () => {
    saveSession({
      ...OPERATOR,
      isActive: false,
    });

    const { result } = await renderAuth();

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isAuthenticated)
      .toBe(false);

    expect(mockRemoveItem)
      .toHaveBeenCalledWith(SESSION_KEY);
  });

  test('AUTH-CTX-06: rechaza una cuenta con rol administrador', async () => {
    saveSession({
      ...OPERATOR,
      role: 'admin',
    });

    const { result } = await renderAuth();

    expect(result.current.operator)
      .toBeNull();

    expect(mockRemoveItem)
      .toHaveBeenCalledWith(SESSION_KEY);
  });

  test('AUTH-CTX-07: rechaza una cuenta con rol cliente', async () => {
    saveSession({
      ...OPERATOR,
      role: 'customer',
    });

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(false);

    expect(storage.has(SESSION_KEY))
      .toBe(false);
  });

  test('AUTH-CTX-08: controla una sesión con JSON corrupto', async () => {
    storage.set(
      SESSION_KEY,
      '{invalid-json'
    );

    const { result } = await renderAuth();

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isLoading)
      .toBe(false);

    expect(console.error)
      .toHaveBeenCalled();
  });

});

// ==========================================
// 2. INICIO DE SESIÓN
// 6 PRUEBAS
// ==========================================

describe('AuthContext - inicio de sesión', () => {

  test('AUTH-CTX-09: autentica con credenciales válidas', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      const response =
        await result.current.login(
          DEMO_CREDENTIALS
        );

      expect(response.success)
        .toBe(true);
    });

    expect(result.current.isAuthenticated)
      .toBe(true);

    expect(result.current.operator?.id)
      .toBe(OPERATOR.id);
  });

  test('AUTH-CTX-10: guarda la sesión en AsyncStorage', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.login(
        DEMO_CREDENTIALS
      );
    });

    expect(mockSetItem)
      .toHaveBeenCalledWith(
        SESSION_KEY,
        expect.any(String)
      );

    const saved = storage.get(SESSION_KEY);

    expect(saved).toBeDefined();

    expect(JSON.parse(saved!))
      .toEqual(result.current.operator);
  });

  test('AUTH-CTX-11: no almacena la contraseña', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.login(
        DEMO_CREDENTIALS
      );
    });

    const saved = storage.get(SESSION_KEY);

    expect(saved).toBeDefined();

    const parsed = JSON.parse(saved!);

    expect(parsed)
      .not.toHaveProperty('password');

    expect(saved)
      .not.toContain(
        DEMO_CREDENTIALS.password
      );
  });

  test('AUTH-CTX-12: rechaza una contraseña incorrecta', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      const response =
        await result.current.login({
          email: DEMO_CREDENTIALS.email,
          password: 'incorrect-password',
        });

      expect(response.success)
        .toBe(false);
    });

    expect(result.current.isAuthenticated)
      .toBe(false);

    expect(mockSetItem)
      .not.toHaveBeenCalled();
  });

  test('AUTH-CTX-13: rechaza un correo incorrecto', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      const response =
        await result.current.login({
          email: 'unknown@example.com',
          password: DEMO_CREDENTIALS.password,
        });

      expect(response.success)
        .toBe(false);
    });

    expect(result.current.operator)
      .toBeNull();

    expect(storage.has(SESSION_KEY))
      .toBe(false);
  });

  test('AUTH-CTX-14: rechaza credenciales vacías', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      const response =
        await result.current.login({
          email: '',
          password: '',
        });

      expect(response.success)
        .toBe(false);

      expect(response.message)
        .toBe('Completa todos los campos.');
    });

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

});

// ==========================================
// 3. CIERRE DE SESIÓN
// 3 PRUEBAS
// ==========================================

describe('AuthContext - cierre de sesión', () => {

  test('AUTH-CTX-15: elimina el operador al cerrar sesión', async () => {
    saveSession();

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(true);

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-16: elimina la sesión almacenada', async () => {
    saveSession();

    const { result } = await renderAuth();

    await act(async () => {
      await result.current.logout();
    });

    expect(mockRemoveItem)
      .toHaveBeenCalledWith(SESSION_KEY);

    expect(storage.has(SESSION_KEY))
      .toBe(false);
  });

  test('AUTH-CTX-17: restaura la sesión después de desmontar el proveedor', async () => {
    const first = await renderAuth();

    await act(async () => {
      await first.result.current.login(
        DEMO_CREDENTIALS
      );
    });

    expect(first.result.current.isAuthenticated)
      .toBe(true);

    await first.unmount();

    const second = await renderAuth();

    expect(second.result.current.isAuthenticated)
      .toBe(true);

    expect(second.result.current.operator?.id)
      .toBe(OPERATOR.id);
  });

});

// ==========================================
// 4. ERRORES DE ALMACENAMIENTO
// 3 PRUEBAS
// ==========================================

describe('AuthContext - errores de persistencia', () => {

  test('AUTH-CTX-18: controla errores al recuperar la sesión', async () => {
    mockGetItem.mockRejectedValueOnce(
      new Error('Storage read error')
    );

    const { result } = await renderAuth();

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isLoading)
      .toBe(false);

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-19: no autentica si falla el guardado de sesión', async () => {
    mockSetItem.mockRejectedValueOnce(
      new Error('Storage write error')
    );

    const { result } = await renderAuth();

    await act(async () => {
      const response =
        await result.current.login(
          DEMO_CREDENTIALS
        );

      expect(response.success)
        .toBe(false);

      expect(response.message)
        .toBe(
          'No se pudo guardar la sesión local.'
        );
    });

    expect(result.current.operator)
      .toBeNull();

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-20: conserva la sesión si falla su eliminación', async () => {
    saveSession();

    const { result } = await renderAuth();

    mockRemoveItem.mockRejectedValueOnce(
      new Error('Storage delete error')
    );

    await act(async () => {
      await expect(
        result.current.logout()
      ).rejects.toThrow(
        'Storage delete error'
      );
    });

    expect(result.current.isAuthenticated)
      .toBe(true);

    expect(result.current.operator)
      .toEqual(OPERATOR);

    expect(storage.has(SESSION_KEY))
      .toBe(true);
  });

});
// ==========================================
// AUTORIZACIÓN ADMINISTRATIVA
// ==========================================

describe('AuthContext - autorización administrativa', () => {

  test('AUTH-CTX-21: bloquea una sesión local antigua', async () => {

    saveSession({
      ...OPERATOR,
      id: 'operator-local-001',
      email: 'carlos@ejemplo.com',
      isActive: true,
    });

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(false);

    expect(result.current.operator)
      .toBeNull();

    expect(storage.has(SESSION_KEY))
      .toBe(false);
  });

  test('AUTH-CTX-22: rechaza identidad diferente con correo demo', async () => {

    saveSession({
      ...OPERATOR,
      id: 'operator-local-002',
    });

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-23: rechaza identificador demo con otro correo', async () => {

    saveSession({
      ...OPERATOR,
      email: 'otro@ejemplo.com',
    });

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(false);
  });

  test('AUTH-CTX-24: conserva acceso a la demostración', async () => {

    saveSession(OPERATOR);

    const { result } = await renderAuth();

    expect(result.current.isAuthenticated)
      .toBe(true);

    expect(result.current.operator)
      .toEqual(OPERATOR);
  });

});
