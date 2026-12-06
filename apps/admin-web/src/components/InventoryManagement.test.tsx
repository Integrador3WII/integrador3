
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InventoryManagement, { readPending } from './InventoryManagement';
import * as api from '../lib/catalog';
import type { Movement, Variant, MovementInput } from '../lib/catalog';

vi.mock('../lib/catalog', async importOriginal => {
  const actual = await importOriginal<typeof import('../lib/catalog')>();

  return {
    ...actual,
    hasCatalogAccess: vi.fn(),
    listVariants: vi.fn(),
    listMovements: vi.fn(),
    recordMovement: vi.fn(),
  };
});

vi.mock('./CatalogShared', async importOriginal => {
  const actual = await importOriginal<typeof import('./CatalogShared')>();

  return {
    ...actual,
    Modal: ({
      title,
      children,
      onClose,
      busy = false,
    }: {
      title: string;
      children: React.ReactNode;
      onClose: () => void;
      busy?: boolean;
    }) => (
      <div role="dialog" aria-label={title}>
        <button
          type="button"
          aria-label="Cerrar diálogo"
          disabled={busy}
          onClick={onClose}
        >
          Cerrar
        </button>
        {children}
      </div>
    ),
    Pagination: ({
      page,
      count,
      onPage,
      busy = false,
    }: {
      page: number;
      count: number;
      onPage: (page: number) => void;
      busy?: boolean;
    }) => (
      <div>
        <span>{count} registros</span>
        <button
          type="button"
          disabled={busy || page === 0}
          onClick={() => onPage(page - 1)}
        >
          Anterior
        </button>
        <button
          type="button"
          disabled={busy || (page + 1) * 20 >= count}
          onClick={() => onPage(page + 1)}
        >
          Siguiente
        </button>
      </div>
    ),
  };
});

const storageKey = 'textilflow.inventory.pending:test-user';

const variant = {
  id: 'variant-1',
  product_id: 'product-1',
  sku: 'POL-AZ-M',
  color_name: 'Azul',
  size_code: 'M',
  base_price: 100,
  status: 'active',
  inventory: {
    quantity_available: 10,
    minimum_stock: 2,
  },
  products: {
    name: 'Polo clásico',
    status: 'active',
    categories: {
      is_active: true,
    },
  },
} as unknown as Variant;

const movement = {
  id: 'movement-1',
  variant_id: 'variant-1',
  direction: 'in',
  quantity: 5,
  quantity_delta: 5,
  quantity_after: 15,
  reason: 'Ingreso de prendas',
  created_by: 'user-1',
  created_at: '2026-12-04T10:00:00.000Z',
  profiles: {
    full_name: 'Administrador',
  },
} as unknown as Movement;

const validInput: MovementInput = {
  variantId: 'variant-1',
  operationId: 'operation-1',
  direction: 'in',
  quantity: 3,
  reason: 'Ingreso de prendas',
};

function renderInventory() {
  return render(<InventoryManagement userId="test-user" />);
}

