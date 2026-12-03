
import {
  describe,
  expect,
  test,
} from '@jest/globals';

import {
  getInitials,
} from '../../../src/utils/getInitials';

// ==========================================
// PRUEBAS UNITARIAS
// INICIALES DEL OPERADOR
// ==========================================

describe('getInitials', () => {

  test('obtiene iniciales de nombre y apellido', () => {

    expect(
      getInitials('Natalia Flores')
    ).toBe('NF');

  });

  test('obtiene inicial de un solo nombre', () => {

    expect(
      getInitials('Natalia')
    ).toBe('N');

  });

  test('utiliza el primer y último nombre', () => {

    expect(
      getInitials('Maria Elena Flores')
    ).toBe('MF');

  });

  test('elimina espacios innecesarios', () => {

    expect(
      getInitials('  Natalia   Flores  ')
    ).toBe('NF');

  });

  test('convierte las iniciales a mayúsculas', () => {

    expect(
      getInitials('natalia flores')
    ).toBe('NF');

  });

  test('devuelve OP cuando el nombre está vacío', () => {

    expect(
      getInitials('')
    ).toBe('OP');

  });

  test('devuelve OP cuando solo existen espacios', () => {

    expect(
      getInitials('     ')
    ).toBe('OP');

  });

  test('admite nombres con caracteres acentuados', () => {

    expect(
      getInitials('Álvaro Ñúñez')
    ).toBe('ÁÑ');

  });

});
