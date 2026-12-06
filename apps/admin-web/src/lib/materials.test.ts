import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  supabase: { current: null as any },
}));

vi.mock('./supabase', () => ({
  get supabase() {
    return mocks.supabase.current;
  },
}));

import {
  listMaterials,
  listMaterialMovements,
  listMaterialVariants,
  createMaterial,
  receiveMaterial,
  saveRecipe,
  getActiveRecipe,
  setFulfillment,
} from './materials';

function makeQuery(result: any) {
  const query: any = {};

  query.select = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.limit = vi.fn(() => query);
  query.maybeSingle = vi.fn(() => Promise.resolve(result));
  query.then = (resolve: any, reject: any) =>
    Promise.resolve(result).then(resolve, reject);

  return query;
}

function configureSupabase(result: any = { data: null, error: null }) {
  const query = makeQuery(result);

  mocks.supabase.current = {
    from: mocks.from,
    rpc: mocks.rpc,
  };

  mocks.from.mockReturnValue(query);
  mocks.rpc.mockResolvedValue({ data: null, error: null });

  return query;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.supabase.current = null;
});

describe('materials.ts', () => {
  it('rechaza operaciones cuando Supabase no está configurado', async () => {
    await expect(listMaterials()).rejects.toThrow(/Supabase/i);
  });

  it('lista materiales ordenados por nombre e identificador', async () => {
    const materials = [{ id: '1', name: 'Algodón' }];
    const query = configureSupabase({ data: materials, error: null });

    await expect(listMaterials()).resolves.toEqual(materials);

    expect(mocks.from).toHaveBeenCalledWith('materials');
    expect(query.select).toHaveBeenCalledWith('*');
    expect(query.order).toHaveBeenNthCalledWith(1, 'name');
    expect(query.order).toHaveBeenNthCalledWith(2, 'id');
  });

  it('devuelve una lista vacía cuando no hay materiales', async () => {
    configureSupabase({ data: null, error: null });

    await expect(listMaterials()).resolves.toEqual([]);
  });

  it('lista movimientos de un material con límite de 30', async () => {
    const movements = [{ id: 'movement-1', quantity_delta: 5 }];
    const query = configureSupabase({ data: movements, error: null });

    await expect(listMaterialMovements('material-1')).resolves.toEqual(movements);

    expect(mocks.from).toHaveBeenCalledWith('material_movements');
    expect(query.eq).toHaveBeenCalledWith('material_id', 'material-1');
    expect(query.limit).toHaveBeenCalledWith(30);
  });

  it('lista variantes de productos ordenadas por SKU', async () => {
    const variants = [{ id: 'variant-1', sku: 'SKU-001' }];
    const query = configureSupabase({ data: variants, error: null });

    await expect(listMaterialVariants()).resolves.toEqual(variants);

    expect(mocks.from).toHaveBeenCalledWith('product_variants');
    expect(query.order).toHaveBeenCalledWith('sku');
  });

  it('crea un material y convierte descripción vacía en null', async () => {
    configureSupabase();

    await createMaterial({
      code: 'MAT-001',
      name: 'Algodón',
      unit: 'kg',
      reorderPoint: 10,
      description: '',
    });

    expect(mocks.rpc).toHaveBeenCalledWith('admin_create_material', {
      p_code: 'MAT-001',
      p_name: 'Algodón',
      p_unit: 'kg',
      p_reorder_point: 10,
      p_description: null,
    });
  });

  it('recibe material enviando sus datos al servidor', async () => {
    configureSupabase();

    await receiveMaterial('material-1', 'operation-1', 15, 'Compra');

    expect(mocks.rpc).toHaveBeenCalledWith('admin_receive_material', {
      p_material_id: 'material-1',
      p_operation_id: 'operation-1',
      p_quantity: 15,
      p_reason: 'Compra',
    });
  });

  it('guarda una receta y convierte notas vacías en null', async () => {
    configureSupabase();

    const lines = [
      { material_id: 'material-1', quantity_per_unit: 2, waste_percent: 5 },
    ];

    await saveRecipe('variant-1', lines, '');

    expect(mocks.rpc).toHaveBeenCalledWith('admin_save_recipe', {
      p_variant_id: 'variant-1',
      p_lines: lines,
      p_notes: null,
    });
  });

  it('obtiene la receta activa de una variante', async () => {
    const recipe = {
      notes: 'Receta base',
      lines: [{ material_id: 'material-1', quantity_per_unit: 2, waste_percent: 5 }],
    };

    const query = configureSupabase({ data: recipe, error: null });

    await expect(getActiveRecipe('variant-1')).resolves.toEqual(recipe);

    expect(mocks.from).toHaveBeenCalledWith('product_recipes');
    expect(query.eq).toHaveBeenCalledWith('product_variant_id', 'variant-1');
    expect(query.eq).toHaveBeenCalledWith('status', 'active');
    expect(query.maybeSingle).toHaveBeenCalled();
  });

  it('devuelve null cuando no existe una receta activa', async () => {
    configureSupabase({ data: null, error: null });

    await expect(getActiveRecipe('variant-1')).resolves.toBeNull();
  });

  it('cambia el modo de cumplimiento de una variante', async () => {
    configureSupabase();

    await setFulfillment('variant-1', 'made_to_order');

    expect(mocks.rpc).toHaveBeenCalledWith('admin_set_variant_fulfillment', {
      p_variant_id: 'variant-1',
      p_mode: 'made_to_order',
    });
  });

  it('traduce errores de permisos', async () => {
    configureSupabase({ data: null, error: { code: '42501' } });

    await expect(listMaterials()).rejects.toThrow(/administrador activa/i);
  });

  it.each(['22023', '23505', '23514'])(
    'traduce errores de validación %s',
    async code => {
      configureSupabase({
        data: null,
        error: { code, message: 'Dato rechazado' },
      });

      await expect(listMaterials()).rejects.toThrow('Dato rechazado');
    },
  );
it('traduce el error de función no instalada', async () => {
  configureSupabase({ data: null, error: { code: 'PGRST202' } });

  await expect(listMaterials()).rejects.toThrow(/instalada en Supabase/i);
});

it('traduce errores generales de conexión', async () => {
  configureSupabase({ data: null, error: { code: 'OTRO' } });

  await expect(listMaterials()).rejects.toThrow(/completar la operaci/i);
});


});

