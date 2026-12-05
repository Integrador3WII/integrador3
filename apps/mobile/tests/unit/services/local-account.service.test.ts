
import {
  describe,
  expect,
  test,
  beforeEach,
  afterEach,
  jest,
} from '@jest/globals';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import * as Crypto from 'expo-crypto';

import { pbkdf2Async } from '@noble/hashes/pbkdf2';

import {
  registerLocalOperator,
  loginLocalOperator,
} from '../../../src/services/local-account.service';

// ============================================
// MOCKS
// ============================================

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: jest.fn(),
  randomUUID: jest.fn(),
}));

jest.mock('@noble/hashes/pbkdf2', () => ({
  pbkdf2Async: jest.fn(),
}));

// ============================================
// CONFIGURACIÓN
// ============================================

const ACCOUNTS_KEY = '@textilflow/local-accounts/v1';

const storage = new Map<string, string>();

const getItem = jest.mocked(AsyncStorage.getItem);
const setItem = jest.mocked(AsyncStorage.setItem);

const randomBytes = jest.mocked(
  Crypto.getRandomBytesAsync
);

const randomUUID = jest.mocked(Crypto.randomUUID);

const hash = jest.mocked(pbkdf2Async);

const VALID_ACCOUNT = {
  fullName: 'Carlos Mendoza',
  email: 'carlos@ejemplo.com',
  password: 'TextilDemo2026',
  confirmPassword: 'TextilDemo2026',
};

function readStoredAccounts() {
  return JSON.parse(
    storage.get(ACCOUNTS_KEY) ?? '[]'
  );
}

// ============================================
// PREPARACIÓN
// ============================================

