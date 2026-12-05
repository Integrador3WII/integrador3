import {
  describe,
  test,
  expect,
} from '@jest/globals';

import {
  authorizeRemoteOperator,
  isValidRemoteProfile,
} from '../../../src/services/operator-authorization.service';

import type {
  ProfileRow,
} from '../../../src/types/supabase';

const USER_ID = 'operator-test-001';

const EMAIL = 'operador@example.com';

const PROFILE: ProfileRow = {
  id: USER_ID,
  full_name: 'Operador TextilFlow',
  phone: null,
  role: 'operator',
  is_active: true,
  is_superadmin: false,
  avatar_path: null,
  created_at: '2026-12-04T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
};

describe('Validación del perfil remoto', () => {

  test('REMOTE-01: acepta un perfil válido', () => {
    expect(isValidRemoteProfile(PROFILE)).toBe(true);
  });

  test('REMOTE-02: rechaza un perfil nulo', () => {
    expect(isValidRemoteProfile(null)).toBe(false);
  });

  test('REMOTE-03: rechaza un perfil indefinido', () => {
    expect(isValidRemoteProfile(undefined)).toBe(false);
  });

  test('REMOTE-04: rechaza un arreglo', () => {
    expect(isValidRemoteProfile([])).toBe(false);
  });

  test('REMOTE-05: rechaza un objeto vacío', () => {
    expect(isValidRemoteProfile({})).toBe(false);
  });

  test('REMOTE-06: rechaza un rol desconocido', () => {
    expect(
      isValidRemoteProfile({
        ...PROFILE,
        role: 'supervisor',
      })
    ).toBe(false);
  });

  test('REMOTE-07: rechaza un estado activo incorrecto', () => {
    expect(
      isValidRemoteProfile({
        ...PROFILE,
        is_active: 'true',
      })
    ).toBe(false);
  });

  test('REMOTE-08: rechaza un permiso administrativo incorrecto', () => {
    expect(
      isValidRemoteProfile({
        ...PROFILE,
        is_superadmin: 'false',
      })
    ).toBe(false);
  });

  test('REMOTE-09: rechaza un identificador vacío', () => {
    expect(
      isValidRemoteProfile({
        ...PROFILE,
        id: '',
      })
    ).toBe(false);
  });

  test('REMOTE-10: rechaza un nombre inválido', () => {
    expect(
      isValidRemoteProfile({
        ...PROFILE,
        full_name: 123,
      })
    ).toBe(false);
  });

});

describe('Autorización exclusiva del operador', () => {

  test('REMOTE-11: permite un operador activo', () => {

    const result = authorizeRemoteOperator(
      PROFILE,
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(true);
    expect(result.operator?.role).toBe('operator');
    expect(result.operator?.id).toBe(USER_ID);
    expect(result.operator?.isActive).toBe(true);

  });

  test('REMOTE-12: rechaza un cliente', () => {

    const result = authorizeRemoteOperator(
      { ...PROFILE, role: 'customer' },
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();

  });

  test('REMOTE-13: rechaza un administrador', () => {

    const result = authorizeRemoteOperator(
      { ...PROFILE, role: 'admin' },
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(false);
    expect(result.operator).toBeUndefined();

  });

  test('REMOTE-14: rechaza un superadministrador', () => {

    const result = authorizeRemoteOperator(
      { ...PROFILE, is_superadmin: true },
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-15: rechaza un operador inactivo', () => {

    const result = authorizeRemoteOperator(
      { ...PROFILE, is_active: false },
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-16: rechaza una identidad diferente', () => {

    const result = authorizeRemoteOperator(
      PROFILE,
      'otro-operador',
      EMAIL
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-17: rechaza una identidad vacía', () => {

    const result = authorizeRemoteOperator(
      PROFILE,
      '',
      EMAIL
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-18: rechaza un correo vacío', () => {

    const result = authorizeRemoteOperator(
      PROFILE,
      USER_ID,
      ''
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-19: rechaza un perfil inexistente', () => {

    const result = authorizeRemoteOperator(
      null,
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(false);

  });

  test('REMOTE-20: admite un operador sin nombre registrado', () => {

    const result = authorizeRemoteOperator(
      { ...PROFILE, full_name: null },
      USER_ID,
      EMAIL
    );

    expect(result.success).toBe(true);
    expect(result.operator?.fullName).toBe('Operador');

  });

});