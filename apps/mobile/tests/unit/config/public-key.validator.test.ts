import {
  describe,
  test,
  expect,
} from '@jest/globals';

import {
  isPublicSupabaseKey,
} from '../../../src/config/public-key.validator';

function encodeBase64Url(value: string): string {
  return btoa(value)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function createTestJWT(role: string): string {
  const header = encodeBase64Url(
    JSON.stringify({
      alg: 'HS256',
      typ: 'JWT',
    })
  );

  const payload = encodeBase64Url(
    JSON.stringify({ role })
  );

  return `${header}.${payload}.test_signature`;
}

describe('Validación de claves públicas Supabase', () => {

  test('KEY-01: acepta clave pública moderna', () => {
    expect(
      isPublicSupabaseKey('sb_publishable_test123')
    ).toBe(true);
  });

  test('KEY-02: acepta JWT con rol anon', () => {
    expect(
      isPublicSupabaseKey(createTestJWT('anon'))
    ).toBe(true);
  });

  test('KEY-03: rechaza clave secreta moderna', () => {
    expect(
      isPublicSupabaseKey('sb_secret_test123')
    ).toBe(false);
  });

  test('KEY-04: rechaza JWT service_role', () => {
    expect(
      isPublicSupabaseKey(
        createTestJWT('service_role')
      )
    ).toBe(false);
  });

  test('KEY-05: rechaza JWT authenticated', () => {
    expect(
      isPublicSupabaseKey(
        createTestJWT('authenticated')
      )
    ).toBe(false);
  });

  test('KEY-06: rechaza clave vacía', () => {
    expect(
      isPublicSupabaseKey('')
    ).toBe(false);
  });

  test('KEY-07: rechaza espacios vacíos', () => {
    expect(
      isPublicSupabaseKey('   ')
    ).toBe(false);
  });

  test('KEY-08: rechaza una clave desconocida', () => {
    expect(
      isPublicSupabaseKey('invalid-key')
    ).toBe(false);
  });

  test('KEY-09: rechaza JWT malformado', () => {
    expect(
      isPublicSupabaseKey('abc.def.ghi')
    ).toBe(false);
  });

  test('KEY-10: rechaza prefijo sin contenido', () => {
    expect(
      isPublicSupabaseKey('sb_publishable_')
    ).toBe(false);
  });

  test('KEY-11: normaliza espacios exteriores', () => {
    expect(
      isPublicSupabaseKey(
        '  sb_publishable_test123  '
      )
    ).toBe(true);
  });

  test('KEY-12: rechaza roles desconocidos', () => {
    expect(
      isPublicSupabaseKey(
        createTestJWT('admin')
      )
    ).toBe(false);
  });

});
