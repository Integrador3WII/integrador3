
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import OrderManagement from './OrderManagement';
import * as api from '../lib/adminOrders';

vi.mock('./CatalogShared', async original => ({
  ...await original<typeof import('./CatalogShared')>(),
  CatalogGate: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../lib/adminOrders', async original => ({
  ...await original<typeof import('../lib/adminOrders')>(),
  listAdminOrders: vi.fn(),
  getAdminOrder: vi.fn(),
  listOrderHistory: vi.fn(),
  transitionOrder: vi.fn(),
}));

afterEach(cleanup);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.listOrderHistory).mockResolvedValue({ rows: [], count: 0 });
});

it('muestra un estado vacío cuando no hay pedidos', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  expect(await screen.findByText('No hay pedidos para esta consulta.')).toBeInTheDocument();
});

it('permite recuperar un listado tras un fallo de conexión', async () => {
  vi.mocked(api.listAdminOrders)
    .mockRejectedValueOnce(new Error('Sin conexión'))
    .mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('No hay pedidos para esta consulta.')).toBeInTheDocument();
});

it('abre el detalle y presenta el precio histórico', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-1', status: 'confirmed', total: 100 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: { id: 'pedido-1', total: 100 },
    items: [{ id: 'item', product_name_snapshot: 'Polera histórica', unit_price: 50, quantity: 2 }],
    materials: [],
  });

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  expect(await screen.findByText('Polera histórica')).toBeInTheDocument();
  expect(screen.getAllByText('Confirmado').length).toBeGreaterThan(0);
  expect(screen.getByText(/Subtotal:.*Total:/).textContent).toContain(api.displayAmount(100));
  expect(api.getAdminOrder).toHaveBeenCalledWith('pedido-1');
});

it('recupera el historial después de un error y muestra la observación registrada', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-2', status: 'in_production', total: 50 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: { id: 'pedido-2', total: 50 },
    items: [],
    materials: [],
  });

  vi.mocked(api.listOrderHistory)
    .mockRejectedValueOnce(new Error('Historial temporalmente inaccesible'))
    .mockResolvedValue({
      rows: [{
        id: 'history-1',
        from_status: 'confirmed',
        to_status: 'in_production',
        note: 'Inicio autorizado por taller',
        created_at: '2026-11-01T15:00:00Z',
      }],
      count: 1,
    });

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar historial' }));

  expect(await screen.findByText('Inicio autorizado por taller')).toBeInTheDocument();
  expect(screen.getByText('Confirmado → En producción')).toBeInTheDocument();
  expect(api.listOrderHistory).toHaveBeenLastCalledWith('pedido-2', 0);
});

it('no confunde estados desconocidos con pedidos pendientes', () => {
  expect(api.displayStatus('future_state')).toBe('future_state');
  expect(api.displayAmount(null)).toBe('No disponible');
  expect(api.displayAmount('invalid')).toBe('No disponible');
});

it('incluye el día final completo según horario de Bolivia', () => {
  expect(api.orderDateBounds({
    from: '2026-10-31',
    until: '2026-10-31',
  })).toEqual({
    lower: '2026-10-31T04:00:00.000Z',
    upper: '2026-11-01T04:00:00.000Z',
  });

  expect(() => api.orderDateBounds({
    from: '2026-11-01',
    until: '2026-10-31',
  })).toThrow(/fecha inicial/);
});

it('envía el filtro de estado y reinicia la página', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  await screen.findByText('No hay pedidos para esta consulta.');

  fireEvent.change(screen.getByLabelText('Estado'), {
    target: { value: 'quality_check' },
  });

  await screen.findByText('No hay pedidos para esta consulta.');

  expect(api.listAdminOrders).toHaveBeenLastCalledWith(0, '', {
    status: 'quality_check',
  });
});

it('mantiene el diálogo y explica un cambio rechazado por el servidor', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-3', status: 'confirmed', total: 50 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: { id: 'pedido-3', status: 'confirmed', total: 50 },
    items: [],
    materials: [],
  });

  vi.mocked(api.transitionOrder).mockRejectedValue(
    new Error('Estado actualizado por otra persona'),
  );

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  fireEvent.change(await screen.findByLabelText('Nuevo estado'), {
    target: { value: 'in_production' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

  expect(
    await screen.findByText('Estado actualizado por otra persona'),
  ).toHaveAttribute('role', 'alert');

  expect(screen.getByRole('dialog')).toBeInTheDocument();

  expect(api.transitionOrder).toHaveBeenCalledWith(
    'pedido-3',
    'in_production',
    '',
  );
});

it('busca pedidos mediante un UUID completo', async () => {
  const uuid = '123e4567-e89b-12d3-a456-426614174000';

  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  await screen.findByText('No hay pedidos para esta consulta.');

  fireEvent.change(screen.getByLabelText('Número o identificador del pedido'), {
    target: { value: uuid },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

  await screen.findByText('No hay pedidos para esta consulta.');

  expect(api.listAdminOrders).toHaveBeenLastCalledWith(0, uuid, {});
});

it('aplica filtros de cliente y fechas', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  await screen.findByText('No hay pedidos para esta consulta.');

  fireEvent.change(screen.getByLabelText('Cliente'), {
    target: { value: 'Ana' },
  });

  fireEvent.change(screen.getByLabelText('Desde (Bolivia)'), {
    target: { value: '2026-10-01' },
  });

  fireEvent.change(screen.getByLabelText('Hasta (Bolivia)'), {
    target: { value: '2026-10-31' },
  });

  await screen.findByText('No hay pedidos para esta consulta.');

  expect(api.listAdminOrders).toHaveBeenLastCalledWith(0, '', {
    customer: 'Ana',
    from: '2026-10-01',
    until: '2026-10-31',
  });
});

it('permite reintentar la carga del detalle después de un error', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-4', status: 'confirmed', total: 80 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder)
    .mockRejectedValueOnce(new Error('Error temporal del detalle'))
    .mockResolvedValue({
      order: {
        id: 'pedido-4',
        status: 'confirmed',
        total: 80,
      },
      items: [],
      materials: [],
    });

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Error temporal del detalle',
  );

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar detalle' }));

  expect(await screen.findByRole('heading', {
    name: 'Historial de estados',
  })).toBeInTheDocument();

  expect(api.getAdminOrder).toHaveBeenCalledTimes(2);
});

