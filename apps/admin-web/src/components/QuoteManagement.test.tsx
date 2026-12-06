
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import QuoteManagement from './QuoteManagement';
import * as api from '../lib/adminQuotes';

vi.mock('./CatalogShared', async original => ({
  ...await original<typeof import('./CatalogShared')>(),
  CatalogGate: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../lib/adminQuotes', async original => ({
  ...await original<typeof import('../lib/adminQuotes')>(),
  listAdminQuotes: vi.fn(),
  getAdminQuote: vi.fn(),
  sendAdminQuote: vi.fn(),
  convertAdminQuote: vi.fn(),
}));

afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());

it('muestra lista vacía sin inventar solicitudes', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({ rows: [], count: 0 });
  render(<QuoteManagement />);

  expect(await screen.findByText('No hay cotizaciones para esta consulta.'))
    .toBeInTheDocument();
});

it('muestra las cotizaciones recibidas y permite filtrar por estado', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [
      {
        id: 'q-1',
        quote_number: 'COT-101',
        status: 'submitted',
        customer: { full_name: 'Cliente Uno' },
        valid_until: '2026-12-10',
      },
    ],
    count: 1,
  });

  render(<QuoteManagement />);

  expect(await screen.findByText('COT-101')).toBeInTheDocument();
  expect(screen.getByText('Cliente Uno')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Estado de cotización'), {
    target: { value: 'submitted' },
  });

  expect(await screen.findByText('COT-101')).toBeInTheDocument();
  expect(api.listAdminQuotes).toHaveBeenLastCalledWith(0, 'submitted');
});

it('permite reintentar la carga de cotizaciones después de un error', async () => {
  vi.mocked(api.listAdminQuotes)
    .mockRejectedValueOnce(new Error('Error de conexión'))
    .mockResolvedValueOnce({ rows: [], count: 0 });

  render(<QuoteManagement />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Error de conexión');

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('No hay cotizaciones para esta consulta.'))
    .toBeInTheDocument();

  expect(api.listAdminQuotes).toHaveBeenCalledTimes(2);
});

it('muestra un cliente alternativo cuando no hay nombre registrado', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [
      {
        id: 'q-2',
        quote_number: 'COT-102',
        status: 'submitted',
        customer: null,
        customer_id: 'cliente-22',
      },
    ],
    count: 1,
  });

  render(<QuoteManagement />);

  expect(await screen.findByText('cliente-22')).toBeInTheDocument();
});

it('envía precios, descuento, envío y vigencia de la solicitud seleccionada', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q', quote_number: 'COT-1', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q', status: 'submitted', valid_until: '2099-12-01' },
    items: [
      {
        id: 'i',
        unit_price: 50,
        quantity: 2,
        customization_total: 10,
        variant: { sku: 'SKU' },
      },
    ],
    totals: { id: 'q', total: 110 },
    history: [],
  });

  vi.mocked(api.sendAdminQuote).mockRejectedValue(
    new Error('El descuento no puede superar el subtotal'),
  );

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  fireEvent.change(await screen.findByLabelText('Descuento (Bs)'), {
    target: { value: '200' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Enviar oferta al cliente' }));

  expect(await screen.findByRole('alert'))
    .toHaveTextContent('El descuento no puede superar el subtotal');

  expect(api.sendAdminQuote).toHaveBeenCalledWith(
    'q',
    { i: '50' },
    '200',
    '0',
    '2099-12-01',
  );
});

it('convierte solo una oferta aprobada y presenta el identificador devuelto', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q', status: 'approved' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q', status: 'approved', quote_number: 'COT-1' },
    items: [],
    totals: { id: 'q', total: 110 },
    history: [],
  });

  vi.mocked(api.convertAdminQuote).mockResolvedValue('pedido-unico');

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Convertir a pedido' }));

  expect(await screen.findByText(/Pedido disponible: pedido-unico/))
    .toBeInTheDocument();

  expect(screen.queryByRole('button', { name: 'Convertir a pedido' }))
    .not.toBeInTheDocument();
});

it.each(['-1', 'NaN', '1.234', '', '1e4'])(
  'rechaza importe inválido %s',
  value => expect(() => api.moneyInput(value)).toThrow(),
);

it('permite reintentar la carga del detalle después de un error', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-3', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote)
    .mockRejectedValueOnce(new Error('No se pudo cargar el detalle'))
    .mockResolvedValueOnce({
      address: null,
      linkedOrder: null,
      batches: [],
      productRequest: null,
      quote: { id: 'q-3', status: 'submitted' },
      items: [],
      totals: { id: 'quote-total', subtotal: 0, discount_amount: 0, shipping_amount: 0, total: 0 },
      history: [],
    });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByRole('alert'))
    .toHaveTextContent('No se pudo cargar el detalle');

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar detalle' }));

  expect(await screen.findByText('Últimos 20 cambios')).toBeInTheDocument();
  expect(api.getAdminQuote).toHaveBeenCalledTimes(2);
});

