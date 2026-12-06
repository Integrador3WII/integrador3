
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CatalogManagement from './CatalogManagement';
import InventoryManagement from './InventoryManagement';
import * as api from '../lib/catalog';

vi.mock('../lib/catalog', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/catalog')>(),
  hasCatalogAccess: vi.fn(),
  listCategories: vi.fn(),
  listProducts: vi.fn(),
  listVariants: vi.fn(),
  saveCategory: vi.fn(),
  saveProduct: vi.fn(),
  saveVariant: vi.fn(),
  productImageUrl: vi.fn(),
  uploadProductImage: vi.fn(),
  removeProductImage: vi.fn(),
  recordMovement: vi.fn(),
  listMovements: vi.fn(),
}));

const category = {
  id: 'cat',
  name: 'Poleras',
  slug: 'poleras',
  description: null,
  is_active: true,
};

const product = {
  id: 'product',
  name: 'Polera algodón',
  slug: 'polera',
  description: null,
  category_id: 'cat',
  status: 'active' as const,
  allows_customization: true,
  categories: category,
};

const variant = {
  id: 'variant',
  product_id: 'product',
  sku: 'POL-AZ-M',
  color_name: 'Azul',
  size_code: 'M',
  base_price: 50,
  status: 'active' as const,
  products: {
    name: product.name,
    status: 'active' as const,
    categories: { is_active: true },
  },
  inventory: {
    quantity_available: 10,
    minimum_stock: 0,
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();

  vi.mocked(api.hasCatalogAccess).mockResolvedValue(true);
  vi.mocked(api.listCategories).mockResolvedValue([category]);
  vi.mocked(api.listProducts).mockResolvedValue({
    rows: [product],
    count: 1,
  });
  vi.mocked(api.listVariants).mockResolvedValue({
    rows: [variant],
    count: 1,
  });
  vi.mocked(api.productImageUrl).mockReturnValue(null);
  vi.mocked(api.uploadProductImage).mockResolvedValue('product/foto.png');
  vi.mocked(api.removeProductImage).mockResolvedValue(undefined);
  vi.mocked(api.listMovements).mockResolvedValue({
    rows: [],
    count: 0,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Catálogo administrativo', () => {
  it('bloquea la sección si el usuario no es administrador activo', async () => {
    vi.mocked(api.hasCatalogAccess).mockResolvedValue(false);

    render(<CatalogManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /administrador activa/,
    );
    expect(api.listProducts).not.toHaveBeenCalled();
  });

  it('informa si falta la migración y permite reintentar', async () => {
    vi.mocked(api.hasCatalogAccess).mockRejectedValueOnce(
      new Error('Actualización pendiente'),
    );

    render(<CatalogManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Actualización pendiente',
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Reintentar conexión' }),
    );

    expect(await screen.findByText('Polera algodón')).toBeInTheDocument();
  });

  it('permite crear categorías reales y comunica el éxito', async () => {
    vi.mocked(api.saveCategory).mockResolvedValue('new-category');

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));
    fireEvent.click(
      screen.getByRole('button', { name: /nueva categoría/i }),
    );

    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Buzos' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() =>
      expect(api.saveCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Buzos',
          slug: 'buzos',
          is_active: true,
        }),
        undefined,
      ),
    );

    expect(
      await screen.findByText('Cambios guardados en Supabase.'),
    ).toBeInTheDocument();
  });

  it('crea el producto como borrador antes de agregar variantes', async () => {
    vi.mocked(api.saveProduct).mockResolvedValue('new-product');

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: /nuevo producto/i }),
    );

    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Polera nueva' },
    });

    fireEvent.change(screen.getByLabelText('Categoría'), {
      target: { value: 'cat' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() =>
      expect(api.saveProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'draft',
          category_id: 'cat',
        }),
        undefined,
      ),
    );
  });

  it('mantiene el formulario abierto y muestra un duplicado del servidor', async () => {
    vi.mocked(api.saveVariant).mockRejectedValue(
      new Error('Ya existe ese SKU'),
    );

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    );

    await screen.findByText(variant.sku);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Editar variante ${variant.sku}`,
      }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe ese SKU',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('permite cerrar un formulario con Escape', async () => {
    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: /nuevo producto/i }),
    );

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('edita una categoría existente y conserva su identificador', async () => {
    vi.mocked(api.saveCategory).mockResolvedValue('cat');

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));

    fireEvent.click(
      screen.getByRole('button', {
        name: `Editar categoría ${category.name}`,
      }),
    );

    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Poleras actualizadas' },
    });

    fireEvent.change(screen.getByLabelText(/Descripción/), {
      target: { value: 'Nueva descripción' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.saveCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Poleras actualizadas',
          slug: 'poleras',
          description: 'Nueva descripción',
          is_active: true,
        }),
        'cat',
      );
    });
  });

  it('edita un producto conservando su estado y categoría', async () => {
    vi.mocked(api.saveProduct).mockResolvedValue('product');

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Editar ${product.name}`,
      }),
    );

    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Polera modificada' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.saveProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Polera modificada',
          category_id: 'cat',
          status: 'active',
          allows_customization: true,
        }),
        'product',
      );
    });
  });

  it('crea una variante y envía sus datos al servidor', async () => {
    vi.mocked(api.saveVariant).mockResolvedValue('new-variant');

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    );

    await screen.findByText(variant.sku);

    fireEvent.click(
      screen.getByRole('button', { name: '+ Nueva variante' }),
    );

    fireEvent.change(screen.getByLabelText('SKU'), {
      target: { value: 'POL-RO-M' },
    });

    fireEvent.change(screen.getByLabelText('Color'), {
      target: { value: 'Rojo' },
    });

    fireEvent.change(screen.getByLabelText('Talla'), {
      target: { value: 'M' },
    });

    fireEvent.change(screen.getByLabelText('Precio base (Bs)'), {
      target: { value: '75' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.saveVariant).toHaveBeenCalledWith(
        {
          product_id: 'product',
          sku: 'POL-RO-M',
          color_name: 'Rojo',
          size_code: 'M',
          base_price: 75,
          status: 'active',
        },
        undefined,
      );
    });
  });

  it('recupera el catálogo después de un error de carga', async () => {
    vi.mocked(api.listProducts).mockRejectedValueOnce(
      new Error('Fallo al cargar productos'),
    );

    render(<CatalogManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Fallo al cargar productos',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(product.name)).toBeInTheDocument();
    expect(api.listProducts).toHaveBeenCalledTimes(2);
  });

  it('actualiza manualmente el catálogo', async () => {
    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() =>
      expect(api.listProducts).toHaveBeenCalledTimes(2),
    );
  });

  it('busca productos y reinicia la consulta desde la primera página', async () => {
    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.change(screen.getByLabelText('Buscar por nombre'), {
      target: { value: 'Chaqueta' },
    });

    await waitFor(() =>
      expect(api.listProducts).toHaveBeenCalledWith(
        0,
        'Chaqueta',
        '',
      ),
    );
  });

  it('permite entrar al panel de variantes y regresar a productos', async () => {
    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    );

    expect(await screen.findByText(variant.sku)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Volver a productos/i }),
    );

    expect(await screen.findByText(product.name)).toBeInTheDocument();

    expect(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    ).toBeInTheDocument();
  });

  it('permite reintentar la carga de variantes después de un error', async () => {
    vi.mocked(api.listVariants).mockRejectedValueOnce(
      new Error('Fallo al cargar variantes'),
    );

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Fallo al cargar variantes',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(variant.sku)).toBeInTheDocument();
    expect(api.listVariants).toHaveBeenCalledTimes(2);
  });

  it('muestra un mensaje cuando no hay productos', async () => {
    vi.mocked(api.listProducts).mockResolvedValue({
      rows: [],
      count: 0,
    });

    render(<CatalogManagement />);

    expect(
      await screen.findByText(
        'No hay productos para esta búsqueda. Crea una categoría y después tu primera prenda.',
      ),
    ).toBeInTheDocument();
  });

  it('muestra un mensaje cuando no hay categorías', async () => {
    vi.mocked(api.listCategories).mockResolvedValue([]);

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));

    expect(
      await screen.findByText(
        'Aún no hay categorías. Empieza por crear una.',
      ),
    ).toBeInTheDocument();
  });

  it('muestra el estado inactivo de una categoría', async () => {
    vi.mocked(api.listCategories).mockResolvedValue([
      { ...category, is_active: false },
    ]);

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));

    expect(await screen.findByText('Inactiva')).toBeInTheDocument();
  });

  it('muestra los productos que no tienen categoría asociada', async () => {
    vi.mocked(api.listProducts).mockResolvedValue({
      rows: [{ ...product, categories: null }],
      count: 1,
    });

    render(<CatalogManagement />);

    expect(await screen.findByText('Sin categoría')).toBeInTheDocument();
  });

  it('muestra el aviso de categoría inactiva en un producto', async () => {
    vi.mocked(api.listProducts).mockResolvedValue({
      rows: [
        {
          ...product,
          categories: { ...category, is_active: false },
        },
      ],
      count: 1,
    });

    render(<CatalogManagement />);

    expect(
      await screen.findByText('Categoría inactiva'),
    ).toBeInTheDocument();
  });

  it('muestra un mensaje cuando un producto no tiene variantes', async () => {
    vi.mocked(api.listVariants).mockResolvedValue({
      rows: [],
      count: 0,
    });

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Variantes de ${product.name}`,
      }),
    );

    expect(
      await screen.findByText(
        'Agrega tu primera combinación de talla y color.',
      ),
    ).toBeInTheDocument();
  });

  it('utiliza el slug cuando una categoría no tiene descripción', async () => {
    vi.mocked(api.listCategories).mockResolvedValue([
      { ...category, description: '' },
    ]);

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: 'Categorías' }),
    );

    expect(await screen.findByText('poleras')).toBeInTheDocument();
  });

  it('filtra los productos por estado', async () => {
    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.change(screen.getByLabelText('Estado'), {
      target: { value: 'active' },
    });

    await waitFor(() => {
      expect(api.listProducts).toHaveBeenCalledWith(
        0,
        '',
        'active',
      );
    });
  });

  it('muestra las categorías inactivas al crear un producto', async () => {
    vi.mocked(api.listCategories).mockResolvedValue([
      { ...category, is_active: false },
    ]);

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: /nuevo producto/i }),
    );

    expect(
      screen.getByRole('option', {
        name: 'Poleras (inactiva)',
      }),
    ).toBeInTheDocument();
  });

  it('permite crear una categoría inactiva con un slug personalizado', async () => {
    vi.mocked(api.saveCategory).mockResolvedValue('new-category');

    render(<CatalogManagement />);

    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: 'Categorías' }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: /nueva categoría/i }),
    );

    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Buzos' },
    });

    fireEvent.change(
      screen.getByLabelText(/Código legible/i),
      {
        target: { value: 'buzos-urbanos' },
      },
    );

    fireEvent.click(
      screen.getByLabelText('Categoría activa'),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.saveCategory).toHaveBeenCalledWith(
        {
          name: 'Buzos',
          slug: 'buzos-urbanos',
          description: '',
          is_active: false,
        },
        undefined,
      );
    });
  });

  it('sube una imagen al editar un producto', async () => {
    vi.mocked(api.saveProduct).mockResolvedValue('product');

    const NativeFormData = globalThis.FormData;

    vi.stubGlobal(
      'FormData',
      class extends NativeFormData {
        constructor(form?: HTMLFormElement) {
          super();

          if (!form) return;

          const originalFormData = new NativeFormData(form);

          for (const [key, value] of originalFormData.entries()) {
            if (key !== 'image') {
              this.append(key, value);
            }
          }

          const selectedImage = form.querySelector<HTMLInputElement>(
            'input[name="image"]',
          )?.files?.[0];

          if (selectedImage) {
            this.append('image', selectedImage);
          }
        }
      },
    );

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Editar ${product.name}`,
      }),
    );

    const file = new File(['imagen de prueba'], 'foto.png', {
      type: 'image/png',
    });

    const input = screen.getByLabelText(
      'Imagen del producto',
    ) as HTMLInputElement;

    fireEvent.change(input, {
      target: { files: [file] },
    });

    expect(input.files?.[0]).toBe(file);

    const formDataFile = new FormData(input.form!).get('image');

    expect(formDataFile).toBeInstanceOf(File);
    expect((formDataFile as File).size).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.uploadProductImage).toHaveBeenCalledWith(
        'product',
        expect.any(File),
        null,
      );
    });

    expect(api.removeProductImage).not.toHaveBeenCalled();
  });
  it('permite quitar la imagen actual de un producto', async () => {
    const imagePath = 'product/foto.png';

    vi.mocked(api.saveProduct).mockResolvedValue('product');
    vi.mocked(api.productImageUrl).mockReturnValue(
      'https://example.com/foto.png',
    );

    vi.mocked(api.listProducts).mockResolvedValue({
      rows: [{ ...product, image_path: imagePath }],
      count: 1,
    });

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', {
        name: `Editar ${product.name}`,
      }),
    );

    expect(
      screen.getByAltText('Vista previa actual'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText('Quitar imagen actual'),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    );

    await waitFor(() => {
      expect(api.removeProductImage).toHaveBeenCalledWith(
        'product',
        imagePath,
      );
    });

    expect(api.uploadProductImage).not.toHaveBeenCalled();
  });

  it('muestra el aviso cuando se crea un producto sin categorías', async () => {
    vi.mocked(api.listCategories).mockResolvedValue([]);

    render(<CatalogManagement />);
    await screen.findByText(product.name);

    fireEvent.click(
      screen.getByRole('button', { name: /nuevo producto/i }),
    );

    expect(
      screen.getByText(
        /Primero crea una categoría desde la pestaña Categorías/,
      ),
    ).toBeInTheDocument();
  });
});

