
import {
  describe,
  expect,
  test,
} from '@jest/globals';

import {
  ROUTES,
  MAIN_TAB_ROUTES,
  orderRoute,
  qualityRoute,
  inspectionsRoute,
  tasksRoute,
} from '../../../src/navigation/routes';

import type {
  TaskStatus,
} from '../../../src/types/task';

// ==========================================
// 1. RUTAS PRINCIPALES
// 10 PRUEBAS
// ==========================================

describe('navigation - rutas principales', () => {

  test('NAV-01: ruta de inicio de sesión', () => {
    expect(ROUTES.login).toBe('/login');
  });

  test('NAV-02: ruta del panel principal', () => {
    expect(ROUTES.home).toBe('/(operator)/home');
  });

  test('NAV-03: ruta de tareas', () => {
    expect(ROUTES.tasks).toBe('/(operator)/tasks');
  });

  test('NAV-04: ruta del escáner QR', () => {
    expect(ROUTES.qr).toBe('/(operator)/qr');
  });

  test('NAV-05: ruta del perfil', () => {
    expect(ROUTES.profile).toBe('/(operator)/profile');
  });

  test('NAV-06: ruta de notificaciones', () => {
    expect(ROUTES.notifications)
      .toBe('/(operator)/notifications');
  });

  test('NAV-07: ruta del detalle del pedido', () => {
    expect(ROUTES.orderDetail)
      .toBe('/(operator)/orders/[id]');
  });

  test('NAV-08: ruta de control de calidad', () => {
    expect(ROUTES.quality)
      .toBe('/(operator)/quality/[id]');
  });

  test('NAV-09: ruta del historial de inspecciones', () => {
    expect(ROUTES.inspections)
      .toBe('/(operator)/inspections/[id]');
  });

  test('NAV-10: todas las rutas son diferentes', () => {
    const routes = Object.values(ROUTES);

    expect(new Set(routes).size)
      .toBe(routes.length);
  });

});

// ==========================================
// 2. NAVEGACIÓN PRINCIPAL
// 5 PRUEBAS
// ==========================================

describe('navigation - pestañas principales', () => {

  test('NAV-11: pestaña Inicio', () => {
    expect(MAIN_TAB_ROUTES.home)
      .toBe(ROUTES.home);
  });

  test('NAV-12: pestaña Mis tareas', () => {
    expect(MAIN_TAB_ROUTES.tasks)
      .toBe(ROUTES.tasks);
  });

  test('NAV-13: pestaña Escanear QR', () => {
    expect(MAIN_TAB_ROUTES.qr)
      .toBe(ROUTES.qr);
  });

  test('NAV-14: existen tres pestañas principales', () => {
    expect(Object.keys(MAIN_TAB_ROUTES))
      .toHaveLength(3);
  });

  test('NAV-15: las pestañas tienen rutas diferentes', () => {
    const routes = Object.values(
      MAIN_TAB_ROUTES
    );

    expect(new Set(routes).size)
      .toBe(3);
  });

});

// ==========================================
// 3. DETALLE DE PEDIDOS
// 6 PRUEBAS
// ==========================================

describe('navigation - detalle del pedido', () => {

  test('NAV-16: genera la ruta del pedido', () => {
    expect(orderRoute('1')).toEqual({
      pathname: ROUTES.orderDetail,
      params: { id: '1' },
    });
  });

  test('NAV-17: conserva identificadores alfanuméricos', () => {
    expect(orderRoute('order-001').params.id)
      .toBe('order-001');
  });

  test('NAV-18: conserva identificadores UUID', () => {
    const id =
      '12345678-1234-4234-8234-123456789abc';

    expect(orderRoute(id).params.id)
      .toBe(id);
  });

  test('NAV-19: elimina espacios del identificador', () => {
    expect(orderRoute('  1  ').params.id)
      .toBe('1');
  });

  test('NAV-20: rechaza identificadores vacíos', () => {
    expect(() => orderRoute(''))
      .toThrow();
  });

  test('NAV-21: rechaza identificadores con solo espacios', () => {
    expect(() => orderRoute('   '))
      .toThrow();
  });

});

