
import {
  describe,
  expect,
  test,
  jest,
} from '@jest/globals';

import { render } from
  '@testing-library/react-native';

import NotificationCard from
  '../../src/components/operator/NotificationCard';

import {
  createNotification,
} from '../../src/services/notification.service';

const notification = createNotification({
  operatorId: 'operator-demo-001',
  type: 'task_assigned',
  title: 'Tarea asignada',
  message: 'Tienes un nuevo pedido.',
  eventId: 'assignment-1',
  taskId: '1',
  orderCode: 'TF-2025-048',
});

describe('NotificationCard', () => {

  test('NCARD-01: muestra el título', async () => {
    const view = await render(
      <NotificationCard
        notification={notification}
      />
    );

    expect(
      view.getByText(notification.title)
    ).toBeTruthy();
  });

  test('NCARD-02: muestra el mensaje', async () => {
    const view = await render(
      <NotificationCard
        notification={notification}
      />
    );

    expect(
      view.getByText(notification.message)
    ).toBeTruthy();
  });

  test('NCARD-03: renderiza una notificación leída', async () => {
    const view = await render(
      <NotificationCard
        notification={{
          ...notification,
          isRead: true,
          readAt: new Date().toISOString(),
        }}
      />
    );

    expect(
      view.getByText(notification.title)
    ).toBeTruthy();
  });

  test('NCARD-04: renderiza una notificación urgente', async () => {
    const view = await render(
      <NotificationCard
        notification={{
          ...notification,
          priority: 'urgent',
        }}
      />
    );

    expect(
      view.getByText(notification.message)
    ).toBeTruthy();
  });

  test('NCARD-05: renderiza el componente deshabilitado', async () => {
    const view = await render(
      <NotificationCard
        notification={notification}
        disabled
        onPress={jest.fn()}
        onMarkAsRead={jest.fn()}
      />
    );

    expect(
      view.getByText(notification.title)
    ).toBeTruthy();
  });

});
