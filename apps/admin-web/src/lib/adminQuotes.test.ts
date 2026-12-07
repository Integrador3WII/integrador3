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
  quoteStates,
  moneyInput,
  listAdminQuotes,
  getAdminQuote,
  sendAdminQuote,
  convertAdminQuote,
} from './adminQuotes';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.supabase.current = null;
});

function createQuery(result: any) {
  const query: any = {};

  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.range = vi.fn(() => Promise.resolve(result));
  query.single = vi.fn(() => Promise.resolve(result));
  query.limit = vi.fn(() => Promise.resolve(result));
  query.then = (resolve: any, reject: any) =>
    Promise.resolve(result).then(resolve, reject);

  return query;
}

describe('adminQuotes.ts - estados e importes', () => {
  it('contiene los estados de cotización', () => {
    expect(quoteStates.draft).toBe('Borrador');
    expect(quoteStates.submitted).toBe('Solicitud recibida');
    expect(quoteStates.approved).toBe('Aprobada');
    expect(quoteStates.rejected).toBe('Rechazada');
  });

  it('convierte un importe entero', () => {
    expect(moneyInput('150')).toBe(150);
  });

  it('convierte un importe con decimales', () => {
    expect(moneyInput('150.75')).toBe(150.75);
  });

  it.each(['', '-10', '10.999', 'abc', '1,50', '100000000'])(
    'rechaza importes inválidos: %s',
    value => {
      expect(() => moneyInput(value)).toThrow();
    },
  );
});

describe('adminQuotes.ts - listado de cotizaciones', () => {
  it('rechaza la consulta si Supabase no está configurado', async () => {
    await expect(listAdminQuotes(0, '')).rejects.toThrow(/conexi/i);
  });

  it('consulta cotizaciones sin filtro de estado', async () => {
    const rows = [{ id: 'quote-1' }];
    const query = createQuery({
      data: rows,
      count: 1,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(listAdminQuotes(0, '')).resolves.toEqual({
      rows,
      count: 1,
    });

    expect(mocks.supabase.current.from).toHaveBeenCalledWith('quotes');
    expect(query.order).toHaveBeenCalledWith('created_at', {
      ascending: false,
    });
    expect(query.range).toHaveBeenCalled();
  });

  it('aplica el filtro de estado cuando se proporciona', async () => {
    const query = createQuery({
      data: [],
      count: 0,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await listAdminQuotes(0, 'submitted');

    expect(query.eq).toHaveBeenCalledWith('status', 'submitted');
  });

  it('devuelve cero cuando el conteo es nulo', async () => {
    const query = createQuery({
      data: null,
      count: null,
      error: null,
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(listAdminQuotes(0, '')).resolves.toEqual({
      rows: [],
      count: 0,
    });
  });

  it('traduce errores de consulta', async () => {
    const query = createQuery({
      data: null,
      count: null,
      error: { code: 'OTRO' },
    });

    mocks.supabase.current = {
      from: vi.fn(() => query),
    };

    await expect(listAdminQuotes(0, '')).rejects.toThrow(/operaci/i);
  });
});

describe('adminQuotes.ts - detalle de cotización', () => {
  it('rechaza la consulta si Supabase no está configurado', async () => {
    await expect(getAdminQuote('quote-1')).rejects.toThrow(/conexi/i);
  });

  it('obtiene cotización, artículos, precios, totales e historial', async () => {
    const quote = { id: 'quote-1' };
    const items = [{ id: 'item-1', name: 'Producto' }];
    const pricing = [{ id: 'item-1', unit_price: 100 }];
    const totals = { id: 'quote-1', total: 100 };
    const history = [{ id: 'history-1' }];

    const results = [quote, items, pricing, totals, history];
    let index = 0;

    mocks.supabase.current = {
      from: vi.fn(() => {
        const result = results[index++];
        return createQuery({
          data: result,
          error: null,
        });
      }),
    };

    await expect(getAdminQuote('quote-1')).resolves.toEqual({
      quote,
      address: undefined,
      linkedOrder: undefined,
      batches: [],
      productRequest: undefined,
      items: [{ ...items[0], ...pricing[0] }],
      totals,
      history,
    });

    expect(mocks.supabase.current.from).toHaveBeenCalledTimes(5);
  });

  it('rechaza el detalle cuando falla una consulta', async () => {
    let index = 0;

    mocks.supabase.current = {
      from: vi.fn(() => {
        index++;
        return createQuery({
          data: null,
          error: index === 1 ? { code: 'OTRO' } : null,
        });
      }),
    };

    await expect(getAdminQuote('quote-1')).rejects.toThrow();
  });
});

describe('adminQuotes.ts - envío de cotizaciones', () => {
  it('rechaza el envío si Supabase no está configurado', async () => {
    await expect(
      sendAdminQuote('quote-1', {}, '0', '0', '2026-12-31'),
    ).rejects.toThrow(/conexi/i);
  });

  it('exige una fecha de vigencia', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };

    await expect(
      sendAdminQuote('quote-1', {}, '0', '0', ''),
    ).rejects.toThrow(/fecha de vigencia/i);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('envía los importes y descuentos al servidor', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({ error: null });

    await sendAdminQuote(
      'quote-1',
      { 'item-1': '100.50' },
      '10',
      '5',
      '2026-12-31',
    );

    expect(mocks.rpc).toHaveBeenCalledWith('admin_send_quote', {
      p_quote_id: 'quote-1',
      p_items: [{ id: 'item-1', unit_price: 100.5 }],
      p_discount: 10,
      p_shipping: 5,
      p_valid_until: '2026-12-31',
    });
  });

  it('traduce errores de validación del servidor', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({
      error: { code: '22023', message: 'Importe inválido' },
    });

    await expect(
      sendAdminQuote('quote-1', {}, '0', '0', '2026-12-31'),
    ).rejects.toThrow('Importe inválido');
  });
});

describe('adminQuotes.ts - conversión a pedido', () => {
  it('rechaza la conversión si Supabase no está configurado', async () => {
    await expect(convertAdminQuote('quote-1')).rejects.toThrow(/conexi/i);
  });

  it('convierte una cotización y devuelve el identificador del pedido', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({
      data: 'order-1',
      error: null,
    });

    await expect(convertAdminQuote('quote-1')).resolves.toBe('order-1');

    expect(mocks.rpc).toHaveBeenCalledWith('convert_quote_to_order', {
      p_quote_id: 'quote-1',
    });
  });

  it('rechaza una respuesta sin identificador de pedido', async () => {
    mocks.supabase.current = { rpc: mocks.rpc };
    mocks.rpc.mockResolvedValue({
      data: null,
      error: null,
    });

    await expect(convertAdminQuote('quote-1')).rejects.toThrow(/identificador/i);
  });
});