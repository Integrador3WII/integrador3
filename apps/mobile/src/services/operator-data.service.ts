import {
  getActiveAccessToken,
} from './active-session.service';

import {
  getRemoteTasks,
  getRemoteNotifications,
  getRemoteTasksByQR,
} from './remote-operator.service';

import {
  adaptRemoteTask,
} from '../adapters/remote-task.adapter';

export async function loadOperatorTasks(
  operatorId: string
) {
  const token = await getActiveAccessToken(operatorId);

  const tasks = await getRemoteTasks(
    token,
    operatorId
  );

  return tasks.map(task =>
    adaptRemoteTask(task, operatorId)
  );
}

export async function loadOperatorNotifications(
  operatorId: string
) {
  const token = await getActiveAccessToken(operatorId);

  return getRemoteNotifications(
    token,
    operatorId
  );
}

export async function searchOperatorOrder(
  code: string,
  operatorId: string
) {
  const token = await getActiveAccessToken(operatorId);

  const tasks = await getRemoteTasksByQR(
    code,
    token,
    operatorId
  );

  return tasks.map(task =>
    adaptRemoteTask(task, operatorId)
  );
}

export async function loadOperatorNotificationItems(
  operatorId: string
) {
  const response = await loadOperatorNotifications(
    operatorId
  );

  const notifications = response.notifications.map(
    item => {
      if (
        !item.id ||
        typeof item.title !== 'string' ||
        typeof item.message !== 'string' ||
        typeof item.created_at !== 'string' ||
        item.recipient_id !== operatorId
      ) {
        throw new Error(
          'Notificación inválida o no autorizada.'
        );
      }

      return {
        id: item.id,
        operatorId: item.recipient_id,
        source: 'remote' as const,
        type: 'remote_notice' as const,
        remoteType: item.type,
        title: item.title,
        message: item.message,
        priority: 'normal' as const,
        orderId: item.order_id,
        quoteId: item.quote_id,
        eventId: 'remote-' + item.id,
        createdAt: item.created_at,
        isRead: item.read_at !== null,
        readAt: item.read_at,
      };
    }
  );

  return {
    notifications,
    unread: response.unread,
    total: response.total,
  };
}