it('actualiza correctamente el estado de un pedido', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-5', status: 'confirmed', total: 90 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: {
      id: 'pedido-5',
      status: 'confirmed',
      total: 90,
    },
    items: [],
    materials: [],
  });

  vi.mocked(api.transitionOrder).mockResolvedValue(undefined);

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  fireEvent.change(await screen.findByLabelText('Nuevo estado'), {
    target: { value: 'in_production' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

  await waitFor(() => {
    expect(api.transitionOrder).toHaveBeenCalledWith(
      'pedido-5',
      'in_production',
      '',
    );
  });

  await waitFor(() => {
    expect(api.getAdminOrder).toHaveBeenCalledTimes(2);
  });
});

it('limpia la búsqueda y recupera el listado completo', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  await screen.findByText('No hay pedidos para esta consulta.');

  fireEvent.change(screen.getByLabelText('Número o identificador del pedido'), {
    target: { value: 'pedido-busqueda' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

  await waitFor(() => {
    expect(api.listAdminOrders).toHaveBeenLastCalledWith(
      0,
      'pedido-busqueda',
      {},
    );
  });

  fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));

  await waitFor(() => {
    expect(api.listAdminOrders).toHaveBeenLastCalledWith(0, '', {});
  });

  expect(screen.getByLabelText('Número o identificador del pedido')).toHaveValue('');
});

it('quita todos los filtros aplicados al listado', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({ rows: [], count: 0 });

  render(<OrderManagement />);

  await screen.findByText('No hay pedidos para esta consulta.');

  fireEvent.change(screen.getByLabelText('Estado'), {
    target: { value: 'quality_check' },
  });
  fireEvent.change(screen.getByLabelText('Cliente'), {
    target: { value: 'Ana' },
  });
  fireEvent.change(screen.getByLabelText('Desde (Bolivia)'), {
    target: { value: '2026-10-01' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));

  await waitFor(() => {
    expect(api.listAdminOrders).toHaveBeenLastCalledWith(0, '', {});
  });

  expect(screen.getByLabelText('Estado')).toHaveValue('');
  expect(screen.getByLabelText('Cliente')).toHaveValue('');
  expect(screen.getByLabelText('Desde (Bolivia)')).toHaveValue('');
});

it('muestra No disponible cuando la fecha del pedido no es válida', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{
      id: 'pedido-fecha',
      status: 'confirmed',
      total: 50,
      created_at: 'fecha-invalida',
    }],
    count: 1,
  });

  render(<OrderManagement />);

  expect(await screen.findByText('No disponible')).toBeInTheDocument();
});

it('muestra los materiales reservados y consumidos y la entrega sin dirección', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-materiales', status: 'confirmed', total: 80 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: {
      id: 'pedido-materiales',
      status: 'confirmed',
      total: 80,
      delivery_method: 'delivery',
      shipping_address: null,
      customer: null,
      customer_id: null,
    },
    items: [],
    materials: [
      {
        id: 'material-row-1',
        order_item_id: 'item-1',
        material_name_snapshot: 'Tela algodón',
        planned_quantity: 5,
        reserved_quantity: 2,
        consumed_quantity: 0,
        unit_snapshot: 'kg',
      },
      {
        id: 'material-row-2',
        order_item_id: 'item-2',
        material_name_snapshot: 'Hilo',
        planned_quantity: 3,
        reserved_quantity: 0,
        consumed_quantity: 3,
        unit_snapshot: 'kg',
      },
    ],
  });

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  expect(
    await screen.findByText(/Entrega: A domicilio · Dirección no disponible/),
  ).toBeInTheDocument();

  expect(screen.getByText('No disponible')).toBeInTheDocument();
  expect(screen.getByText('El pedido no tiene prendas registradas.')).toBeInTheDocument();
  expect(screen.getByText('Tela algodón')).toBeInTheDocument();
  expect(screen.getByText('Reservado: 2 kg')).toBeInTheDocument();
  expect(screen.getByText('Hilo')).toBeInTheDocument();
  expect(screen.getByText('Consumido: 3 kg')).toBeInTheDocument();
});

it('muestra la observación obligatoria y el aviso al cancelar un pedido', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-cancelar', status: 'confirmed', total: 50 }],
    count: 1,
  });

  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: {
      id: 'pedido-cancelar',
      status: 'confirmed',
      total: 50,
    },
    items: [],
    materials: [],
  });

  render(<OrderManagement />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));

  const statusSelect = await screen.findByLabelText('Nuevo estado');

  expect(
    Array.from((statusSelect as HTMLSelectElement).options).some(
      option => option.value === 'cancelled',
    ),
  ).toBe(true);

  fireEvent.change(statusSelect, {
    target: { value: 'cancelled' },
  });

  const note = screen.getByLabelText(/Observación/);

  expect(note).toBeRequired();
  expect(note).toHaveAttribute('minLength', '5');
  expect(
    screen.getByText(/Se liberará la materia prima reservada/),
  ).toBeInTheDocument();
});