beforeEach(() => {
  jest.resetAllMocks();

  storage.clear();

  getItem.mockImplementation(async (key) => {
    return storage.get(key) ?? null;
  });

  setItem.mockImplementation(async (key, value) => {
    storage.set(key, value);
  });

  randomBytes.mockResolvedValue(
    new Uint8Array(16).fill(7)
  );

  let sequence = 0;

  randomUUID.mockImplementation(() => {
    sequence++;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  });

  // Hash simulado para probar la lógica del servicio.
  // No sustituye al algoritmo real en la aplicación.

  hash.mockImplementation(
    async (_algorithm, password) => {
      const value =
        password === VALID_ACCOUNT.password
          ? 42
          : 99;

      return new Uint8Array(32).fill(value);
    }
  );

  jest.spyOn(console, 'log')
    .mockImplementation(() => {});

  jest.spyOn(console, 'error')
    .mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ============================================
// PRUEBAS DE REGISTRO
// ============================================

describe('Registro de operadores locales', () => {

  test('REG-01: registra una cuenta válida', async () => {
    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.success).toBe(true);
    expect(result.operator?.fullName)
      .toBe('Carlos Mendoza');
  });

  test('REG-02: genera un identificador local', async () => {
    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.operator?.id)
      .toMatch(/^operator-local-/);
  });

  test('REG-03: asigna el rol operador', async () => {
    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.operator?.role).toBe('operator');
  });

  test('REG-04: crea una cuenta inactiva y pendiente', async () => {
    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.operator?.isActive).toBe(false);
    expect(result.authorizationStatus).toBe('pending');
  });

  test('REG-05: genera las iniciales', async () => {
    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.operator?.initials).toBe('CM');
  });

  test('REG-06: normaliza el nombre', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      fullName: '  Carlos   Mendoza  ',
    });

    expect(result.operator?.fullName)
      .toBe('Carlos Mendoza');
  });

  test('REG-07: normaliza el correo', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: '  CARLOS@EJEMPLO.COM  ',
    });

    expect(result.operator?.email)
      .toBe('carlos@ejemplo.com');
  });

  test('REG-08: rechaza nombre vacío', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      fullName: '',
    });

    expect(result.success).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
  });

  test('REG-09: rechaza nombre demasiado corto', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      fullName: 'AB',
    });

    expect(result.success).toBe(false);
  });

  test('REG-10: rechaza nombre demasiado largo', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      fullName: 'A'.repeat(101),
    });

    expect(result.success).toBe(false);
  });

  test('REG-11: rechaza correo vacío', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: '',
    });

    expect(result.success).toBe(false);
  });

  test('REG-12: rechaza correo inválido', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: 'correo-invalido',
    });

    expect(result.success).toBe(false);
  });

  test('REG-13: rechaza correo demasiado largo', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: `${'a'.repeat(250)}@ejemplo.com`,
    });

    expect(result.success).toBe(false);
  });

  test('REG-14: rechaza contraseña vacía', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      password: '',
      confirmPassword: '',
    });

    expect(result.success).toBe(false);
  });

  test('REG-15: rechaza contraseña corta', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      password: '1234567',
      confirmPassword: '1234567',
    });

    expect(result.success).toBe(false);
  });

  test('REG-16: rechaza contraseña demasiado larga', async () => {
    const password = 'A'.repeat(129);

    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      password,
      confirmPassword: password,
    });

    expect(result.success).toBe(false);
  });

  test('REG-17: rechaza contraseñas diferentes', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      confirmPassword: 'OtraPassword2026',
    });

    expect(result.success).toBe(false);
    expect(result.message)
      .toBe('Las contraseñas no coinciden.');
  });

  test('REG-18: rechaza correo duplicado', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: 'CARLOS@EJEMPLO.COM',
    });

    expect(result.success).toBe(false);
    expect(readStoredAccounts()).toHaveLength(1);
  });

  test('REG-19: protege la cuenta de demostración', async () => {
    const result = await registerLocalOperator({
      ...VALID_ACCOUNT,
      email: 'operador@textilflow.demo',
    });

    expect(result.success).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
  });

  test('REG-20: guarda la cuenta correctamente', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    expect(readStoredAccounts()).toHaveLength(1);
    expect(readStoredAccounts()[0].operator.email)
      .toBe(VALID_ACCOUNT.email);
  });

  test('REG-21: no almacena contraseña en texto plano', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const stored = storage.get(ACCOUNTS_KEY);

    expect(stored).toBeDefined();
    expect(stored).not.toContain(
      VALID_ACCOUNT.password
    );

    expect(readStoredAccounts()[0].passwordHash)
      .toHaveLength(64);
  });

  test('REG-22: almacena salt e iteraciones', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const account = readStoredAccounts()[0];

    expect(account.salt).toHaveLength(32);

    expect([100000, 600000])
      .toContain(account.iterations);

    expect(randomBytes).toHaveBeenCalledWith(16);
  });

  test('REG-23: permite registrar cuentas diferentes', async () => {
    const first = await registerLocalOperator(
      VALID_ACCOUNT
    );

    const second = await registerLocalOperator({
      ...VALID_ACCOUNT,
      fullName: 'Ana Torres',
      email: 'ana@ejemplo.com',
    });

    expect(first.success).toBe(true);
    expect(second.success).toBe(true);

    expect(first.operator?.id)
      .not.toBe(second.operator?.id);

    expect(readStoredAccounts()).toHaveLength(2);
  });

  test('REG-24: controla registros simultáneos', async () => {
    const results = await Promise.all([
      registerLocalOperator(VALID_ACCOUNT),
      registerLocalOperator(VALID_ACCOUNT),
    ]);

    expect(results.filter(r => r.success))
      .toHaveLength(1);

    expect(readStoredAccounts()).toHaveLength(1);
  });

  test('REG-25: controla errores de almacenamiento', async () => {
    setItem.mockRejectedValueOnce(
      new Error('Storage error')
    );

    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.success).toBe(false);
    expect(storage.has(ACCOUNTS_KEY)).toBe(false);
  });

  test('REG-26: controla errores de lectura', async () => {
    getItem.mockRejectedValueOnce(
      new Error('Read error')
    );

    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.success).toBe(false);
  });

  test('REG-27: controla registros locales corruptos', async () => {
    storage.set(ACCOUNTS_KEY, '{invalid-json');

    const result = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(result.success).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
  });

  test('REG-28: permite reintentar después de un error', async () => {
    setItem.mockRejectedValueOnce(
      new Error('Temporary error')
    );

    const first = await registerLocalOperator(
      VALID_ACCOUNT
    );

    const second = await registerLocalOperator(
      VALID_ACCOUNT
    );

    expect(first.success).toBe(false);
    expect(second.success).toBe(true);
  });

});

