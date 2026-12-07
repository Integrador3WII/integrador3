import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getOrderWork, listOrderQuality } from './adminOrders';

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('./supabase', () => ({ supabase: { from, rpc } }));

function result(data: unknown, error: { code: string } | null = null) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    returns: vi.fn().mockResolvedValue({ data, error }),
  };
  return query;
}

beforeEach(() => vi.stubEnv('VITE_SUPABASE_ORDER_WORK_SCHEMA', 'current'));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it('consulta el esquema anterior sin llamar campos o funciones nuevas', async () => {
  vi.stubEnv('VITE_SUPABASE_ORDER_WORK_SCHEMA', 'legacy');
  const tasks = result([]);
  const quality = result([]);
  from.mockReturnValueOnce(tasks).mockReturnValueOnce(quality);

  await expect(getOrderWork('order-id')).resolves.toMatchObject({
    read_only: true,
    tasks: [],
  });
  await expect(listOrderQuality('order-id')).resolves.toEqual([]);
  expect(rpc).not.toHaveBeenCalled();
  expect(quality.select).toHaveBeenCalledExactlyOnceWith(
    'id,result,notes,checked_at,performed_by',
  );
});

it('lee las tareas en consulta cuando el servidor no tiene la función nueva', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
  const query = result([{
    id: 'task-id',
    status: 'completed',
    assigned_to: 'operator-id',
    started_at: null,
    completed_at: '2026-12-04T13:40:00Z',
    item: {
      product_name_snapshot: 'Polera básica QA',
      size_snapshot: 'L',
      color_snapshot: 'Azul',
      quantity: 2,
    },
    operator: { full_name: 'Operario de prueba' },
  }]);
  from.mockReturnValue(query);

  await expect(getOrderWork('order-id')).resolves.toMatchObject({
    read_only: true,
    can_assign: false,
    tasks: [{
      status: 'completed',
      name: 'Polera básica QA',
      assignee: 'Operario de prueba',
    }],
  });
  expect(query.eq).toHaveBeenCalledWith('order_id', 'order-id');
});

it('muestra el historial de calidad aunque falten columnas nuevas', async () => {
  from.mockReturnValueOnce(result(null, { code: '42703' }))
    .mockReturnValueOnce(result(null, { code: '42703' }))
    .mockReturnValueOnce(result([{ id: 'check-id', result: 'approved' }]));

  await expect(listOrderQuality('order-id')).resolves.toEqual([
    { id: 'check-id', result: 'approved' },
  ]);
});

it('propaga errores de permisos sin usar una consulta alternativa', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: '42501' } });

  await expect(getOrderWork('order-id')).rejects.toThrow('No se pudieron consultar');
  expect(from).not.toHaveBeenCalled();
});
