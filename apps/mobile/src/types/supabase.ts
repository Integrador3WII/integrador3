
/**
 * TextilFlow 2.0
 * Contratos de lectura basados en el esquema de Supabase.
 *
 * Estos tipos no conceden permisos ni realizan conexiones.
 */

export type UUID = string;
export type Timestamp = string;

export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

// ==================================================
// ROLES
// ==================================================

export type AppRole =
  | 'customer'
  | 'operator'
  | 'admin';

// ==================================================
// ESTADOS DE PRODUCCIÓN
// ==================================================

export type ProductionTaskStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'blocked'
  | 'completed';

// ==================================================
// ESTADOS DE PEDIDOS
// ==================================================

export type OrderStatus =
  | 'confirmed'
  | 'in_production'
  | 'quality_check'
  | 'ready'
  | 'delivered'
  | 'cancelled';

// ==================================================
// CONTROL DE CALIDAD
// ==================================================

export type SupabaseQualityResult =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'rework';

// ==================================================
// NOTIFICACIONES
// ==================================================

export type SupabaseNotificationType =
  | 'quote'
  | 'order'
  | 'production'
  | 'quality'
  | 'inventory'
  | 'system';

export type DeliveryMethod =
  | 'pickup'
  | 'delivery';

// ==================================================
// PROFILES
// ==================================================

export interface ProfileRow {
  id: UUID;
  full_name: string | null;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
  avatar_path: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  is_superadmin: boolean;
}

// ==================================================
// PRODUCTION_TASKS
// ==================================================

export interface ProductionTaskRow {
  id: UUID;
  order_id: UUID;
  order_item_id: UUID;
  assigned_to: UUID | null;
  status: ProductionTaskStatus;
  priority: number;
  notes: string | null;
  started_at: Timestamp | null;
  completed_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

// ==================================================
// ORDERS - PROYECCIÓN PARA EL MÓDULO MÓVIL
// ==================================================

export interface MobileOrderRow {
  id: UUID;
  order_number: string;
  status: OrderStatus;
  started_at: Timestamp | null;
  ready_at: Timestamp | null;
  delivered_at: Timestamp | null;
  cancelled_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

// ==================================================
// ORDER_ITEMS - PROYECCIÓN PARA PRODUCCIÓN
// ==================================================

export interface MobileOrderItemRow {
  id: UUID;
  order_id: UUID;
  product_name_snapshot: string;
  sku_snapshot: string;
  color_snapshot: string;
  size_snapshot: string;
  quantity: number;
  preview_path_snapshot: string | null;
}

// ==================================================
// QUALITY_CHECKS
// ==================================================

export interface QualityCheckRow {
  id: UUID;
  order_id: UUID;
  performed_by: UUID | null;
  result: SupabaseQualityResult;
  checklist: Json;
  notes: string | null;
  checked_at: Timestamp;
  created_at: Timestamp;
}

// ==================================================
// NOTIFICATIONS
// ==================================================

export interface NotificationRow {
  id: UUID;
  recipient_id: UUID;
  type: SupabaseNotificationType;
  title: string;
  message: string;
  order_id: UUID | null;
  quote_id: UUID | null;
  read_at: Timestamp | null;
  created_at: Timestamp;
}

// ==================================================
// ORDER_STATUS_HISTORY
// ==================================================

export interface OrderStatusHistoryRow {
  id: UUID;
  order_id: UUID;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: UUID | null;
  note: string | null;
  created_at: Timestamp;
}

// ==================================================
// ETIQUETAS PARA LA INTERFAZ
// ==================================================

export const PRODUCTION_TASK_STATUS_LABELS:
  Record<ProductionTaskStatus, string> = {
    pending: 'Pendiente',
    assigned: 'Asignada',
    in_progress: 'En producción',
    blocked: 'Bloqueada',
    completed: 'Producción completada',
  };

export const ORDER_STATUS_LABELS:
  Record<OrderStatus, string> = {
    confirmed: 'Confirmado',
    in_production: 'En producción',
    quality_check: 'Control de calidad',
    ready: 'Listo',
    delivered: 'Entregado',
    cancelled: 'Cancelado',
  };

export const SUPABASE_QUALITY_LABELS:
  Record<SupabaseQualityResult, string> = {
    pending: 'Pendiente de autorización',
    approved: 'Aprobado',
    rejected: 'Rechazado',
    rework: 'Requiere correcciones',
  };

export const SUPABASE_NOTIFICATION_LABELS:
  Record<SupabaseNotificationType, string> = {
    quote: 'Cotización',
    order: 'Pedido',
    production: 'Producción',
    quality: 'Control de calidad',
    inventory: 'Inventario',
    system: 'Sistema',
  };