// ============================================
// PRUEBAS DE INICIO DE SESIÓN
// ============================================

describe('Inicio de sesión de operadores locales', () => {

  test('LOGIN-01: bloquea el acceso pendiente de autorizacion', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();
    expect(result.message).toMatch(/pendiente/i);
  });

  test('LOGIN-02: rechaza contraseña incorrecta', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: 'Incorrecta2026',
    });

    expect(result.success).toBe(false);
  });

  test('LOGIN-03: rechaza usuario inexistente', async () => {
    const result = await loginLocalOperator({
      email: 'inexistente@ejemplo.com',
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

  test('LOGIN-04: rechaza campos vacíos', async () => {
    const result = await loginLocalOperator({
      email: '',
      password: '',
    });

    expect(result.success).toBe(false);
    expect(result.message)
      .toBe('Completa todos los campos.');
  });

  test('LOGIN-05: normaliza el correo y mantiene la restriccion', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const result = await loginLocalOperator({
      email: '  CARLOS@EJEMPLO.COM  ',
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();
    expect(result.message).toMatch(/pendiente/i);
  });

  test('LOGIN-06: rechaza operadores inactivos', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].operator.isActive = false;

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

  test('LOGIN-07: rechaza roles no autorizados', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].operator.role = 'admin';

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

  test('LOGIN-08: controla errores de lectura', async () => {
    getItem.mockRejectedValueOnce(
      new Error('Storage error')
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

  test('LOGIN-09: utiliza las iteraciones almacenadas sin conceder acceso', async () => {
    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].iterations = 600000;

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    hash.mockClear();

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();
    expect(result.message).toMatch(/pendiente/i);

    expect(hash).toHaveBeenCalledWith(
      expect.anything(),
      VALID_ACCOUNT.password,
      expect.any(Uint8Array),
      expect.objectContaining({
        c: 600000,
        dkLen: 32,
      })
    );
  });

  test('LOGIN-10: controla registros corruptos', async () => {
    storage.set(ACCOUNTS_KEY, '{invalid-json');

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

});
// ============================================
// AUTORIZACIÓN ADMINISTRATIVA
// ============================================

describe('Autorización administrativa local', () => {

  test('AUT-01: guarda la solicitud como pendiente', async () => {

    const result =
      await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    expect(result.success).toBe(true);

    expect(accounts[0].authorizationStatus)
      .toBe('pending');

    expect(accounts[0].operator.isActive)
      .toBe(false);
  });

  test('AUT-02: bloquea cuentas antiguas activas', async () => {

    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].operator.isActive = true;

    delete accounts[0].authorizationStatus;

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);

    expect(result.authorizationStatus)
      .toBe('pending');
  });

  test('AUT-03: no permite activar una cuenta local', async () => {

    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].operator.isActive = true;

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);
  });

  test('AUT-04: no confía en aprobaciones locales', async () => {

    await registerLocalOperator(VALID_ACCOUNT);

    const accounts = readStoredAccounts();

    accounts[0].authorizationStatus = 'approved';
    accounts[0].operator.isActive = true;

    storage.set(
      ACCOUNTS_KEY,
      JSON.stringify(accounts)
    );

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: VALID_ACCOUNT.password,
    });

    expect(result.success).toBe(false);

    expect(result.operator).toBeUndefined();
  });

  test('AUT-05: no revela autorización con contraseña incorrecta', async () => {

    await registerLocalOperator(VALID_ACCOUNT);

    const result = await loginLocalOperator({
      email: VALID_ACCOUNT.email,
      password: 'Incorrecta2026',
    });

    expect(result.success).toBe(false);

    expect(result.authorizationStatus)
      .toBeUndefined();

    expect(result.message)
      .toBe('Correo o contraseña incorrectos.');
  });

  test('AUT-06: informa que la solicitud no fue enviada al servidor', async () => {

    const result =
      await registerLocalOperator(VALID_ACCOUNT);

    expect(result.message)
      .toContain('Todavía no se ha enviado al servidor');
  });

});
