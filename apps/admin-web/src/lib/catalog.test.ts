
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  storageFrom: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  getPublicUrl: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: mocks.from,
    storage: {
      from: mocks.storageFrom,
    },
  },
}));

import {
  catalogError,
  hasCatalogAccess,
  recordMovement,
  slugify,
  validateMovement,
  listCategories,
  saveCategory,
  listProducts,
  saveProduct,
  productImageUrl,
  uploadProductImage,
  removeProductImage,
  listVariants,
  saveVariant,
  listMovements,
  type MovementInput,
} from './catalog';

const valid: MovementInput = {
  variantId: 'variant',
  operationId: 'operation',
  direction: 'in',
  quantity: 5,
  reason: 'Compra inicial',
};

function makeQuery(result: any) {
  const q: any = {};

  for (const method of ['select', 'order', 'eq', 'ilike', 'insert', 'update']) {
    q[method] = vi.fn(() => q);
  }

  q.range = vi.fn().mockResolvedValue(result);
  q.single = vi.fn().mockResolvedValue(result);

  q.then = (resolve: any, reject: any) =>
    Promise.resolve(result).then(resolve, reject);

  return q;
}


beforeEach(() => {
  vi.clearAllMocks();

  mocks.storageFrom.mockReturnValue({
    upload: mocks.upload,
    remove: mocks.remove,
    getPublicUrl: mocks.getPublicUrl,
  });

  mocks.upload.mockResolvedValue({ error: null });
  mocks.remove.mockResolvedValue({ data: [], error: null });
  mocks.getPublicUrl.mockReturnValue({
    data: { publicUrl: 'https://example.com/image.png' },
  });
});

describe('Validaciones del catálogo', () => {
  it('genera códigos legibles sin acentos ni espacios', () => {
    expect(slugify('  Polerón / Algodón  ')).toBe('poleron-algodon');
  });

  it('traduce restricciones y permisos del servidor', () => {
    expect(catalogError({ code: '23505' })).toMatch(/ya existe/i);
    expect(catalogError({ code: '23514' })).toMatch(/revisa/i);
    expect(catalogError({ code: '42501' })).toMatch(/administrador activa/i);
    expect(catalogError({ code: 'PGRST202' })).toMatch(/aún no está instalada/i);
    expect(catalogError({ message: 'Error de conexión' })).toBe('Error de conexión');
    expect(catalogError({})).toMatch(/no se pudo completar/i);
  });

  it.each([0, -1, 1.5, NaN, Infinity, 1000001])(
    'rechaza cantidad inválida %s antes de enviar',
    async quantity => {
      await expect(recordMovement({ ...valid, quantity })).rejects.toThrow(/entera/i);
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );

  it.each(['', '    ', 'corto'.repeat(51)])(
    'rechaza un motivo inválido',
    reason => {
      expect(() => validateMovement({ ...valid, reason })).toThrow(/motivo/i);
    },
  );

  it('rechaza identificadores y dirección inválidos', () => {
    expect(() => validateMovement({ ...valid, variantId: '' })).toThrow(/cantidad/i);
    expect(() => validateMovement({ ...valid, operationId: '' })).toThrow(/cantidad/i);
    expect(() => validateMovement({ ...valid, direction: 'invalid' as any })).toThrow(/cantidad/i);
  });

  it('acepta una cantidad válida y un motivo válido', () => {
    expect(() => validateMovement(valid)).not.toThrow();
  });

  it('envía el mismo UUID y los mismos datos en un reintento', async () => {
    mocks.rpc.mockResolvedValue({
      data: { id: 'movement', quantity_after: 5 },
      error: null,
    });

    await recordMovement(valid);
    await recordMovement(valid);

    expect(mocks.rpc.mock.calls[0]).toEqual(mocks.rpc.mock.calls[1]);
    expect(mocks.rpc).toHaveBeenCalledWith(
      'admin_record_inventory_movement',
      expect.objectContaining({
        p_operation_id: 'operation',
        p_quantity: 5,
      }),
    );
  });

  it('conserva el código de rechazo del servidor', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '22023', message: 'Stock insuficiente' },
    });

    await expect(recordMovement(valid)).rejects.toMatchObject({
      code: '22023',
      message: 'Stock insuficiente',
    });
  });

  it('no concede acceso con una respuesta vacía o negativa', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await hasCatalogAccess()).toBe(false);

    mocks.rpc.mockResolvedValue({ data: true, error: null });
    expect(await hasCatalogAccess()).toBe(true);
  });

  it('propaga errores al consultar el acceso', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Sin permiso' },
    });

    await expect(hasCatalogAccess()).rejects.toMatchObject({ code: '42501' });
  });
});

