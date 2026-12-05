import {
  describe,
  test,
  expect,
  beforeEach,
} from '@jest/globals';

import {
  tokenStorage,
} from '../../../src/services/tokenStorage.web';

const KEY = 'session-test';
const OTHER_KEY = 'other-session';

describe('Almacenamiento temporal web', () => {
  beforeEach(async () => {
    await tokenStorage.removeItem(KEY);
    await tokenStorage.removeItem(OTHER_KEY);
  });

  test('WEB-TOKEN-01: inicia sin sesión', async () => {
    expect(
      await tokenStorage.getItem(KEY)
    ).toBeNull();
  });

  test('WEB-TOKEN-02: guarda una sesión', async () => {
    await tokenStorage.setItem(KEY, 'token-demo');

    expect(
      await tokenStorage.getItem(KEY)
    ).toBe('token-demo');
  });

  test('WEB-TOKEN-03: actualiza una sesión', async () => {
    await tokenStorage.setItem(KEY, 'anterior');
    await tokenStorage.setItem(KEY, 'nuevo');

    expect(
      await tokenStorage.getItem(KEY)
    ).toBe('nuevo');
  });

  test('WEB-TOKEN-04: elimina una sesión', async () => {
    await tokenStorage.setItem(KEY, 'token-demo');
    await tokenStorage.removeItem(KEY);

    expect(
      await tokenStorage.getItem(KEY)
    ).toBeNull();
  });

  test('WEB-TOKEN-05: mantiene claves independientes', async () => {
    await tokenStorage.setItem(KEY, 'primero');
    await tokenStorage.setItem(OTHER_KEY, 'segundo');

    await tokenStorage.removeItem(KEY);

    expect(
      await tokenStorage.getItem(OTHER_KEY)
    ).toBe('segundo');
  });

  test('WEB-TOKEN-06: permite eliminar una clave inexistente', async () => {
    await expect(
      tokenStorage.removeItem(KEY)
    ).resolves.toBeUndefined();
  });
});
