import type { Task } from '../types/task';
import { searchOperatorOrder } from './operator-data.service';
import { adaptTaskForInterface } from '../adapters/remote-task.adapter';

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
  const code = value.trim().toUpperCase();
  const orderCode = /^TF1:ORD:\s*(ORD-\d{4,12})$/.exec(code);
  return orderCode?.[1] ?? code;
}

export function isValidQRCode(
  value: string
): boolean {
  return (
    /^TF-\d{4}-\d{3,6}$/.test(value) ||
    /^ORD-\d{4,12}$/.test(value)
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
): Promise<QRResult & { matchingTasks?: import('../types/task').Task[] }> {

  const code = value
    .trim()
    .toUpperCase()
    .replace(/^TF1:ORD:/, '')
    .trim();


  if (!operatorId) {
    return {
      success: false,
      message: 'Debes iniciar sesión.',
    };
  }

  if (!/^ORD-\d{4,12}$/.test(code)) {
    return {
      success: false,
      message: 'Código de pedido inválido.',
    };
  }

  try {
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



    return {
      success: true,

      task: adaptTaskForInterface(tasks[0]),
      matchingTasks: tasks.map(adaptTaskForInterface),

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
