import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from '@jest/globals';

import * as SecureStore from 'expo-secure-store';

import {
  tokenStorage,
} from '../../../src/services/tokenStorage.native';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'test-device-only',
}));

const getItem = jest.mocked(
  SecureStore.getItemAsync
);

const setItem = jest.mocked(
  SecureStore.setItemAsync
);

const deleteItem = jest.mocked(
  SecureStore.deleteItemAsync
);

const KEY = 'textilflow-test-session';
const VALUE = 'session-ficticia';

describe('Almacenamiento seguro nativo', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    getItem.mockResolvedValue(null);
    setItem.mockResolvedValue(undefined);
    deleteItem.mockResolvedValue(undefined);
  });

  test('TOKEN-01: devuelve null sin sesión', async () => {
    expect(
      await tokenStorage.getItem(KEY)
    ).toBeNull();
  });

  test('TOKEN-02: recupera una sesión almacenada', async () => {
    getItem.mockResolvedValue(VALUE);

    expect(
      await tokenStorage.getItem(KEY)
    ).toBe(VALUE);
  });

  test('TOKEN-03: guarda mediante SecureStore', async () => {
    await tokenStorage.setItem(KEY, VALUE);

    expect(setItem).toHaveBeenCalledWith(
      KEY,
      VALUE,
      expect.any(Object)
    );
  });

  test('TOKEN-04: utiliza la configuración segura', async () => {
    await tokenStorage.setItem(KEY, VALUE);

    expect(setItem).toHaveBeenCalledWith(
      KEY,
      VALUE,
      {
        keychainAccessible:
          SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }
    );
  });

  test('TOKEN-05: elimina una sesión', async () => {
    await tokenStorage.removeItem(KEY);

    expect(deleteItem).toHaveBeenCalledWith(
      KEY,
      expect.any(Object)
    );
  });

  test('TOKEN-06: propaga errores de lectura', async () => {
    getItem.mockRejectedValue(
      new Error('Error de lectura')
    );

    await expect(
      tokenStorage.getItem(KEY)
    ).rejects.toThrow('Error de lectura');
  });

  test('TOKEN-07: propaga errores de escritura', async () => {
    setItem.mockRejectedValue(
      new Error('Error de escritura')
    );

    await expect(
      tokenStorage.setItem(KEY, VALUE)
    ).rejects.toThrow('Error de escritura');
  });

  test('TOKEN-08: propaga errores de eliminación', async () => {
    deleteItem.mockRejectedValue(
      new Error('Error de eliminación')
    );

    await expect(
      tokenStorage.removeItem(KEY)
    ).rejects.toThrow('Error de eliminación');
  });
});
