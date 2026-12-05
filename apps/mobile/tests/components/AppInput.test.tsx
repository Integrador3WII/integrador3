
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

import { AppButton } from
  '../../src/components/ui';

describe('AppButton', () => {

  test('BTN-01: muestra el título', async () => {
    const view = await render(
      <AppButton
        title="Continuar"
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByText('Continuar')
    ).toBeTruthy();
  });

  test('BTN-02: ejecuta la acción al pulsar', async () => {
    const onPress = jest.fn();

    const view = await render(
      <AppButton
        title="Continuar"
        onPress={onPress}
      />
    );

    await fireEvent.press(
      view.getByRole('button')
    );

    expect(onPress)
      .toHaveBeenCalledTimes(1);
  });

  test('BTN-03: bloquea un botón deshabilitado', async () => {
    const onPress = jest.fn();

    const view = await render(
      <AppButton
        title="Guardar"
        disabled
        onPress={onPress}
      />
    );

    await fireEvent.press(
      view.getByRole('button')
    );

    expect(onPress)
      .not.toHaveBeenCalled();
  });

  test('BTN-04: bloquea acciones durante la carga', async () => {
    const onPress = jest.fn();

    const view = await render(
      <AppButton
        title="Guardar"
        loading
        onPress={onPress}
      />
    );

    await fireEvent.press(
      view.getByRole('button')
    );

    expect(onPress)
      .not.toHaveBeenCalled();
  });

  test('BTN-05: muestra un mensaje de carga personalizado', async () => {
    const view = await render(
      <AppButton
        title="Guardar"
        loading
        loadingLabel="Guardando..."
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByText('Guardando...')
    ).toBeTruthy();
  });

  test('BTN-06: admite una etiqueta accesible', async () => {
    const view = await render(
      <AppButton
        title="Guardar"
        accessibilityLabel="Guardar pedido"
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByRole('button', {
        name: 'Guardar pedido',
      })
    ).toBeTruthy();
  });

  test.each([
    'primary',
    'secondary',
    'outline',
    'danger',
  ] as const)(
    'BTN: renderiza la variante %s',
    async variant => {
      const view = await render(
        <AppButton
          title="Acción"
          variant={variant}
          onPress={jest.fn()}
        />
      );

      expect(
        view.getByText('Acción')
      ).toBeTruthy();
    }
  );

});
