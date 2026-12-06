import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  supabase: { current: null as any },
}));

vi.mock('./supabase', () => ({
  get supabase() {
    return mocks.supabase.current;
  },
}));

import {
  displayStatus,
  displayAmount,
  orderDateBounds,
  transitionOrder,
  orderStates,
  allowedOrderTransitions,
  listAdminOrders,
  listOrderHistory,
  getAdminOrder,
} from './adminOrders';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.supabase.current = null;
});

describe('adminOrders.ts - formatos y estados', () => {
  it('devuelve el nombre del estado confirmado', () => {
    expect(displayStatus('confirmed')).toBe('Confirmado');
  });

  it('devuelve el nombre de un estado conocido', () => {
    expect(displayStatus('delivered')).toBe('Entregado');
  });

  it('devuelve el valor original si el estado es desconocido', () => {
    expect(displayStatus('custom_status')).toBe('custom_status');
  });

  it('devuelve Sin estado cuando el valor es nulo', () => {
    expect(displayStatus(null)).toBe('Sin estado');
  });

  it('formatea un importe numérico en bolivianos', () => {
    const expected = new Intl.NumberFormat('es-BO', {
      style: 'currency',
      currency: 'BOB',
    }).format(150);

    expect(displayAmount(150)).toBe(expected);
  });

  it('formatea un importe recibido como texto', () => {
    const expected = new Intl.NumberFormat('es-BO', {
      style: 'currency',
      currency: 'BOB',
    }).format(250.5);

    expect(displayAmount('250.5')).toBe(expected);
  });

  it.each([null, undefined, '', 'abc', NaN, Infinity, {}, true])(
    'rechaza importes no válidos: %s',
    (value) => {
      expect(displayAmount(value)).toBe('No disponible');
    },
  );

  it('devuelve los estados y transiciones permitidos', () => {
    expect(orderStates.confirmed).toBe('Confirmado');
    expect(allowedOrderTransitions.confirmed).toContain('in_production');
    expect(allowedOrderTransitions.ready).toContain('delivered');
    expect(allowedOrderTransitions.delivered).toEqual([]);
  });
});

describe('adminOrders.ts - fechas', () => {
  it('calcula los límites de una fecha inicial y final', () => {
    const result = orderDateBounds({
      from: '2026-12-01',
      until: '2026-12-03',
    });

    expect(result.lower).toBe(new Date('2026-12-01T00:00:00-04:00').toISOString());
    expect(result.upper).toBe(
      new Date(new Date('2026-12-03T00:00:00-04:00').getTime() + 86400000).toISOString(),
    );
  });

  it('permite consultar sin límites de fechas', () => {
    expect(orderDateBounds({})).toEqual({
      lower: undefined,
      upper: undefined,
    });
  });

  it('rechaza una fecha inicial posterior a la final', () => {
    expect(() =>
      orderDateBounds({
        from: '2026-12-05',
        until: '2026-12-01',
      }),
    ).toThrow(/fecha inicial/i);
  });
});

describe('adminOrders.ts - cambio de estado', () => {
  it('rechaza la operación cuando Supabase no está configurado', async () => {
    await expect(
      transitionOrder('order-1', 'in_production', ''),
    ).rejects.toThrow(/conexi/i);
  });

  it('rechaza una cancelación sin motivo suficiente', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };

    await expect(
      transitionOrder('order-1', 'cancelled', 'no'),
    ).rejects.toThrow(/cancelación requiere/i);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('rechaza notas que superan los 500 caracteres', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };

    await expect(
      transitionOrder('order-1', 'in_production', 'a'.repeat(501)),
    ).rejects.toThrow(/cancelación requiere/i);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('ejecuta correctamente el cambio de estado', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({ error: null });

    await expect(
      transitionOrder('order-1', 'in_production', '  Iniciar producción  '),
    ).resolves.toBeUndefined();

    expect(mocks.rpc).toHaveBeenCalledWith('transition_order_status', {
      p_order_id: 'order-1',
      p_new_status: 'in_production',
      p_note: 'Iniciar producción',
    });
  });

  it('envía null cuando la nota está vacía', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({ error: null });

    await transitionOrder('order-1', 'in_production', '   ');

    expect(mocks.rpc).toHaveBeenCalledWith('transition_order_status', {
      p_order_id: 'order-1',
      p_new_status: 'in_production',
      p_note: null,
    });
  });

  it('muestra el mensaje específico para errores de validación de Supabase', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({
      error: { code: 'P0001', message: 'Transición no permitida' },
    });

    await expect(
      transitionOrder('order-1', 'delivered', ''),
    ).rejects.toThrow('Transición no permitida');
  });

  it('muestra un mensaje general para errores inesperados', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({
      error: { code: '500', message: 'Error interno' },
    });

    await expect(
      transitionOrder('order-1', 'in_production', ''),
    ).rejects.toThrow(/No se pudo cambiar el estado/i);
  });
});
function makeOrderQuery(result: any) {
  const query: any = {};

  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.ilike = vi.fn(() => query);
  query.gte = vi.fn(() => query);
  query.lt = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.range = vi.fn(() => Promise.resolve(result));
  query.single = vi.fn(() => Promise.resolve(result));
  query.then = (resolve: any, reject: any) =>
    Promise.resolve(result).then(resolve, reject);

  return query;
}

