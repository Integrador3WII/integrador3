import type { Task } from '../types/task';

export type QRResult =
  | {
      success: true;
      task: Task;
    }
  | {
      success: false;
      message: string;
    };

export function normalizeQRCode(
  value: string
): string {
  return value.trim().toUpperCase();
}

export function isValidQRCode(
  value: string
): boolean {
  return (
    /^TF-\d{4}-\d{3,6}$/.test(value) ||
    /^ORD-\d{6}$/.test(value)
  );
}

export function findTaskByQR(
  value: string,
  operatorId: string,
  tasks: Task[]
): QRResult {
  const code = normalizeQRCode(value);

  if (!operatorId) {
    return {
      success: false,
      message: 'Debes iniciar sesión.',
    };
  }

  if (!isValidQRCode(code)) {
    return {
      success: false,
      message: 'Código de pedido inválido.',
    };
  }

  const matches = tasks.filter(
    item =>
      item.code.toUpperCase() === code &&
      item.operatorId === operatorId
  );

  if (matches.length === 0) {
    return {
      success: false,
      message:
        'Pedido no encontrado o no autorizado.',
    };
  }

  if (matches.length > 1) {
    return {
      success: false,
      message:
        'Este pedido contiene varias tareas. Selecciona una desde Mis tareas.',
    };
  }

  return {
    success: true,
    task: matches[0],
  };
}

export async function findRemoteTaskByQR(
  value: string,
  operatorId: string
): Promise<QRResult> {
  const code = normalizeQRCode(value);

  if (!operatorId) {
    return {
      success: false,
      message: 'Debes iniciar sesión.',
    };
  }

  if (!/^ORD-\d{6}$/.test(code)) {
    return {
      success: false,
      message: 'Código de pedido inválido.',
    };
  }

  try {
    const { searchOperatorOrder } =
      await import('./operator-data.service');

    const { adaptTaskForInterface } =
      await import('../adapters/remote-task.adapter');

    const tasks = await searchOperatorOrder(
      code,
      operatorId
    );

    if (tasks.length === 0) {
      return {
        success: false,
        message: 'Pedido no encontrado o no autorizado.',
      };
    }

    if (tasks.length > 1) {
      return {
        success: false,
        message:
          'El pedido contiene varias tareas. Actualiza Mis tareas y selecciona la correspondiente.',
      };
    }

    return {
      success: true,
      task: adaptTaskForInterface(tasks[0]),
    };

  } catch (err) {
    return {
      success: false,
      message: err instanceof Error
        ? err.message
        : 'No se pudo consultar el pedido.',
    };
  }
}
