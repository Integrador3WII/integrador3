
import { describe, test, expect } from '@jest/globals';
import {
  canAccessOperatorApp,
  adaptOperatorProfile,
  isTaskAssignedToOperator,
  adaptProductionTask,
  adaptQualityCheck,
  adaptNotification,
  adaptOrderHistory,
} from '../../../src/adapters/supabase.adapter';

import type {
  ProfileRow,
  ProductionTaskRow,
  MobileOrderRow,
  MobileOrderItemRow,
  QualityCheckRow,
  NotificationRow,
  OrderStatusHistoryRow,
} from '../../../src/types/supabase';

const DATE = '2026-12-03T12:00:00Z';

const OPERATOR_ID = 'operator-001';

const PROFILE: ProfileRow = {
  id: OPERATOR_ID,
  full_name: 'Carlos Mendoza',
  phone: null,
  role: 'operator',
  is_active: true,
  avatar_path: null,
  created_at: DATE,
  updated_at: DATE,
  is_superadmin: false,
};

const TASK: ProductionTaskRow = {
  id: 'task-001',
  order_id: 'order-001',
  order_item_id: 'item-001',
  assigned_to: OPERATOR_ID,
  status: 'assigned',
  priority: 3,
  notes: null,
  started_at: null,
  completed_at: null,
  created_at: DATE,
  updated_at: DATE,
};

const ORDER: MobileOrderRow = {
  id: 'order-001',
  order_number: 'ORD-000001',
  status: 'confirmed',
  started_at: null,
  ready_at: null,
  delivered_at: null,
  cancelled_at: null,
  created_at: DATE,
  updated_at: DATE,
};

const ITEM: MobileOrderItemRow = {
  id: 'item-001',
  order_id: 'order-001',
  product_name_snapshot: 'Polos corporativos',
  sku_snapshot: 'POLO-001',
  color_snapshot: 'Azul',
  size_snapshot: 'M',
  quantity: 50,
  preview_path_snapshot: null,
};

const QUALITY: QualityCheckRow = {
  id: 'quality-001',
  order_id: ORDER.id,
  performed_by: OPERATOR_ID,
  result: 'pending',
  checklist: {},
  notes: null,
  checked_at: DATE,
  created_at: DATE,
};

const NOTIFICATION: NotificationRow = {
  id: 'notification-001',
  recipient_id: OPERATOR_ID,
  type: 'production',
  title: 'Nueva tarea',
  message: 'Tienes una tarea asignada.',
  order_id: ORDER.id,
  quote_id: null,
  read_at: null,
  created_at: DATE,
};

const HISTORY: OrderStatusHistoryRow = {
  id: 'history-001',
  order_id: ORDER.id,
  from_status: 'confirmed',
  to_status: 'in_production',
  changed_by: OPERATOR_ID,
  note: null,
  created_at: DATE,
};

