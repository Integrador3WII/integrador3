import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MaterialsProduction from './MaterialsProduction';
import * as api from '../lib/materials';

vi.mock('../lib/materials', () => ({
  listMaterials: vi.fn(),
  listMaterialVariants: vi.fn(),
  listMaterialMovements: vi.fn(),
  createMaterial: vi.fn(),
  receiveMaterial: vi.fn(),
  getActiveRecipe: vi.fn(),
  saveRecipe: vi.fn(),
  setFulfillment: vi.fn(),
}));

const material: api.Material = {
  id: 'material-1',
  code: 'TEL-ALG-01',
  name: 'Tela de algodón',
  unit: 'm',
  description: 'Tela para prendas',
  is_active: true,
  quantity_on_hand: 20,
  quantity_reserved: 5,
  reorder_point: 10,
  updated_at: '2026-12-01T10:00:00Z',
};

const secondMaterial: api.Material = {
  ...material,
  id: 'material-2',
  code: 'HIL-001',
  name: 'Hilo',
  unit: 'kg',
  quantity_on_hand: 50,
  quantity_reserved: 0,
};

const variant: api.MaterialVariant = {
  id: 'variant-1',
  sku: 'POL-AZ-M',
  color_name: 'Azul',
  size_code: 'M',
  fulfillment_mode: 'stock',
  products: { name: 'Polera básica' },
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(api.listMaterials).mockResolvedValue([material, secondMaterial]);
  vi.mocked(api.listMaterialVariants).mockResolvedValue([variant]);
  vi.mocked(api.listMaterialMovements).mockResolvedValue([]);
  vi.mocked(api.createMaterial).mockResolvedValue(undefined);
  vi.mocked(api.receiveMaterial).mockResolvedValue(undefined);
  vi.mocked(api.getActiveRecipe).mockResolvedValue(null);
  vi.mocked(api.saveRecipe).mockResolvedValue(undefined);
  vi.mocked(api.setFulfillment).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Materiales y producción', () => {
  it('carga materiales, variantes y calcula el saldo disponible', async () => {
    render(<MaterialsProduction />);

    expect(await screen.findByText('Tela de algodón')).toBeInTheDocument();
    expect(screen.getByText('Polera básica')).toBeInTheDocument();
    expect(screen.getAllByText('Disponible')).toHaveLength(2);

    expect(api.listMaterials).toHaveBeenCalled();
    expect(api.listMaterialVariants).toHaveBeenCalled();
  });

  it('actualiza manualmente los materiales y las variantes', async () => {
    render(<MaterialsProduction />);

    expect(await screen.findByText('Tela de algodón')).toBeInTheDocument();

    expect(api.listMaterials).toHaveBeenCalledTimes(1);
    expect(api.listMaterialVariants).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() => {
      expect(api.listMaterials).toHaveBeenCalledTimes(2);
      expect(api.listMaterialVariants).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByText('Tela de algodón')).toBeInTheDocument();
  });

  it('muestra un error de carga y permite reintentar', async () => {
    vi.mocked(api.listMaterials).mockRejectedValueOnce(
      new Error('Error de conexión'),
    );

    render(<MaterialsProduction />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Error de conexión');

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Tela de algodón')).toBeInTheDocument();
  });

  it('muestra un error cuando falla la carga de variantes y permite reintentar', async () => {
    vi.mocked(api.listMaterialVariants).mockRejectedValueOnce(
      new Error('Error al cargar variantes'),
    );

    render(<MaterialsProduction />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Error al cargar variantes',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Tela de algodón')).toBeInTheDocument();
    expect(api.listMaterialVariants).toHaveBeenCalledTimes(2);
  });

  it('usa el mensaje alternativo cuando falla la carga con un error desconocido', async () => {
    vi.mocked(api.listMaterials).mockRejectedValueOnce('fallo');

    render(<MaterialsProduction />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar materiales.',
    );
  });

  it('crea un material y comunica el resultado', async () => {
    render(<MaterialsProduction />);

    fireEvent.click(await screen.findByRole('button', { name: /Nuevo material/i }));

    fireEvent.change(screen.getByPlaceholderText('TEL-ALG-01'), {
      target: { value: 'tel-nuevo' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tela de algodón'), {
      target: { value: 'Tela nueva' },
    });
    fireEvent.change(screen.getByLabelText('Nivel para reponer'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText(/Descripción/i), {
      target: { value: 'Material de prueba' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear material' }));

    await waitFor(() => {
      expect(api.createMaterial).toHaveBeenCalledWith({
        code: 'TEL-NUEVO',
        name: 'Tela nueva',
        unit: 'm',
        reorderPoint: 5,
        description: 'Material de prueba',
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent(/Material creado/);
  });

  it('muestra el error cuando falla la creación de un material', async () => {
    vi.mocked(api.createMaterial).mockRejectedValue(
      new Error('Código duplicado'),
    );

    render(<MaterialsProduction />);

    fireEvent.click(await screen.findByRole('button', { name: /Nuevo material/i }));

    fireEvent.change(screen.getByPlaceholderText('TEL-ALG-01'), {
      target: { value: 'TEL-002' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tela de algodón'), {
      target: { value: 'Tela prueba' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear material' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Código duplicado');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('usa el mensaje alternativo cuando falla la creación con un error desconocido', async () => {
    vi.mocked(api.createMaterial).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    fireEvent.click(await screen.findByRole('button', { name: /Nuevo material/i }));

    fireEvent.change(screen.getByPlaceholderText('TEL-ALG-01'), {
      target: { value: 'TEL-003' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tela de algodón'), {
      target: { value: 'Tela prueba' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear material' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo crear el material.',
    );
  });

  it('permite cancelar el formulario de nuevo material', async () => {
    render(<MaterialsProduction />);

    fireEvent.click(await screen.findByRole('button', { name: /Nuevo material/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.createMaterial).not.toHaveBeenCalled();
  });

  it('registra una recepción de material', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValue('operation-123'),
    });

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: /Recepción/i })[0]);

    fireEvent.change(screen.getByLabelText('Cantidad recibida'), {
      target: { value: '12' },
    });
    fireEvent.change(screen.getByLabelText(/Motivo \/ referencia/i), {
      target: { value: 'Compra de proveedor' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción' }));

    await waitFor(() => {
      expect(api.receiveMaterial).toHaveBeenCalledWith(
        'material-1',
        'operation-123',
        12,
        'Compra de proveedor',
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(/Recepción registrada/);
  });

  it('muestra un error al registrar una recepción y conserva el formulario', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValue('operation-error'),
    });

    vi.mocked(api.receiveMaterial).mockRejectedValue(
      new Error('Recepción rechazada'),
    );

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: /Recepción/i })[0]);

    fireEvent.change(screen.getByLabelText('Cantidad recibida'), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText(/Motivo \/ referencia/i), {
      target: { value: 'Compra de proveedor' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Recepción rechazada',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('permite cancelar una recepción', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValue('operation-cancel'),
    });

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: /Recepción/i })[0]);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.receiveMaterial).not.toHaveBeenCalled();
  });

  it('muestra el historial de movimientos', async () => {
    vi.mocked(api.listMaterialMovements).mockResolvedValue([
      {
        id: 'movement-1',
        movement_type: 'purchase',
        quantity_delta: 10,
        quantity_after: 30,
        reason: 'Compra inicial',
        order_id: null,
        operation_id: 'operation-1',
        created_at: '2026-12-01T10:00:00Z',
      },
    ]);

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(await screen.findByText('Compra inicial')).toBeInTheDocument();
    expect(api.listMaterialMovements).toHaveBeenCalledWith('material-1');
  });

  it('muestra un mensaje cuando el historial está vacío', async () => {
    vi.mocked(api.listMaterialMovements).mockResolvedValue([]);

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(
      await screen.findByText('No hay movimientos registrados.'),
    ).toBeInTheDocument();
  });

  it('muestra un error cuando falla la carga del historial', async () => {
    vi.mocked(api.listMaterialMovements).mockRejectedValue(
      new Error('Historial no disponible'),
    );

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Historial no disponible',
    );
  });

  it('muestra el nombre original de un tipo de movimiento desconocido', async () => {
    vi.mocked(api.listMaterialMovements).mockResolvedValue([
      {
        id: 'movement-unknown',
        movement_type: 'custom_movement',
        quantity_delta: -2,
        quantity_after: 18,
        reason: 'Movimiento especial',
        order_id: 'order-12345678',
        operation_id: 'operation-unknown',
        created_at: '2026-12-01T10:00:00Z',
      },
    ]);

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(await screen.findByText('custom_movement')).toBeInTheDocument();
    expect(screen.getByText(/Pedido order-12/)).toBeInTheDocument();
  });

  it('permite cerrar el historial', async () => {
    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('permite cambiar una variante a fabricación bajo pedido', async () => {
    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Fabricar bajo pedido' }));

    await waitFor(() => {
      expect(api.setFulfillment).toHaveBeenCalledWith('variant-1', 'made_to_order');
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      /fabricación bajo pedido/i,
    );
  });

  it('permite volver al modo de prendas terminadas', async () => {
    vi.mocked(api.listMaterialVariants).mockResolvedValue([
      { ...variant, fulfillment_mode: 'made_to_order' },
    ]);

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Usar prendas terminadas' }));

    await waitFor(() => {
      expect(api.setFulfillment).toHaveBeenCalledWith('variant-1', 'stock');
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      /salida desde prendas terminadas/i,
    );
  });

  it('muestra un error cuando falla el cambio de modo de cumplimiento', async () => {
    vi.mocked(api.setFulfillment).mockRejectedValue(
      new Error('No se pudo actualizar la variante'),
    );

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Fabricar bajo pedido' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo actualizar la variante',
    );
  });

  it('deshabilita la edición de recetas cuando no hay materiales', async () => {
    vi.mocked(api.listMaterials).mockResolvedValue([]);

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    expect(screen.getByRole('button', { name: 'Añadir o editar receta' })).toBeDisabled();
  });

  it('muestra un mensaje cuando no hay materiales ni variantes', async () => {
    vi.mocked(api.listMaterials).mockResolvedValue([]);
    vi.mocked(api.listMaterialVariants).mockResolvedValue([]);

    render(<MaterialsProduction />);

    expect(
      await screen.findByText(/Todavía no hay materiales/i),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Crea variantes de prendas en Catálogo/i),
    ).toBeInTheDocument();
  });

  it('carga y publica una receta para una variante', async () => {
    vi.mocked(api.getActiveRecipe).mockResolvedValue({
      notes: 'Receta de prueba',
      lines: [
        {
          material_id: 'material-1',
          quantity_per_unit: 1.5,
          waste_percent: 5,
        },
      ],
    });

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    expect(await screen.findByDisplayValue('1.5')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Consumo por prenda/), {
      target: { value: '2' },
    });

    fireEvent.change(screen.getByLabelText(/Notas de la receta/i), {
      target: { value: 'Nueva receta' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }));

    await waitFor(() => {
      expect(api.saveRecipe).toHaveBeenCalledWith(
        'variant-1',
        [
          {
            material_id: 'material-1',
            quantity_per_unit: 2,
            waste_percent: 5,
          },
        ],
        'Nueva receta',
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      /versión de receta publicada/i,
    );
  });

  it('permite añadir y quitar líneas de una receta', async () => {
    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    await screen.findByRole('button', { name: 'Guardar receta' });
    fireEvent.change(screen.getByLabelText('Material'), {
      target: { value: 'material-1' },
    });

    const addButton = screen.getByRole('button', {
      name: /Añadir otro material/i,
    });

    fireEvent.click(addButton);

    expect(screen.getAllByLabelText('Material')).toHaveLength(2);

    const removeButtons = screen.getAllByRole('button', { name: 'Quitar' });

    expect(removeButtons).toHaveLength(2);

    fireEvent.click(removeButtons[1]);

    expect(screen.getAllByLabelText('Material')).toHaveLength(1);
  });

  it('publica una receta nueva cuando no existe una receta anterior', async () => {
    vi.mocked(api.getActiveRecipe).mockResolvedValue(null);

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    await screen.findByRole('button', { name: 'Guardar receta' });
    fireEvent.change(screen.getByLabelText('Material'), {
      target: { value: 'material-1' },
    });

    fireEvent.change(screen.getByLabelText(/Consumo por prenda/), {
      target: { value: '3' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }));

    await waitFor(() => {
      expect(api.saveRecipe).toHaveBeenCalledWith(
        'variant-1',
        [
          {
            material_id: 'material-1',
            quantity_per_unit: 3,
            waste_percent: 0,
          },
        ],
        '',
      );
    });
  });

  it('muestra un error cuando falla la carga de una receta', async () => {
    vi.mocked(api.getActiveRecipe).mockRejectedValue(
      new Error('No se pudo cargar la receta'),
    );

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cargar la receta',
    );
  });

  it('muestra el mensaje alternativo cuando falla la carga de receta con error desconocido', async () => {
    vi.mocked(api.getActiveRecipe).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cargar la receta.',
    );
  });

  it('muestra un error cuando falla la publicación de una receta', async () => {
    vi.mocked(api.saveRecipe).mockRejectedValue(
      new Error('No se pudo guardar la versión'),
    );

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    await screen.findByRole('button', { name: 'Guardar receta' });
    fireEvent.change(screen.getByLabelText('Material'), {
      target: { value: 'material-1' },
    });

    fireEvent.change(screen.getByLabelText(/Consumo por prenda/), {
      target: { value: '2' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar la versión',
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('permite cancelar la edición de una receta', async () => {
    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    await screen.findByRole('button', { name: 'Guardar receta' });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.saveRecipe).not.toHaveBeenCalled();
  });

  it('usa el mensaje alternativo cuando falla una recepción con error desconocido', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValue('operation-unknown'),
    });

    vi.mocked(api.receiveMaterial).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: /Recepción/i })[0]);

    fireEvent.change(screen.getByLabelText('Cantidad recibida'), {
      target: { value: '5' },
    });

    fireEvent.change(screen.getByLabelText(/Motivo \/ referencia/i), {
      target: { value: 'Recepción de prueba' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo registrar la recepción.',
    );
  });

  it('usa el mensaje alternativo cuando falla el cambio de cumplimiento con error desconocido', async () => {
    vi.mocked(api.setFulfillment).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Fabricar bajo pedido' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cambiar el modo de cumplimiento.',
    );
  });

  it('usa el mensaje alternativo cuando falla la carga del historial con error desconocido', async () => {
    vi.mocked(api.listMaterialMovements).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    await screen.findByText('Tela de algodón');

    fireEvent.click(screen.getAllByRole('button', { name: 'Historial' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cargar el historial.',
    );
  });

  it('usa el mensaje alternativo cuando falla la publicación con error desconocido', async () => {
    vi.mocked(api.saveRecipe).mockRejectedValue('fallo');

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    await screen.findByRole('button', { name: 'Guardar receta' });
    fireEvent.change(screen.getByLabelText('Material'), {
      target: { value: 'material-1' },
    });

    fireEvent.change(screen.getByLabelText(/Consumo por prenda/), {
      target: { value: '1' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar la receta.',
    );
  });

  it('carga una receta existente sin notas y conserva las notas vacías', async () => {
    vi.mocked(api.getActiveRecipe).mockResolvedValue({
      notes: null,
      lines: [
        {
          material_id: 'material-1',
          quantity_per_unit: 1,
          waste_percent: 0,
        },
      ],
    });

    render(<MaterialsProduction />);

    await screen.findByText('Polera básica');

    fireEvent.click(screen.getByRole('button', { name: 'Añadir o editar receta' }));

    expect(await screen.findByDisplayValue('1')).toBeInTheDocument();
    expect(screen.getByLabelText(/Notas de la receta/i)).toHaveValue('');
  });
});
