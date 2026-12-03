
import type { TaskStatus } from '../types/task';

// ==========================================
// TEXTILFLOW - RUTAS CENTRALIZADAS
// ==========================================

export const ROUTES = {

  // AUTENTICACIÓN

  login: '/login',

  // NAVEGACIÓN PRINCIPAL

  home: '/(operator)/home',

  tasks: '/(operator)/tasks',

  qr: '/(operator)/qr',

  // CUENTA DEL OPERADOR

  profile: '/(operator)/profile',

  notifications: '/(operator)/notifications',

  // PRODUCCIÓN

  orderDetail: '/(operator)/orders/[id]',

  // CONTROL DE CALIDAD

  quality: '/(operator)/quality/[id]',

  inspections: '/(operator)/inspections/[id]',

} as const;

// ==========================================
// TIPOS DE NAVEGACIÓN
// ==========================================

export type MainTab =
  | 'home'
  | 'tasks'
  | 'qr';

export type TaskFilter =
  | 'all'
  | TaskStatus;

// ==========================================
// RUTAS DE NAVEGACIÓN PRINCIPAL
// ==========================================

export const MAIN_TAB_ROUTES = {

  home: ROUTES.home,

  tasks: ROUTES.tasks,

  qr: ROUTES.qr,

} as const;

// ==========================================
// VALIDAR IDENTIFICADOR
// ==========================================

function validateId(id: string): string {

  const value = id.trim();

  if (!value) {

    throw new Error(
      'El identificador del pedido es obligatorio.'
    );

  }

  return value;

}

// ==========================================
// DETALLE DEL PEDIDO
// ==========================================

export function orderRoute(id: string) {

  return {

    pathname: ROUTES.orderDetail,

    params: {
      id: validateId(id),
    },

  } as const;

}

// ==========================================
// CONTROL DE CALIDAD
// ==========================================

export function qualityRoute(id: string) {

  return {

    pathname: ROUTES.quality,

    params: {
      id: validateId(id),
    },

  } as const;

}

// ==========================================
// HISTORIAL DE INSPECCIONES
// ==========================================

export function inspectionsRoute(id: string) {

  return {

    pathname: ROUTES.inspections,

    params: {
      id: validateId(id),
    },

  } as const;

}

// ==========================================
// TAREAS CON FILTRO
// ==========================================

export function tasksRoute(
  filter: TaskFilter = 'all'
) {

  return {

    pathname: ROUTES.tasks,

    params: {
      filter,
    },

  } as const;

}