describe('Adaptadores Supabase - TextilFlow', () => {

  describe('Autorización de operadores', () => {

    test('SUP-01: permite operador activo', () => {
      expect(
        canAccessOperatorApp(PROFILE, OPERATOR_ID),
      ).toBe(true);
    });

    test('SUP-02: rechaza operador inactivo', () => {
      expect(
        canAccessOperatorApp({
          ...PROFILE,
          is_active: false,
        }, OPERATOR_ID),
      ).toBe(false);
    });

    test('SUP-03: rechaza cliente', () => {
      expect(
        canAccessOperatorApp({
          ...PROFILE,
          role: 'customer',
        }, OPERATOR_ID),
      ).toBe(false);
    });

    test('SUP-04: rechaza administrador', () => {
      expect(
        canAccessOperatorApp({
          ...PROFILE,
          role: 'admin',
        }, OPERATOR_ID),
      ).toBe(false);
    });

    test('SUP-05: rechaza superadministrador', () => {
      expect(
        canAccessOperatorApp({
          ...PROFILE,
          is_superadmin: true,
        }, OPERATOR_ID),
      ).toBe(false);
    });

    test('SUP-06: rechaza perfil inexistente', () => {
      expect(
        canAccessOperatorApp(null, OPERATOR_ID),
      ).toBe(false);
    });

    test('SUP-07: rechaza identidad diferente', () => {
      expect(
        canAccessOperatorApp(PROFILE, 'otro-usuario'),
      ).toBe(false);
    });

    test('SUP-08: rechaza sesión sin identidad', () => {
      expect(
        canAccessOperatorApp(PROFILE, ''),
      ).toBe(false);
    });

  });

  describe('Adaptador de perfil', () => {

    test('SUP-09: convierte perfil correctamente', () => {
      const result = adaptOperatorProfile(
        PROFILE,
        OPERATOR_ID,
        'carlos@example.com',
      );

      expect(result).toEqual({
        id: OPERATOR_ID,
        fullName: 'Carlos Mendoza',
        email: 'carlos@example.com',
        role: 'operator',
        isActive: true,
        initials: 'CM',
      });
    });

    test('SUP-10: admite nombre nulo', () => {
      const result = adaptOperatorProfile(
        { ...PROFILE, full_name: null },
        OPERATOR_ID,
        'carlos@example.com',
      );

      expect(result.fullName).toBe('Operador');
    });

    test('SUP-11: rechaza correo vacío', () => {
      expect(() =>
        adaptOperatorProfile(
          PROFILE,
          OPERATOR_ID,
          '   ',
        ),
      ).toThrow();
    });

    test('SUP-12: rechaza perfil no autorizado', () => {
      expect(() =>
        adaptOperatorProfile(
          { ...PROFILE, is_active: false },
          OPERATOR_ID,
          'carlos@example.com',
        ),
      ).toThrow();
    });

  });

  describe('Asignación de tareas', () => {

    test('SUP-13: reconoce tarea propia', () => {
      expect(
        isTaskAssignedToOperator(TASK, OPERATOR_ID),
      ).toBe(true);
    });

    test('SUP-14: rechaza tarea ajena', () => {
      expect(
        isTaskAssignedToOperator(TASK, 'otro'),
      ).toBe(false);
    });

    test('SUP-15: rechaza tarea sin asignación', () => {
      expect(
        isTaskAssignedToOperator(
          { ...TASK, assigned_to: null },
          OPERATOR_ID,
        ),
      ).toBe(false);
    });

    test('SUP-16: rechaza operador vacío', () => {
      expect(
        isTaskAssignedToOperator(TASK, ''),
      ).toBe(false);
    });

  });

  describe('Adaptador de producción', () => {

    test('SUP-17: convierte tarea correctamente', () => {
      const result = adaptProductionTask(
        TASK, ORDER, ITEM, OPERATOR_ID,
      );

      expect(result.id).toBe(TASK.id);
      expect(result.orderCode).toBe('ORD-000001');
      expect(result.title).toBe('Polos corporativos');
      expect(result.quantity).toBe(50);
      expect(result.priority).toBe(3);
      expect(result.color).toBe('Azul');
      expect(result.size).toBe('M');
    });

    test('SUP-18: separa estado de tarea y pedido', () => {
      const result = adaptProductionTask(
        { ...TASK, status: 'completed' },
        { ...ORDER, status: 'quality_check' },
        ITEM,
        OPERATOR_ID,
      );

      expect(result.status).toBe('completed');
      expect(result.orderStatus).toBe('quality_check');
    });

    test('SUP-19: rechaza tarea ajena', () => {
      expect(() =>
        adaptProductionTask(
          TASK, ORDER, ITEM, 'otro',
        ),
      ).toThrow();
    });

    test('SUP-20: rechaza pedido inconsistente', () => {
      expect(() =>
        adaptProductionTask(
          TASK,
          { ...ORDER, id: 'otro-pedido' },
          ITEM,
          OPERATOR_ID,
        ),
      ).toThrow();
    });

    test('SUP-21: rechaza artículo inconsistente', () => {
      expect(() =>
        adaptProductionTask(
          TASK,
          ORDER,
          { ...ITEM, id: 'otro-articulo' },
          OPERATOR_ID,
        ),
      ).toThrow();
    });

    test('SUP-22: rechaza artículo de otro pedido', () => {
      expect(() =>
        adaptProductionTask(
          TASK,
          ORDER,
          { ...ITEM, order_id: 'otro-pedido' },
          OPERATOR_ID,
        ),
      ).toThrow();
    });

  });

  describe('Control de calidad', () => {

    test('SUP-23: conserva resultado pendiente', () => {
      const result = adaptQualityCheck(QUALITY);

      expect(result.result).toBe('pending');
      expect(result.observation).toBe('');
      expect(result.orderId).toBe(ORDER.id);
    });

    test('SUP-24: conserva resultado aprobado', () => {
      const result = adaptQualityCheck({
        ...QUALITY,
        result: 'approved',
      });

      expect(result.result).toBe('approved');
    });

    test('SUP-25: conserva correcciones requeridas', () => {
      const result = adaptQualityCheck({
        ...QUALITY,
        result: 'rework',
        notes: 'Corregir costuras.',
      });

      expect(result.result).toBe('rework');
      expect(result.observation).toBe(
        'Corregir costuras.',
      );
    });

  });

  describe('Notificaciones', () => {

    test('SUP-26: convierte notificación sin leer', () => {
      const result = adaptNotification(
        NOTIFICATION,
        OPERATOR_ID,
      );

      expect(result.isRead).toBe(false);
      expect(result.readAt).toBeNull();
      expect(result.type).toBe('production');
    });

    test('SUP-27: convierte notificación leída', () => {
      const result = adaptNotification({
        ...NOTIFICATION,
        read_at: DATE,
      }, OPERATOR_ID);

      expect(result.isRead).toBe(true);
      expect(result.readAt).toBe(DATE);
    });

    test('SUP-28: rechaza notificación ajena', () => {
      expect(() =>
        adaptNotification(
          NOTIFICATION,
          'otro-operador',
        ),
      ).toThrow();
    });

  });

  describe('Historial de pedidos', () => {

    test('SUP-29: conserva transición de pedido', () => {
      const result = adaptOrderHistory(HISTORY);

      expect(result.previousStatus).toBe('confirmed');
      expect(result.newStatus).toBe('in_production');
      expect(result.changedBy).toBe(OPERATOR_ID);
    });

    test('SUP-30: admite estado inicial y nota nula', () => {
      const result = adaptOrderHistory({
        ...HISTORY,
        from_status: null,
        note: null,
      });

      expect(result.previousStatus).toBeNull();
      expect(result.observation).toBe('');
    });

  });

});