it('muestra los importes históricos de una cotización que ya no es editable', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-4', status: 'rejected' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: {
      id: 'q-4',
      quote_number: 'COT-104',
      status: 'rejected',
      customer_notes: null,
      customer_id: 'cliente-4',
    },
    items: [
      {
        id: 'item-4',
        unit_price: 25,
        line_total: 50,
        quantity: 2,
        customization_total: 0,
        variant: { sku: 'SKU-4', product: { name: 'Camisa' } },
      },
    ],
    totals: { id: 'quote-total',
      subtotal: 50,
      discount_amount: 0,
      shipping_amount: 5,
      total: 55,
    },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByText(/Precio histórico:/)).toBeInTheDocument();
  expect(screen.getByText(/Subtotal:/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/Precio unitario/)).not.toBeInTheDocument();

  expect(screen.queryByRole('button', { name: 'Enviar oferta al cliente' }))
    .not.toBeInTheDocument();
});

it('muestra los servicios de una prenda y su modalidad de cobro', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-5', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-5', status: 'submitted' },
    items: [
      {
        id: 'item-5',
        unit_price: 30,
        quantity: 1,
        customization_total: 10,
        variant: { sku: 'SKU-5', product: { name: 'Pantalón' } },
        services: [
          {
            id: 'service-1',
            unit_price_override: 12,
            units: 2,
            pricing_mode_snapshot: 'per_item',
            service: { name: 'Bordado', unit_price: 10, pricing_mode: 'flat' },
          },
          {
            id: 'service-2',
            unit_price_snapshot: 8,
            units: 1,
            pricing_mode_snapshot: 'per_unit',
            service: { name: 'Estampado' },
          },
        ],
      },
    ],
    totals: { id: 'quote-total', subtotal: 30, discount_amount: 0, shipping_amount: 0, total: 30 },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByText(/Bordado/)).toBeInTheDocument();
  expect(screen.getByText(/por prenda/)).toBeInTheDocument();
  expect(screen.getByText(/por unidad de servicio/)).toBeInTheDocument();
});

it('envía correctamente una oferta y muestra la confirmación', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-6', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-6', status: 'submitted', valid_until: '2026-12-20' },
    items: [
      {
        id: 'item-6',
        unit_price: 50,
        quantity: 2,
        customization_total: 10,
        variant: { sku: 'SKU-6' },
      },
    ],
    totals: { id: 'quote-total', subtotal: 110, discount_amount: 0, shipping_amount: 0, total: 110 },
    history: [],
  });

  vi.mocked(api.sendAdminQuote).mockResolvedValue(undefined);

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  await screen.findByText('SKU-6');

  fireEvent.click(await screen.findByRole('button', { name: /enviar oferta/i }));

  expect(await screen.findByText('Oferta enviada. Sus precios quedan congelados.'))
    .toBeInTheDocument();

  expect(api.sendAdminQuote).toHaveBeenCalledWith(
    'q-6',
    { 'item-6': '50' },
    '0',
    '0',
    '2026-12-20',
  );
});

it('muestra el error del servidor cuando falla la conversión a pedido', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-7', status: 'approved' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-7', status: 'approved' },
    items: [],
    totals: { id: 'quote-total', subtotal: 0, discount_amount: 0, shipping_amount: 0, total: 0 },
    history: [],
  });

  vi.mocked(api.convertAdminQuote).mockRejectedValue(
    new Error('La cotización ya fue convertida'),
  );

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Convertir a pedido' }));

  expect(await screen.findByRole('alert'))
    .toHaveTextContent('La cotización ya fue convertida');
});

it('actualiza el listado de cotizaciones al pulsar Actualizar', async () => {
  vi.mocked(api.listAdminQuotes)
    .mockResolvedValueOnce({
      rows: [{ id: 'q-8', quote_number: 'COT-108', status: 'submitted' }],
      count: 1,
    })
    .mockResolvedValueOnce({
      rows: [{ id: 'q-9', quote_number: 'COT-109', status: 'approved' }],
      count: 1,
    });

  render(<QuoteManagement />);

  expect(await screen.findByText('COT-108')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

  expect(await screen.findByText('COT-109')).toBeInTheDocument();
  expect(api.listAdminQuotes).toHaveBeenCalledTimes(2);
});

it('muestra el historial con estados desconocidos y usuario del sistema', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-10', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: {
      id: 'q-10',
      quote_number: 'COT-110',
      status: 'submitted',
    },
    items: [],
    totals: { id: 'quote-total',
      subtotal: 0,
      discount_amount: 0,
      shipping_amount: 0,
      total: 0,
    },
    history: [
      {
        id: 'history-1',
        from_status: null,
        to_status: 'estado_desconocido',
        created_at: '2026-12-03T10:00:00Z',
        changed_by: null,
      },
    ],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByText(/Creación.*estado_desconocido/))
    .toBeInTheDocument();

  expect(screen.getByText(/Sistema/)).toBeInTheDocument();
});