describe('adminOrders.ts - listado de pedidos', () => {
  it('rechaza la consulta si Supabase no está configurado', async () => {
    await expect(listAdminOrders(0, '')).rejects.toThrow(/conexi/i);
  });

  it('rechaza un identificador que no es un UUID completo', async () => {
    mocks.supabase.current = {
      from: vi.fn(),
    };

    await expect(
      listAdminOrders(0, 'pedido-invalido'),
    ).rejects.toThrow(/UUID/i);

    expect(mocks.supabase.current.from).not.toHaveBeenCalled();
  });

  it('consulta pedidos aplicando búsqueda y filtros', async () => {
    const rows = [{ id: 'order-1' }];
    const query = makeOrderQuery({
      data: rows,
      count: 1,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    const uuid = '123e4567-e89b-12d3-a456-426614174000';

    await expect(
      listAdminOrders(1, uuid, {
        status: 'confirmed',
        customer: 'A%B_C',
        from: '2026-12-01',
        until: '2026-12-03',
      }),
    ).resolves.toEqual({ rows, count: 1 });

    expect(query.eq).toHaveBeenCalledWith('id', uuid);
    expect(query.eq).toHaveBeenCalledWith('status', 'confirmed');
    expect(query.ilike).toHaveBeenCalledWith(
      'customer.full_name',
      '%A\\%B\\_C%',
    );
    expect(query.gte).toHaveBeenCalledWith(
      'created_at',
      new Date('2026-12-01T00:00:00-04:00').toISOString(),
    );
    expect(query.lt).toHaveBeenCalledWith(
      'created_at',
      new Date(
        new Date('2026-12-03T00:00:00-04:00').getTime() + 86400000,
      ).toISOString(),
    );
    expect(query.range).toHaveBeenCalled();
  });

  it('consulta pedidos sin filtros y maneja resultados nulos', async () => {
    const query = makeOrderQuery({
      data: null,
      count: null,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(listAdminOrders(0, '')).resolves.toEqual({
      rows: [],
      count: 0,
    });

    expect(query.eq).not.toHaveBeenCalled();
    expect(query.ilike).not.toHaveBeenCalled();
    expect(query.gte).not.toHaveBeenCalled();
    expect(query.lt).not.toHaveBeenCalled();
  });

  it('muestra un error cuando falla la consulta de pedidos', async () => {
    const query = makeOrderQuery({
      data: null,
      count: null,
      error: { code: '500' },
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(listAdminOrders(0, '')).rejects.toThrow(
      /No se pudieron consultar los pedidos/i,
    );
  });
});

describe('adminOrders.ts - historial de pedidos', () => {
  it('rechaza la consulta si Supabase no está configurado', async () => {
    await expect(listOrderHistory('order-1', 0)).rejects.toThrow(
      /conexi/i,
    );
  });

  it('consulta el historial y devuelve sus resultados', async () => {
    const rows = [{ id: 'history-1', to_status: 'confirmed' }];
    const query = makeOrderQuery({
      data: rows,
      count: 1,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(
      listOrderHistory('order-1', 0),
    ).resolves.toEqual({ rows, count: 1 });

    expect(mocks.supabase.current.from).toHaveBeenCalledWith(
      'order_status_history',
    );
    expect(query.eq).toHaveBeenCalledWith('order_id', 'order-1');
    expect(query.range).toHaveBeenCalled();
  });

  it('muestra un error cuando falla la consulta del historial', async () => {
    const query = makeOrderQuery({
      data: null,
      count: null,
      error: { code: '500' },
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(
      listOrderHistory('order-1', 0),
    ).rejects.toThrow(/consultar el historial/i);
  });
});

describe('adminOrders.ts - detalle de pedidos', () => {
  it('rechaza la consulta si Supabase no está configurado', async () => {
    await expect(getAdminOrder('order-1')).rejects.toThrow(/conexi/i);
  });

  it('obtiene el pedido, sus artículos y materiales', async () => {
    const order = { id: 'order-1', status: 'confirmed' };
    const items = [{ id: 'item-1', quantity: 2 }];
    const materials = [{ id: 'material-1', planned_quantity: 5 }];

    const results = [order, items, materials];
    let index = 0;

    mocks.supabase.current = {
      from: vi.fn(() => {
        const data = results[index++];

        return makeOrderQuery({
          data,
          error: null,
        });
      }),
    };

    await expect(getAdminOrder('order-1')).resolves.toEqual({
      order,
      items,
      materials,
    });

    expect(mocks.supabase.current.from).toHaveBeenCalledTimes(3);
  });

  it('rechaza el detalle cuando falla alguna consulta', async () => {
    let index = 0;

    mocks.supabase.current = {
      from: vi.fn(() => {
        index++;

        return makeOrderQuery({
          data: null,
          error: index === 2 ? { code: '500' } : null,
        });
      }),
    };

    await expect(getAdminOrder('order-1')).rejects.toThrow(
      /detalle completo/i,
    );
  });
});




