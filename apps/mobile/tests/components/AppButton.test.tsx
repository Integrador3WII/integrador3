
import {
  describe,
  expect,
  test,
  jest,
} from '@jest/globals';

import {
  render,
  fireEvent,
} from '@testing-library/react-native';

import { AppInput } from
  '../../src/components/ui';

describe('AppInput', () => {

  test('INPUT-01: muestra la etiqueta', async () => {
    const view = await render(
      <AppInput label="Correo electrónico" />
    );

    expect(
      view.getByText('Correo electrónico')
    ).toBeTruthy();
  });

  test('INPUT-02: muestra el placeholder', async () => {
    const view = await render(
      <AppInput
        placeholder="Introduce tu correo"
      />
    );

    expect(
      view.getByPlaceholderText(
        'Introduce tu correo'
      )
    ).toBeTruthy();
  });

  test('INPUT-03: muestra el valor recibido', async () => {
    const view = await render(
      <AppInput
        value="Natalia"
        onChangeText={jest.fn()}
      />
    );

    expect(
      view.getByDisplayValue('Natalia')
    ).toBeTruthy();
  });

  test('INPUT-04: ejecuta onChangeText', async () => {
    const onChangeText = jest.fn();

    const view = await render(
      <AppInput
        placeholder="Nombre"
        onChangeText={onChangeText}
      />
    );

    await fireEvent.changeText(
      view.getByPlaceholderText('Nombre'),
      'Natalia'
    );

    expect(onChangeText)
      .toHaveBeenCalledWith('Natalia');
  });

  test('INPUT-05: muestra errores de validación', async () => {
    const view = await render(
      <AppInput
        label="Correo"
        error="Correo inválido"
      />
    );

    expect(
      view.getByText('Correo inválido')
    ).toBeTruthy();
  });

  test('INPUT-06: muestra el texto de ayuda', async () => {
    const view = await render(
      <AppInput
        label="Código"
        helperText="Introduce el código del pedido"
      />
    );

    expect(
      view.getByText(
        'Introduce el código del pedido'
      )
    ).toBeTruthy();
  });

  test('INPUT-07: admite una etiqueta accesible', async () => {
    const view = await render(
      <AppInput
        accessibilityLabel="Correo del operador"
      />
    );

    expect(
      view.getByLabelText(
        'Correo del operador'
      )
    ).toBeTruthy();
  });

  test('INPUT-08: permite ocultar una contraseña', async () => {
    const view = await render(
      <AppInput
        placeholder="Contraseña"
        secureTextEntry
      />
    );

    expect(
      view.getByPlaceholderText('Contraseña')
        .props.secureTextEntry
    ).toBe(true);
  });

  test('INPUT-09: admite campos no editables', async () => {
    const view = await render(
      <AppInput
        placeholder="Identificador"
        editable={false}
      />
    );

    expect(
      view.getByPlaceholderText('Identificador')
        .props.editable
    ).toBe(false);
  });

  test('INPUT-10: admite un límite de caracteres', async () => {
    const view = await render(
      <AppInput
        placeholder="Observación"
        maxLength={500}
      />
    );

    expect(
      view.getByPlaceholderText('Observación')
        .props.maxLength
    ).toBe(500);
  });

});