describe('Categorías', () => {
  it('lista categorías correctamente', async () => {
    const rows = [{ id: '1', name: 'Poleras' }];
    const q = makeQuery({ data: rows, error: null });

    mocks.from.mockReturnValue(q);

    await expect(listCategories()).resolves.toEqual(rows);
    expect(mocks.from).toHaveBeenCalledWith('categories');
    expect(q.range).toHaveBeenCalledWith(0, 199);
  });

  it('obtiene categorías en varias páginas', async () => {
    const first = Array.from({ length: 200 }, (_, i) => ({ id: String(i) }));
    const second = [{ id: '201' }];

    mocks.from
      .mockReturnValueOnce(makeQuery({ data: first, error: null }))
      .mockReturnValueOnce(makeQuery({ data: second, error: null }));

    const result = await listCategories();

    expect(result).toHaveLength(201);
    expect(mocks.from).toHaveBeenCalledTimes(2);
  });

  it('guarda una categoría nueva con datos normalizados', async () => {
    const q = makeQuery({
      data: { id: 'category-1' },
      error: null,
    });

    mocks.from.mockReturnValue(q);

    const id = await saveCategory({
      name: '  Poleras  ',
      slug: ' poleras ',
      description: '  Ropa superior  ',
      is_active: true,
    });

    expect(id).toBe('category-1');
    expect(q.insert).toHaveBeenCalledWith({
      name: 'Poleras',
      slug: 'poleras',
      description: 'Ropa superior',
      is_active: true,
    });
  });

  it('actualiza una categoría existente', async () => {
    const q = makeQuery({ data: { id: 'category-1' }, error: null });
    mocks.from.mockReturnValue(q);

    await saveCategory({
      name: 'Poleras',
      slug: 'poleras',
      description: '',
      is_active: true,
    }, 'category-1');

    expect(q.update).toHaveBeenCalled();
    expect(q.eq).toHaveBeenCalledWith('id', 'category-1');
  });

  it('convierte una descripción vacía en null', async () => {
    const q = makeQuery({ data: { id: 'category-1' }, error: null });
    mocks.from.mockReturnValue(q);

    await saveCategory({
      name: 'Poleras',
      slug: 'poleras',
      description: '   ',
      is_active: true,
    });

    expect(q.insert).toHaveBeenCalledWith(
      expect.objectContaining({ description: null }),
    );
  });
});

describe('Productos', () => {
  it('lista productos y devuelve el total', async () => {
    const rows = [{ id: 'product-1', name: 'Polera' }];
    const q = makeQuery({ data: rows, count: 8, error: null });

    mocks.from.mockReturnValue(q);

    await expect(listProducts()).resolves.toEqual({
      rows,
      count: 8,
    });

    expect(mocks.from).toHaveBeenCalledWith('products');
    expect(q.range).toHaveBeenCalledWith(0, 11);
  });

  it('aplica filtros de búsqueda y estado', async () => {
    const q = makeQuery({ data: [], count: 0, error: null });
    mocks.from.mockReturnValue(q);

    await listProducts(1, 'camisa', 'active');

    expect(q.ilike).toHaveBeenCalledWith('name', '%camisa%');
    expect(q.eq).toHaveBeenCalledWith('status', 'active');
    expect(q.range).toHaveBeenCalledWith(12, 23);
  });

  it('guarda un producto nuevo', async () => {
    const q = makeQuery({ data: { id: 'product-1' }, error: null });
    mocks.from.mockReturnValue(q);

    const id = await saveProduct({
      name: '  Camisa  ',
      slug: ' camisa ',
      description: '',
      category_id: 'category-1',
      status: 'draft',
      allows_customization: false,
    });

    expect(id).toBe('product-1');
    expect(q.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Camisa',
        slug: 'camisa',
        description: null,
      }),
    );
  });

  it('actualiza un producto existente', async () => {
    const q = makeQuery({ data: { id: 'product-1' }, error: null });
    mocks.from.mockReturnValue(q);

    await saveProduct({
      name: 'Camisa',
      slug: 'camisa',
      description: 'Descripción',
      category_id: 'category-1',
      status: 'active',
      allows_customization: true,
    }, 'product-1');

    expect(q.update).toHaveBeenCalled();
    expect(q.eq).toHaveBeenCalledWith('id', 'product-1');
  });

  it('obtiene la URL pública de una imagen', () => {
    expect(productImageUrl('product/image.png')).toBe(
      'https://example.com/image.png',
    );

    expect(mocks.storageFrom).toHaveBeenCalledWith('product-images');
  });

  it('devuelve null cuando no existe una ruta de imagen', () => {
    expect(productImageUrl(null)).toBeNull();
    expect(mocks.storageFrom).not.toHaveBeenCalled();
  });
});

