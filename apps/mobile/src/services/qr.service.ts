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
  return /^TF-\d{4}-\d{3,6}$/.test(value);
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
      message:
        'Código inválido. Utiliza el formato TF-2025-048.',
    };
  }

  const task = tasks.find(
    (item) =>
      item.code.toUpperCase() === code &&
      item.operatorId === operatorId
  );

  if (!task) {
    return {
      success: false,
      message:
        'Pedido no encontrado o no autorizado.',
    };
  }

  return {
    success: true,
    task,
  };
}