export const fixtureIds = {
  buyer: '00000000-0000-4000-8000-000000000011',
  otherBuyer: '00000000-0000-4000-8000-000000000012',
  operator: '00000000-0000-4000-8000-000000000013',
  product: '00000000-0000-4000-8000-000000000014',
  draft: '00000000-0000-4000-8000-000000000015',
  buyerQuote: '00000000-0000-4000-8000-000000000016',
  otherQuote: '00000000-0000-4000-8000-000000000017',
  order: '00000000-0000-4000-8000-000000000018',
  request: '00000000-0000-4000-8000-000000000019',
};

// These identities only exist in the ephemeral fixture database.
export const fixtureTokens = {
  buyer: 'fixture-buyer',
  otherBuyer: 'fixture-other-buyer',
  operator: 'fixture-operator',
};

const quoteRequest = {
  p_request_id: fixtureIds.request,
  p_lines: [{ product_id: fixtureIds.product, sizes: { M: 2 }, color: 'Azul', design: null }],
  p_notes: 'Bordado',
  p_delivery_method: 'pickup',
  p_delivery_address_id: null,
};

const errorDetails = response => ({ status: response.status, code: response.body.code });
const quoteIds = response => ({ status: response.status, ids: response.body.quotes.map(quote => quote.id).sort() });

export const apiScenarios = [
  {
    id: 'TF-CP-406',
    name: 'Catálogo público HTTP',
    given: 'el catálogo contiene una prenda publicada y una en borrador',
    when: 'se consulta storefront_products como visitante',
    then: 'se devuelve solo la prenda publicada con su variante',
    calls: [{
      rpc: 'storefront_products',
      select: response => ({
        status: response.status,
        products: response.body.map(product => ({
          id: product.product_id, sizes: product.variants.map(variant => variant.size),
        })),
      }),
      expected: { status: 200, products: [{ id: fixtureIds.product, sizes: ['M'] }] },
    }],
  },
  {
    id: 'TF-CP-407',
    name: 'Actividad sin sesión',
    given: 'la solicitud no presenta una sesión',
    when: 'intenta consultar customer_activity',
    then: 'se exige autenticación y se devuelve el código de autorización',
    calls: [{
      rpc: 'customer_activity',
      select: errorDetails,
      expected: { status: 401, code: '42501' },
    }],
  },
  {
    id: 'TF-CP-408',
    name: 'Aislamiento de cotizaciones por cliente',
    given: 'dos clientes tienen cotizaciones distintas',
    when: 'cada cliente consulta su actividad',
    then: 'la respuesta contiene únicamente la cotización de su propietario',
    calls: [
      { as: 'buyer', rpc: 'customer_activity', select: quoteIds, expected: { status: 200, ids: [fixtureIds.buyerQuote] } },
      { as: 'otherBuyer', rpc: 'customer_activity', select: quoteIds, expected: { status: 200, ids: [fixtureIds.otherQuote] } },
    ],
  },
  {
    id: 'TF-CP-409',
    name: 'Autorización de la cola del taller',
    given: 'hay un pedido confirmado y una sesión de cliente y de operario',
    when: 'ambas sesiones intentan consultar staff_work_orders',
    then: 'el cliente recibe 403 y el operario obtiene el pedido de la cola',
    calls: [
      { as: 'buyer', rpc: 'staff_work_orders', select: errorDetails, expected: { status: 403, code: '42501' } },
      {
        as: 'operator', rpc: 'staff_work_orders',
        select: response => ({ status: response.status, ids: response.body.map(order => order.id) }),
        expected: { status: 200, ids: [fixtureIds.order] },
      },
    ],
  },
  {
    id: 'TF-CP-410',
    name: 'Idempotencia HTTP de la cotización',
    given: 'el cliente tiene una solicitud válida de cotización con identificador fijo',
    when: 'se envía dos veces y luego se reutiliza el identificador con una cantidad distinta',
    then: 'el reintento válido conserva el identificador, el conflicto se rechaza y solo se registra una cotización nueva',
    calls: [
      { as: 'buyer', rpc: 'customer_request_bulk_quote', body: quoteRequest, expected: { status: 200, body: fixtureIds.request } },
      { as: 'buyer', rpc: 'customer_request_bulk_quote', body: quoteRequest, expected: { status: 200, body: fixtureIds.request } },
      {
        as: 'buyer', rpc: 'customer_request_bulk_quote',
        body: { ...quoteRequest, p_lines: [{ ...quoteRequest.p_lines[0], sizes: { M: 3 } }] },
        select: errorDetails,
        expected: { status: 400, code: '22023' },
      },
      { as: 'buyer', rpc: 'customer_activity', select: quoteIds, expected: { status: 200, ids: [fixtureIds.buyerQuote, fixtureIds.request] } },
    ],
  },
];