describe('InventoryManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();

    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => 'operation-test'),
    });

    vi.mocked(api.hasCatalogAccess).mockResolvedValue(true);

    vi.mocked(api.listVariants).mockResolvedValue({
      rows: [variant],
      count: 1,
    });

    vi.mocked(api.listMovements).mockResolvedValue({
      rows: [movement],
      count: 1,
    });

    vi.mocked(api.recordMovement).mockResolvedValue(movement);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  describe('readPending', () => {
    it('devuelve null cuando no existe una operación pendiente', () => {
      expect(readPending(storageKey)).toBeNull();
    });

    it('devuelve null cuando el contenido guardado no es JSON válido', () => {
      sessionStorage.setItem(storageKey, '{contenido incorrecto');

      expect(readPending(storageKey)).toBeNull();
    });

    it('devuelve null cuando el registro no tiene SKU', () => {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          input: validInput,
        }),
      );

      expect(readPending(storageKey)).toBeNull();
    });

    it('devuelve null cuando la operación guardada no es válida', () => {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          sku: 'POL-AZ-M',
          input: {
            ...validInput,
            quantity: -1,
          },
        }),
      );

      expect(readPending(storageKey)).toBeNull();
    });

    it('recupera una operación pendiente válida', () => {
      const pending = {
        sku: 'POL-AZ-M',
        input: validInput,
      };

      sessionStorage.setItem(storageKey, JSON.stringify(pending));

      expect(readPending(storageKey)).toEqual(pending);
    });
  });

  describe('listado de inventario', () => {
    it('verifica los permisos antes de mostrar el inventario', async () => {
      renderInventory();

      expect(
        await screen.findByText(/Prendas listas para entregar/i),
      ).toBeInTheDocument();

      expect(api.hasCatalogAccess).toHaveBeenCalled();
    });

    it('muestra las variantes obtenidas del servicio', async () => {
      renderInventory();

      expect(await screen.findByText('POL-AZ-M')).toBeInTheDocument();
      expect(screen.getByText('Polo clásico')).toBeInTheDocument();
      expect(screen.getByText('10')).toBeInTheDocument();

      expect(api.listVariants).toHaveBeenCalled();
    });

    it('muestra el estado de inventario vacío', async () => {
      vi.mocked(api.listVariants).mockResolvedValue({
        rows: [],
        count: 0,
      });

      renderInventory();

      await waitFor(() => {
        expect(api.listVariants).toHaveBeenCalled();
      });

      expect(await screen.findByText(/No hay variantes/i)).toBeInTheDocument();
    });

    it('permite actualizar el listado', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      const callsBefore = vi.mocked(api.listVariants).mock.calls.length;

      fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }));

      await waitFor(() => {
        expect(vi.mocked(api.listVariants).mock.calls.length).toBeGreaterThan(callsBefore);
      });
    });

    it('permite buscar variantes por SKU', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.change(screen.getByPlaceholderText(/Ej\. POL-AZ-M/i), {
        target: { value: 'POL-RO-M' },
      });

      await waitFor(
        () => {
          expect(api.listVariants).toHaveBeenCalledWith(0, 'POL-RO-M');
        },
        { timeout: 1000 },
      );
    });

    it('deshabilita el movimiento cuando la variante no está activa', async () => {
      vi.mocked(api.listVariants).mockResolvedValue({
        rows: [
          {
            ...variant,
            status: 'inactive',
          } as Variant,
        ],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      expect(screen.getByRole('button', { name: /Movimiento/i })).toBeDisabled();
    });

    it('deshabilita el movimiento cuando no hay cantidad disponible registrada', async () => {
      vi.mocked(api.listVariants).mockResolvedValue({
        rows: [
          {
            ...variant,
            inventory: {
              quantity_available: null,
              minimum_stock: 2,
            },
          } as unknown as Variant,
        ],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      expect(screen.getByRole('button', { name: /Movimiento/i })).toBeDisabled();
    });
  });

  describe('registro de movimientos', () => {
    it('abre el formulario de movimiento', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/Cantidad de prendas/i)).toBeInTheDocument();
      expect(screen.getByText(/Motivo/i)).toBeInTheDocument();
    });

    it('cierra el formulario sin registrar movimientos', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      fireEvent.click(screen.getByRole('button', { name: 'Cerrar diálogo' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.recordMovement).not.toHaveBeenCalled();
    });

    it('registra correctamente un movimiento', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      fireEvent.change(screen.getByLabelText(/Cantidad de prendas/i), {
        target: { value: '3' },
      });

      fireEvent.change(screen.getByLabelText(/Motivo/i), {
        target: { value: 'Ingreso de prendas' },
      });

      fireEvent.click(
        screen.getByRole('button', { name: /Confirmar movimiento/i }),
      );

      await waitFor(() => {
        expect(api.recordMovement).toHaveBeenCalledWith(
          expect.objectContaining({
            variantId: 'variant-1',
            direction: 'in',
            quantity: 3,
            reason: 'Ingreso de prendas',
          }),
        );
      });

      expect(
        await screen.findByText(/Movimiento confirmado/i),
      ).toBeInTheDocument();
    });

    it('conserva la operación pendiente cuando ocurre un error recuperable', async () => {
      vi.mocked(api.recordMovement).mockRejectedValueOnce(
        new Error('Error temporal de conexión'),
      );

      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      fireEvent.change(screen.getByLabelText(/Cantidad de prendas/i), {
        target: { value: '3' },
      });

      fireEvent.change(screen.getByLabelText(/Motivo/i), {
        target: { value: 'Ingreso de prendas' },
      });

      fireEvent.click(
        screen.getByRole('button', { name: /Confirmar movimiento/i }),
      );

      await screen.findByRole('alert');

      expect(sessionStorage.getItem(storageKey)).not.toBeNull();
    });

    it('permite cerrar el formulario cuando no está ocupado', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      expect(screen.getByRole('dialog')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Cerrar diálogo' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('historial de movimientos', () => {
    it('abre el historial y muestra sus registros', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));

      const dialog = await screen.findByRole('dialog');

      expect(dialog.getAttribute('aria-label')).toContain('Historial');

      expect(
        await within(dialog).findByText('Ingreso de prendas'),
      ).toBeInTheDocument();

      // El nombre aparece dentro de un texto que también contiene el saldo.
      expect(
        within(dialog).getByText(/Administrador/),
      ).toBeInTheDocument();

      expect(api.listMovements).toHaveBeenCalledWith('variant-1', 0);
    });

    it('muestra un mensaje cuando todavía no existen movimientos', async () => {
      vi.mocked(api.listMovements).mockResolvedValue({
        rows: [],
        count: 0,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));

      expect(
        await screen.findByText(/movimientos registrados/i),
      ).toBeInTheDocument();
    });

    it('permite cerrar el historial', async () => {
      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));

      await screen.findByRole('dialog');

      fireEvent.click(screen.getByRole('button', { name: 'Cerrar diálogo' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('cobertura de ramas adicionales', () => {
    it('muestra el error cuando falla la carga de variantes', async () => {
      vi.mocked(api.listVariants).mockRejectedValueOnce(
        new Error('Error al cargar inventario'),
      );

      renderInventory();

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Error al cargar inventario',
      );

      expect(screen.queryByText(/Cargando prendas terminadas/i)).not.toBeInTheDocument();
    });

    it('muestra Producto cuando la variante no tiene producto asociado', async () => {
      vi.mocked(api.listVariants).mockResolvedValueOnce({
        rows: [
          {
            ...variant,
            products: null,
            inventory: {
              quantity_available: 0,
              minimum_stock: 2,
            },
          } as unknown as Variant,
        ],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      expect(screen.getByText('Producto')).toBeInTheDocument();
      expect(screen.getByText('0')).toHaveClass('stock-empty');
      expect(screen.getByText('No publicado')).toBeInTheDocument();
    });

    it('muestra No publicado cuando el producto está inactivo', async () => {
      vi.mocked(api.listVariants).mockResolvedValueOnce({
        rows: [
          {
            ...variant,
            products: {
              ...variant.products!,
              status: 'inactive',
            },
          } as Variant,
        ],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      expect(screen.getByText('No publicado')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Movimiento/i })).toBeDisabled();
    });

    it('muestra No publicado cuando la categoría está inactiva', async () => {
      vi.mocked(api.listVariants).mockResolvedValueOnce({
        rows: [
          {
            ...variant,
            products: {
              ...variant.products!,
              categories: {
                is_active: false,
              },
            },
          } as Variant,
        ],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      expect(screen.getByText('No publicado')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Movimiento/i })).toBeDisabled();
    });

    it('no envía dos veces el movimiento mientras el primero está ocupado', async () => {
      let resolveMovement!: (value: Movement) => void;

      const request = new Promise<Movement>(resolve => {
        resolveMovement = resolve;
      });

      vi.mocked(api.recordMovement).mockReturnValueOnce(request);

      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Movimiento/i }));

      fireEvent.change(screen.getByLabelText(/Cantidad de prendas/i), {
        target: { value: '3' },
      });

      fireEvent.change(screen.getByLabelText(/Motivo/i), {
        target: { value: 'Ingreso de prendas' },
      });

      const form = screen.getByRole('dialog').querySelector('form');

      expect(form).not.toBeNull();

      fireEvent.submit(form!);

      await waitFor(() => {
        expect(api.recordMovement).toHaveBeenCalledTimes(1);
      });

      fireEvent.submit(form!);

      expect(api.recordMovement).toHaveBeenCalledTimes(1);

      resolveMovement(movement);

      expect(await screen.findByText(/Movimiento confirmado/i)).toBeInTheDocument();
    });

    it('muestra el error al cargar el historial y permite reintentar', async () => {
      vi.mocked(api.listMovements).mockRejectedValueOnce(
        new Error('No se pudo cargar el historial'),
      );

      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));

      const dialog = await screen.findByRole('dialog');

      expect(
        await within(dialog).findByRole('alert'),
      ).toHaveTextContent('No se pudo cargar el historial');

      fireEvent.click(
        within(dialog).getByRole('button', { name: /Reintentar/i }),
      );

      expect(
        await within(dialog).findByText('Ingreso de prendas'),
      ).toBeInTheDocument();

      expect(api.listMovements).toHaveBeenCalledTimes(2);
    });

    it('muestra los valores alternativos cuando faltan datos históricos', async () => {
      const incompleteMovement = {
        ...movement,
        quantity_delta: -5,
        quantity_after: null,
        reason: null,
        created_by: null,
        profiles: null,
      } as unknown as Movement;

      vi.mocked(api.listMovements).mockResolvedValueOnce({
        rows: [incompleteMovement],
        count: 1,
      });

      renderInventory();

      await screen.findByText('POL-AZ-M');

      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));

      const dialog = await screen.findByRole('dialog');

      expect(
        await within(dialog).findByText(/-5 unidades/i),
      ).toBeInTheDocument();

      expect(
        within(dialog).getByText('Sin motivo registrado'),
      ).toBeInTheDocument();

      expect(
        within(dialog).getByText(/Sistema/),
      ).toBeInTheDocument();

      expect(
        within(dialog).getByText(/No registrado \(histórico\)/),
      ).toBeInTheDocument();
    });
  });});


