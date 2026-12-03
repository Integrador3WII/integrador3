
import type {
  AccessibilityState,
} from 'react-native';

// ==========================================
// CONFIGURACIÓN DE ACCESIBILIDAD
// ==========================================

export const ACCESSIBILITY = {

  minTouchTarget: 48,

  hitSlop: {

    top: 8,

    bottom: 8,

    left: 8,

    right: 8,

  },

  labels: {

    back: 'Regresar a la pantalla anterior',

    home: 'Ir al inicio',

    tasks: 'Ver mis tareas',

    qr: 'Escanear código QR',

    profile: 'Abrir perfil del operador',

    notifications: 'Abrir notificaciones',

    close: 'Cerrar ventana',

    logout: 'Cerrar sesión',

    camera: 'Abrir cámara',

    closeCamera: 'Cerrar cámara',

    gallery: 'Seleccionar imagen de la galería',

    retry: 'Volver a intentar',

    search: 'Buscar pedido',

    password: 'Contraseña',

    email: 'Correo electrónico',

  },

} as const;

// ==========================================
// ESTADO ACCESIBLE DE LOS BOTONES
// ==========================================

export function getButtonAccessibilityState(

  disabled = false,

  loading = false,

): AccessibilityState {

  return {

    disabled: disabled || loading,

    busy: loading,

  };

}

// ==========================================
// ETIQUETA DE NOTIFICACIONES
// ==========================================

export function getNotificationLabel(

  unreadCount: number

): string {

  if (unreadCount <= 0) {

    return 'Notificaciones, sin avisos pendientes';

  }

  if (unreadCount === 1) {

    return 'Notificaciones, un aviso sin leer';

  }

  return `Notificaciones, ${unreadCount} avisos sin leer`;

}

// ==========================================
// ETIQUETA DE PEDIDOS
// ==========================================

export function getTaskAccessibilityLabel(

  code: string,

  title: string,

  status: string,

): string {

  return `Pedido ${code}, ${title}, estado ${status}`;

}

// ==========================================
// ETIQUETA DE CONTRASEÑA
// ==========================================

export function getPasswordVisibilityLabel(

  visible: boolean

): string {

  return visible

    ? 'Ocultar contraseña'

    : 'Mostrar contraseña';

}
