
import {
  describe,
  expect,
  test,
  jest,
  beforeEach,
  afterEach,
} from '@jest/globals';

import {
  loginOperator,
  DEMO_CREDENTIALS,
} from '../../../src/services/auth.service';

import type {
  LoginCredentials,
} from '../../../src/types/auth';

// ========================================
// PRUEBAS UNITARIAS DE AUTENTICACIÓN
// ========================================

describe('auth.service - loginOperator', () => {

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ========================================
  // FUNCIÓN AUXILIAR
  // ========================================

  async function authenticate(
    credentials: LoginCredentials
  ) {
    const pending = loginOperator(credentials);

    await jest.advanceTimersByTimeAsync(600);

    return await pending;
  }

  // ========================================
  // CREDENCIALES CORRECTAS
  // ========================================

  test('AUTH-01: permite iniciar sesión con credenciales correctas', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.success).toBe(true);
    expect(result.operator).toBeDefined();
  });

  // ========================================
  // CREDENCIALES INCORRECTAS
  // ========================================

  test('AUTH-02: rechaza un correo incorrecto', async () => {
    const result = await authenticate({
      email: 'incorrecto@textilflow.demo',
      password: DEMO_CREDENTIALS.password,
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Correo o contraseña incorrectos.'
    );
  });

  test('AUTH-03: rechaza una contraseña incorrecta', async () => {
    const result = await authenticate({
      email: DEMO_CREDENTIALS.email,
      password: 'incorrecta',
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Correo o contraseña incorrectos.'
    );
  });

  // ========================================
  // CAMPOS OBLIGATORIOS
  // ========================================

  test('AUTH-04: rechaza un correo vacío', async () => {
    const result = await authenticate({
      email: '',
      password: DEMO_CREDENTIALS.password,
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Completa todos los campos.'
    );
  });

  test('AUTH-05: rechaza una contraseña vacía', async () => {
    const result = await authenticate({
      email: DEMO_CREDENTIALS.email,
      password: '',
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Completa todos los campos.'
    );
  });

  test('AUTH-06: rechaza ambos campos vacíos', async () => {
    const result = await authenticate({
      email: '',
      password: '',
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Completa todos los campos.'
    );
  });

  // ========================================
  // NORMALIZACIÓN DEL CORREO
  // ========================================

  test('AUTH-07: elimina espacios del correo', async () => {
    const result = await authenticate({
      email: `  ${DEMO_CREDENTIALS.email}  `,
      password: DEMO_CREDENTIALS.password,
    });

    expect(result.success).toBe(true);
  });

  test('AUTH-08: acepta el correo en mayúsculas', async () => {
    const result = await authenticate({
      email: DEMO_CREDENTIALS.email.toUpperCase(),
      password: DEMO_CREDENTIALS.password,
    });

    expect(result.success).toBe(true);
  });

  test('AUTH-09: rechaza un correo compuesto por espacios', async () => {
    const result = await authenticate({
      email: '     ',
      password: DEMO_CREDENTIALS.password,
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Completa todos los campos.'
    );
  });

  // ========================================
  // VALIDACIÓN DE CONTRASEÑA
  // ========================================

  test('AUTH-10: no modifica los espacios de la contraseña', async () => {
    const result = await authenticate({
      email: DEMO_CREDENTIALS.email,
      password: ` ${DEMO_CREDENTIALS.password} `,
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      'Correo o contraseña incorrectos.'
    );
  });

  // ========================================
  // VALIDACIÓN DEL OPERADOR
  // ========================================

  test('AUTH-11: devuelve un usuario con rol operador', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.success).toBe(true);
    expect(result.operator?.role).toBe('operator');
  });

  test('AUTH-12: devuelve una cuenta activa', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.success).toBe(true);
    expect(result.operator?.isActive).toBe(true);
  });

  test('AUTH-13: devuelve el identificador correcto', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.operator?.id).toBe(
      'operator-demo-001'
    );
  });

  test('AUTH-14: devuelve los datos del operador', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.operator).toEqual(
      expect.objectContaining({
        id: 'operator-demo-001',
        fullName: 'Natalia',
        email: DEMO_CREDENTIALS.email,
        role: 'operator',
        isActive: true,
      })
    );
  });

  // ========================================
  // PROTECCIÓN DE DATOS
  // ========================================

  test('AUTH-15: no devuelve datos del operador cuando falla el acceso', async () => {
    const result = await authenticate({
      email: 'usuario@incorrecto.demo',
      password: 'incorrecta',
    });

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();
  });

  test('AUTH-16: devuelve una copia independiente del operador', async () => {
    const first = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    const second = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(first.operator).toBeDefined();
    expect(second.operator).toBeDefined();

    expect(first.operator).toEqual(second.operator);
    expect(first.operator).not.toBe(second.operator);

    if (first.operator) {
      first.operator.fullName = 'Nombre modificado';
    }

    const third = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(third.operator?.fullName).toBe('Natalia');
  });

  test('AUTH-17: no expone la contraseña en la respuesta', async () => {
    const result = await authenticate({
      ...DEMO_CREDENTIALS,
    });

    expect(result.success).toBe(true);
    expect(result).not.toHaveProperty('password');
    expect(result.operator).not.toHaveProperty('password');

    expect(JSON.stringify(result)).not.toContain(
      DEMO_CREDENTIALS.password
    );
  });

});
