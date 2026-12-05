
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

import TaskCard from
  '../../src/components/operator/TaskCard';

import { MOCK_TASKS } from
  '../../src/mocks/tasks';

describe('TaskCard', () => {

  const task = MOCK_TASKS[0];

  test('CARD-01: muestra el código del pedido', async () => {
    const view = await render(
      <TaskCard
        task={task}
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByText(task.code)
    ).toBeTruthy();
  });

  test('CARD-02: muestra el título del pedido', async () => {
    const view = await render(
      <TaskCard
        task={task}
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByText(task.title)
    ).toBeTruthy();
  });

  test('CARD-03: permite seleccionar un pedido', async () => {
    const onPress = jest.fn();

    const view = await render(
      <TaskCard
        task={task}
        onPress={onPress}
      />
    );

    await fireEvent.press(
      view.getByRole('button')
    );

    expect(onPress)
      .toHaveBeenCalledTimes(1);
  });

  test('CARD-04: proporciona una etiqueta accesible', async () => {
    const view = await render(
      <TaskCard
        task={task}
        onPress={jest.fn()}
      />
    );

    expect(
      view.getByRole('button')
        .props.accessibilityLabel
    ).toContain(task.code);
  });

  test.each(MOCK_TASKS)(
    'CARD: renderiza el pedido $code',
    async assignedTask => {
      const view = await render(
        <TaskCard
          task={assignedTask}
          onPress={jest.fn()}
        />
      );

      expect(
        view.getByText(assignedTask.title)
      ).toBeTruthy();
    }
  );

});