describe('Inventario administrativo', () => {
  async function openMovement() {
    render(<InventoryManagement userId="admin" />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Registrar movimiento de ${variant.sku}`,
      }),
    );

    fireEvent.change(screen.getByLabelText('Cantidad de prendas'), {
      target: { value: '5' },
    });

    fireEvent.change(screen.getByLabelText('Motivo'), {
      target: { value: 'Compra proveedor' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar movimiento' }),
      );
    });
  }

  it('registra una entrada y actualiza el listado', async () => {
    vi.mocked(api.recordMovement).mockResolvedValue({
      quantity_delta: 5,
      quantity_after: 15,
    } as api.Movement);

    await openMovement();

    expect(
      await screen.findByText(/Movimiento confirmado: \+5 unidades/),
    ).toBeInTheDocument();

    expect(
      sessionStorage.getItem('textilflow.inventory.pending:admin'),
    ).toBeNull();
  });

  it('conserva UUID y payload tras un fallo de red incluso al recargar', async () => {
    vi.mocked(api.recordMovement).mockRejectedValueOnce(
      new Error('Conexión interrumpida'),
    );

    await openMovement();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Conexión interrumpida',
    );

    const firstInput = vi.mocked(api.recordMovement).mock.calls[0][0];

    expect(screen.getByLabelText('Cantidad de prendas')).toBeDisabled();

    cleanup();

    vi.mocked(api.recordMovement).mockResolvedValue({
      quantity_delta: 5,
      quantity_after: 15,
    } as api.Movement);

    render(<InventoryManagement userId="admin" />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Revisar operación pendiente',
      }),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reintentar la misma operación',
      }),
    );

    await waitFor(() =>
      expect(api.recordMovement).toHaveBeenCalledTimes(2),
    );

    expect(vi.mocked(api.recordMovement).mock.calls[1][0]).toEqual(
      firstInput,
    );

    expect(
      await screen.findByText(/Movimiento confirmado/),
    ).toBeInTheDocument();
  });

  it('permite corregir tras un rechazo definitivo de stock', async () => {
    vi.mocked(api.recordMovement).mockRejectedValue(
      Object.assign(new Error('Stock insuficiente'), {
        code: '22023',
      }),
    );

    await openMovement();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Stock insuficiente',
    );

    expect(
      screen.getByLabelText('Cantidad de prendas'),
    ).not.toBeDisabled();

    expect(
      sessionStorage.getItem('textilflow.inventory.pending:admin'),
    ).toBeNull();
  });

  it('deshabilita movimientos para productos no publicados', async () => {
    vi.mocked(api.listVariants).mockResolvedValue({
      rows: [
        {
          ...variant,
          products: {
            ...variant.products,
            status: 'draft',
          },
        },
      ],
      count: 1,
    });

    render(<InventoryManagement />);

    expect(
      await screen.findByRole('button', {
        name: `Registrar movimiento de ${variant.sku}`,
      }),
    ).toBeDisabled();

    expect(
      screen.getByRole('button', {
        name: `Historial de ${variant.sku}`,
      }),
    ).not.toBeDisabled();
  });

  it('muestra historial con autor, motivo, fecha y saldo', async () => {
    vi.mocked(api.listMovements).mockResolvedValue({
      rows: [
        {
          id: 'm1',
          product_variant_id: 'variant',
          operation_id: 'op1',
          quantity_delta: 5,
          quantity_after: 15,
          movement_type: 'purchase',
          reason: 'Compra inicial',
          created_by: 'admin',
          created_at: '2026-10-07T12:00:00Z',
          profiles: { full_name: 'Admin prueba' },
        },
      ],
      count: 1,
    });

    render(<InventoryManagement />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Historial de ${variant.sku}`,
      }),
    );

    expect(
      await screen.findByText('Compra inicial'),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Admin prueba · Saldo al registrar: 15/),
    ).toBeInTheDocument();
  });

  it('muestra un mensaje cuando no hay variantes en el inventario', async () => {
    vi.mocked(api.listVariants).mockResolvedValue({
      rows: [],
      count: 0,
    });

    render(<InventoryManagement />);

    expect(
      await screen.findByText(
        'No hay variantes para mostrar. Crea una prenda y sus variantes en Catálogo.',
      ),
    ).toBeInTheDocument();
  });

  it('permite reintentar la carga del inventario después de un error', async () => {
    vi.mocked(api.listVariants).mockRejectedValueOnce(
      new Error('Error al cargar inventario'),
    );

    render(<InventoryManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Error al cargar inventario',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(
      await screen.findByRole('button', {
        name: `Registrar movimiento de ${variant.sku}`,
      }),
    ).toBeInTheDocument();

    expect(api.listVariants).toHaveBeenCalledTimes(2);
  });

  it('busca variantes por SKU y reinicia la página', async () => {
    render(<InventoryManagement />);

    await screen.findByText(variant.sku);

    fireEvent.change(screen.getByLabelText('Buscar por SKU'), {
      target: { value: 'POL-RO-M' },
    });

    await waitFor(() => {
      expect(api.listVariants).toHaveBeenCalledWith(0, 'POL-RO-M');
    });
  });

  it('registra una salida de prendas terminadas', async () => {
    vi.mocked(api.recordMovement).mockResolvedValue({
      quantity_delta: -3,
      quantity_after: 7,
    } as api.Movement);

    render(<InventoryManagement userId="admin" />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Registrar movimiento de ${variant.sku}`,
      }),
    );

    fireEvent.change(screen.getByLabelText('Movimiento'), {
      target: { value: 'out' },
    });

    fireEvent.change(screen.getByLabelText('Cantidad de prendas'), {
      target: { value: '3' },
    });

    fireEvent.change(screen.getByLabelText('Motivo'), {
      target: { value: 'Entrega de pedido' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar movimiento' }),
    );

    await waitFor(() => {
      expect(api.recordMovement).toHaveBeenCalledWith(
        expect.objectContaining({
          variantId: variant.id,
          direction: 'out',
          quantity: 3,
          reason: 'Entrega de pedido',
        }),
      );
    });

    expect(
      await screen.findByText(
        /Movimiento confirmado: -3 unidades/,
      ),
    ).toBeInTheDocument();
  });

  it('permite reintentar la carga del historial después de un error', async () => {
    vi.mocked(api.listMovements).mockRejectedValueOnce(
      new Error('Error al consultar historial'),
    );

    render(<InventoryManagement />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Historial de ${variant.sku}`,
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Error al consultar historial',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(
      await screen.findByText('Aún no hay movimientos registrados.'),
    ).toBeInTheDocument();

    expect(api.listMovements).toHaveBeenCalledTimes(2);
  });
});
