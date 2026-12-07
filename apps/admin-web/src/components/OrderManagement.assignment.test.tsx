import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  getOrderWork: vi.fn(),
  assignOrderTask: vi.fn(),
  listOrderHistory: vi.fn(),
  listOrderQuality: vi.fn(),
  transitionOrder: vi.fn(),
}));

afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.listOrderHistory).mockResolvedValue({ rows: [], count: 0 });
  vi.mocked(api.listOrderQuality).mockResolvedValue([]);
  vi.mocked(api.getOrderWork).mockResolvedValue({ tasks: [], operators: [], can_assign: false });
});

it('asigna un operador y vuelve a consultar el avance', async () => {
  vi.mocked(api.listAdminOrders).mockResolvedValue({
    rows: [{ id: 'pedido-4', status: 'confirmed' }],
    count: 1,
  });
  vi.mocked(api.getAdminOrder).mockResolvedValue({
    order: { id: 'pedido-4' },
    items: [],
    materials: [],
  });

  const operator = { id: 'operario-1', name: 'Operaria de prueba' };
  const task = {
    id: 'tarea-1',
    name: 'Polera',
    size: 'M',
    color: 'Azul',
    quantity: 2,
    status: 'pending',
    assigned_to: null,
    assignee: null,
    actor: null,
    started_at: null,
    completed_at: null,
    changed_at: null,
  };

  vi.mocked(api.getOrderWork)
    .mockResolvedValueOnce({ can_assign: true, operators: [operator], tasks: [task] })
    .mockResolvedValue({
      can_assign: true,
      operators: [operator],
      tasks: [{ ...task, status: 'assigned', assigned_to: operator.id, assignee: operator.name }],
    });

  render(<OrderManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver pedido' }));
  fireEvent.change(await screen.findByLabelText('Operador'), {
    target: { value: operator.id },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Asignar' }));

  expect(await screen.findByText('Asignada')).toBeInTheDocument();
  expect(screen.getByText(/Operador asignado:/).closest('p'))
    .toHaveTextContent('Operaria de prueba');
  expect(api.assignOrderTask).toHaveBeenCalledWith(
    'pedido-4',
    'tarea-1',
    operator.id,
    null,
  );
});