it('usa el mensaje genérico cuando falla la lista con un valor que no es Error', async () => {
  vi.mocked(api.listAdminQuotes).mockRejectedValueOnce('fallo inesperado');

  render(<QuoteManagement />);

  expect(await screen.findByRole('alert'))
    .toHaveTextContent('No se pudo completar la operación.');
});

it('permite editar y enviar una cotización en revisión', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-review', status: 'under_review' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-review', status: 'under_review' },
    items: [
      {
        id: 'item-review',
        unit_price: 40,
        quantity: 2,
        customization_total: 0,
        variant: { sku: 'SKU-REVIEW' },
      },
    ],
    totals: { id: 'quote-total', subtotal: 80, discount_amount: 0, shipping_amount: 0, total: 80 },
    history: [],
  });

  vi.mocked(api.sendAdminQuote).mockResolvedValue(undefined);

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByLabelText('Precio unitario SKU-REVIEW'))
    .toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Válida hasta'), {
    target: { value: '2026-12-31' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Enviar oferta al cliente' }));

  expect(await screen.findByText('Oferta enviada. Sus precios quedan congelados.'))
    .toBeInTheDocument();

  expect(api.sendAdminQuote).toHaveBeenCalledWith(
    'q-review',
    { 'item-review': '40' },
    '0',
    '0',
    '2026-12-31',
  );
});

it('mantiene la vista previa disponible aunque el importe introducido sea inválido', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-invalid', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-invalid', status: 'submitted' },
    items: [
      {
        id: 'item-invalid',
        unit_price: 30,
        quantity: 1,
        customization_total: 0,
        variant: { sku: 'SKU-INVALID' },
      },
    ],
    totals: { id: 'quote-total', subtotal: 30, discount_amount: 0, shipping_amount: 0, total: 30 },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  fireEvent.change(await screen.findByLabelText('Precio unitario SKU-INVALID'), {
    target: { value: '1.234' },
  });

  expect(screen.getByText(/Total propuesto:/)).toBeInTheDocument();

  expect(screen.getByRole('button', { name: 'Enviar oferta al cliente' }))
    .toBeEnabled();
});

it('deshabilita el envío cuando la cotización no contiene prendas', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-empty', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-empty', status: 'submitted' },
    items: [],
    totals: { id: 'quote-total', subtotal: 0, discount_amount: 0, shipping_amount: 0, total: 0 },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByRole('button', { name: 'Enviar oferta al cliente' }))
    .toBeDisabled();
});

it('muestra los valores alternativos cuando faltan datos de prendas y servicios', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-fallback', status: 'submitted' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: {
      id: 'q-fallback',
      status: 'submitted',
      customer: null,
      customer_id: null,
      customer_notes: null,
    },
    items: [
      {
        id: 'item-fallback',
        unit_price: 20,
        quantity: 1,
        customization_total: 0,
        variant: null,
        services: [
          {
            id: 'service-fallback',
            units: 1,
            pricing_mode_snapshot: 'unknown-mode',
            service: null,
          },
        ],
      },
    ],
    totals: { id: 'quote-total', subtotal: 20, discount_amount: 0, shipping_amount: 0, total: 20 },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  expect(await screen.findByText('Prenda')).toBeInTheDocument();

  // "Servicio" aparece en el resumen y en el detalle de la prenda.
  expect(screen.getAllByText('Servicio', { exact: false })).toHaveLength(2);

  expect(screen.getByText(/Modalidad no disponible/)).toBeInTheDocument();
  expect(screen.getByText(/Sin observaciones del cliente/)).toBeInTheDocument();

  // "Sin nombre" aparece en la tabla y en el detalle de la cotización.
  expect(screen.getAllByText(/Sin nombre/)).toHaveLength(2);
});

it('cierra el detalle al pulsar Escape', async () => {
  vi.mocked(api.listAdminQuotes).mockResolvedValue({
    rows: [{ id: 'q-escape', status: 'rejected' }],
    count: 1,
  });

  vi.mocked(api.getAdminQuote).mockResolvedValue({
    address: null,
    linkedOrder: null,
    batches: [],
    productRequest: null,
    quote: { id: 'q-escape', status: 'rejected' },
    items: [],
    totals: { id: 'quote-total', subtotal: 0, discount_amount: 0, shipping_amount: 0, total: 0 },
    history: [],
  });

  render(<QuoteManagement />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver cotización' }));

  const dialog = await screen.findByRole('dialog');
  fireEvent.keyDown(dialog, { key: 'Escape' });

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