describe('Imágenes de productos', () => {
  it('rechaza formatos de imagen no permitidos', async () => {
    const file = new File(['contenido'], 'archivo.gif', {
      type: 'image/gif',
    });

    await expect(uploadProductImage('product-1', file)).rejects.toThrow(/JPG, PNG o WebP/i);
  });

  it('rechaza imágenes mayores a 5 MB', async () => {
    const file = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      'grande.png',
      { type: 'image/png' },
    );

    await expect(uploadProductImage('product-1', file)).rejects.toThrow(/5 MB/i);
  });

  it('sube una imagen válida y devuelve su ruta', async () => {
    const q = makeQuery({ data: null, error: null });
    mocks.from.mockReturnValue(q);

    const file = new File(['imagen'], 'foto.png', {
      type: 'image/png',
    });

    const path = await uploadProductImage('product-1', file);

    expect(path).toMatch(/^product-1\/.+\.png$/);
    expect(mocks.upload).toHaveBeenCalledWith(
      path,
      file,
      expect.objectContaining({ contentType: 'image/png' }),
    );
    expect(q.update).toHaveBeenCalledWith({ image_path: path });
  });

  it('elimina la imagen anterior después de subir la nueva', async () => {
    const q = makeQuery({ data: null, error: null });
    mocks.from.mockReturnValue(q);

    const file = new File(['imagen'], 'foto.jpg', {
      type: 'image/jpeg',
    });

    await uploadProductImage('product-1', file, 'anterior/foto.jpg');

    expect(mocks.remove).toHaveBeenCalledWith(['anterior/foto.jpg']);
  });

  it('elimina la imagen nueva si falla la actualización del producto', async () => {
    const q = makeQuery({
      data: null,
      error: { code: '42501', message: 'Sin permiso' },
    });

    mocks.from.mockReturnValue(q);

    const file = new File(['imagen'], 'foto.png', {
      type: 'image/png',
    });

    await expect(uploadProductImage('product-1', file)).rejects.toMatchObject({
      code: '42501',
    });

    expect(mocks.remove).toHaveBeenCalled();
  });

  it('actualiza el producto y elimina su imagen', async () => {
    const q = makeQuery({ data: null, error: null });
    mocks.from.mockReturnValue(q);

    await removeProductImage('product-1', 'product-1/foto.png');

    expect(q.update).toHaveBeenCalledWith({ image_path: null });
    expect(mocks.remove).toHaveBeenCalledWith(['product-1/foto.png']);
  });

  it('propaga errores al eliminar una imagen del almacenamiento', async () => {
    const q = makeQuery({ data: null, error: null });
    mocks.from.mockReturnValue(q);
    mocks.remove.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Sin permiso' },
    });

    await expect(
      removeProductImage('product-1', 'foto.png'),
    ).rejects.toMatchObject({ code: '42501' });
  });
});

describe('Variantes', () => {
  it('lista variantes correctamente', async () => {
    const rows = [{ id: 'variant-1', sku: 'SKU-1' }];
    const q = makeQuery({ data: rows, count: 1, error: null });

    mocks.from.mockReturnValue(q);

    await expect(listVariants()).resolves.toEqual({
      rows,
      count: 1,
    });
  });

  it('filtra variantes por producto y SKU', async () => {
    const q = makeQuery({ data: [], count: 0, error: null });
    mocks.from.mockReturnValue(q);

    await listVariants(0, 'SKU-1', 'product-1');

    expect(q.eq).toHaveBeenCalledWith('product_id', 'product-1');
    expect(q.ilike).toHaveBeenCalledWith('sku', '%SKU-1%');
  });

  it.each([-1, NaN, Infinity])(
    'rechaza un precio inválido: %s',
    async base_price => {
      await expect(saveVariant({
        product_id: 'product-1',
        sku: 'SKU-1',
        color_name: 'Rojo',
        size_code: 'M',
        base_price,
        status: 'active',
      })).rejects.toThrow(/precio/i);

      expect(mocks.from).not.toHaveBeenCalled();
    },
  );

  it('guarda una variante nueva', async () => {
    const q = makeQuery({ data: { id: 'variant-1' }, error: null });
    mocks.from.mockReturnValue(q);

    const id = await saveVariant({
      product_id: 'product-1',
      sku: ' SKU-1 ',
      color_name: ' Rojo ',
      size_code: 'M',
      base_price: 0,
      status: 'active',
    });

    expect(id).toBe('variant-1');
    expect(q.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        sku: 'SKU-1',
        color_name: 'Rojo',
        base_price: 0,
      }),
    );
  });

  it('actualiza una variante existente', async () => {
    const q = makeQuery({ data: { id: 'variant-1' }, error: null });
    mocks.from.mockReturnValue(q);

    await saveVariant({
      product_id: 'product-1',
      sku: 'SKU-1',
      color_name: 'Rojo',
      size_code: 'M',
      base_price: 20,
      status: 'active',
    }, 'variant-1');

    expect(q.update).toHaveBeenCalled();
    expect(q.eq).toHaveBeenCalledWith('id', 'variant-1');
  });
});

describe('Movimientos de inventario', () => {
  it('lista movimientos de una variante', async () => {
    const rows = [{ id: 'movement-1', quantity_delta: 5 }];
    const q = makeQuery({ data: rows, count: 1, error: null });

    mocks.from.mockReturnValue(q);

    await expect(listMovements('variant-1')).resolves.toEqual({
      rows,
      count: 1,
    });

    expect(mocks.from).toHaveBeenCalledWith('inventory_movements');
    expect(q.eq).toHaveBeenCalledWith('product_variant_id', 'variant-1');
  });

  it('aplica paginación al historial de movimientos', async () => {
    const q = makeQuery({ data: [], count: 0, error: null });
    mocks.from.mockReturnValue(q);

    await listMovements('variant-1', 2);

    expect(q.range).toHaveBeenCalledWith(24, 35);
  });
});