// ==========================================
// 4. CONTROL DE CALIDAD
// 5 PRUEBAS
// ==========================================

describe('navigation - control de calidad', () => {

  test('NAV-22: genera la ruta de calidad', () => {
    expect(qualityRoute('3')).toEqual({
      pathname: ROUTES.quality,
      params: { id: '3' },
    });
  });

  test('NAV-23: conserva el identificador del pedido', () => {
    expect(
      qualityRoute('order-003').params.id
    ).toBe('order-003');
  });

  test('NAV-24: normaliza espacios', () => {
    expect(qualityRoute('  3  ').params.id)
      .toBe('3');
  });

  test('NAV-25: rechaza identificadores vacíos', () => {
    expect(() => qualityRoute(''))
      .toThrow();
  });

  test('NAV-26: rechaza identificadores con espacios', () => {
    expect(() => qualityRoute('   '))
      .toThrow();
  });

});

// ==========================================
// 5. HISTORIAL DE INSPECCIONES
// 5 PRUEBAS
// ==========================================

describe('navigation - inspecciones', () => {

  test('NAV-27: genera la ruta de inspecciones', () => {
    expect(inspectionsRoute('3')).toEqual({
      pathname: ROUTES.inspections,
      params: { id: '3' },
    });
  });

  test('NAV-28: conserva el identificador del pedido', () => {
    expect(
      inspectionsRoute('order-003').params.id
    ).toBe('order-003');
  });

  test('NAV-29: normaliza espacios', () => {
    expect(
      inspectionsRoute('  3  ').params.id
    ).toBe('3');
  });

  test('NAV-30: rechaza identificadores vacíos', () => {
    expect(() => inspectionsRoute(''))
      .toThrow();
  });

  test('NAV-31: rechaza identificadores con solo espacios', () => {
    expect(() => inspectionsRoute('   '))
      .toThrow();
  });

});

// ==========================================
// 6. FILTROS DE TAREAS
// 6 PRUEBAS
// ==========================================

describe('navigation - filtros de tareas', () => {

  test('NAV-32: utiliza todas las tareas por defecto', () => {
    expect(tasksRoute()).toEqual({
      pathname: ROUTES.tasks,
      params: { filter: 'all' },
    });
  });

  test('NAV-33: permite seleccionar todas las tareas', () => {
    expect(tasksRoute('all').params.filter)
      .toBe('all');
  });

  const statuses: TaskStatus[] = [
    'pending',
    'production',
    'review',
    'completed',
  ];

  test.each(statuses)(
    'Genera correctamente el filtro %s',
    (status) => {
      expect(tasksRoute(status)).toEqual({
        pathname: ROUTES.tasks,
        params: { filter: status },
      });
    }
  );

});

// ==========================================
// 7. INTEGRIDAD DE RUTAS
// 3 PRUEBAS
// ==========================================

describe('navigation - integridad', () => {

  test('NAV-38: genera parámetros independientes', () => {
    const first = orderRoute('1');
    const second = orderRoute('2');

    expect(first.params.id).toBe('1');
    expect(second.params.id).toBe('2');

    expect(first.params)
      .not.toBe(second.params);
  });

  test('NAV-39: conserva el pedido entre detalle, calidad e inspecciones', () => {
    const id = 'order-003';

    expect(orderRoute(id).params.id)
      .toBe(id);

    expect(qualityRoute(id).params.id)
      .toBe(id);

    expect(inspectionsRoute(id).params.id)
      .toBe(id);
  });

  test('NAV-40: distingue las tres pantallas dinámicas', () => {
    const routes = [
      orderRoute('1').pathname,
      qualityRoute('1').pathname,
      inspectionsRoute('1').pathname,
    ];

    expect(new Set(routes).size)
      .toBe(3);
  });

});
