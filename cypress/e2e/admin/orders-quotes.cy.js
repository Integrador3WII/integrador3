import { api, mockAdmin, navigate, timestamp, visitAdmin } from '../../support/admin';
import { given, when, then } from '../../support/portal-fixtures.js';

const orderId = '10000000-0000-4000-8000-000000000001';
const submittedId = '20000000-0000-4000-8000-000000000001';
const approvedId = '20000000-0000-4000-8000-000000000002';
const sku = 'POL-AZ-M';
const customer = { full_name: 'Cliente Cypress' };

function mockOrders() {
  let order = {
    id: orderId, order_number: 'ORD-000012', status: 'confirmed', total: 110,
    created_at: timestamp, customer, delivery_method: 'pickup',
  };
  const history = [];
  api('GET', 'orders', req => {
    req.reply({ body: req.headers.accept?.includes('vnd.pgrst.object') ? order : [order] });
  });
  api('GET', 'order_items', [{
    id: 'oi', product_name_snapshot: 'Polera de algodón', sku_snapshot: sku, quantity: 2, unit_price: 50,
  }]);
  api('GET', 'order_material_requirements', [{
    id: 'mat', order_item_id: 'oi', material_name_snapshot: 'Tela de algodón', unit_snapshot: 'm',
    planned_quantity: 3.3, reserved_quantity: 3.3, consumed_quantity: 0,
  }]);
  api('GET', 'order_status_history', req => req.reply({ body: history }));
  api('GET', 'quality_checks', []);
  api('POST', 'rpc/admin_order_work', { can_assign: false, operators: [], tasks: [] });
  api('POST', 'rpc/transition_order_status', req => {
    const { p_new_status, p_note } = req.body;
    history.push({ id: 'h', from_status: order.status, to_status: p_new_status, note: p_note, created_at: timestamp });
    order = { ...order, status: p_new_status };
    req.reply({ statusCode: 204 });
  }).as('transition');
}

function mockQuotes() {
  const submitted = {
    id: submittedId, quote_number: 'COT-000021', status: 'submitted', customer,
    valid_until: '2035-12-15', discount_amount: 0, shipping_amount: 10, delivery_method: 'delivery', created_at: timestamp,
  };
  const approved = { ...submitted, id: approvedId, quote_number: 'COT-000022', status: 'approved' };
  api('GET', 'quotes', req => {
    const id = req.query.id;
    req.reply({ body: req.headers.accept?.includes('vnd.pgrst.object')
      ? (id === `eq.${approvedId}` ? approved : submitted) : [submitted, approved] });
  });
  api('GET', 'quote_items', [{
    id: 'qi', quantity: 2, variant: { sku, product: { name: 'Polera de algodón' } },
  }]);
  api('GET', 'v_quote_item_pricing', [{ id: 'qi', quantity: 2, unit_price: 50, customization_total: 0, line_total: 100 }]);
  api('GET', 'v_quote_totals', { id: submittedId, subtotal: 100, shipping_amount: 10, discount_amount: 0, total: 110 });
  api('GET', 'quote_status_history', []);
  api('POST', 'rpc/admin_send_quote', req => {
    submitted.status = 'sent';
    req.reply({ statusCode: 204 });
  }).as('sendQuote');
  api('POST', 'rpc/convert_quote_to_order', req => req.reply({
    body: JSON.stringify(orderId),
    headers: { 'Content-Type': 'application/json' },
  })).as('convertQuote');
}

describe('Admin Web · Pedidos y cotizaciones', () => {
  beforeEach(() => mockAdmin());

  it('TF-CP-003 combina filtros de cliente, estado y fechas de Bolivia', () => {
    given('el taller tiene pedidos en diferentes estados y fechas');
    const completed = {
      id: orderId, order_number: 'ORD-000012', status: 'delivered',
      total: 110, created_at: '2026-12-04T14:00:00Z',
    };
    const other = { ...completed, id: submittedId, order_number: 'ORD-000013', status: 'confirmed' };
    api('GET', 'orders', req => {
      const filters = new URL(req.url).searchParams;
      if (req.query.status === 'eq.delivered' && req.query['customer.full_name'] === 'ilike.%Ana%'
        && filters.getAll('created_at').length === 2) {
        req.alias = 'filteredOrders';
        req.reply({ body: [completed], headers: { 'Content-Range': '0-0/1' } });
      } else {
        req.reply({ body: [completed, other], headers: { 'Content-Range': '0-1/2' } });
      }
    });
    visitAdmin();
    navigate('Pedidos');
    cy.contains('tr', other.order_number).should('be.visible');
    when('se combinan cliente, estado y el mismo día de inicio y fin');
    cy.contains('label', /^Estado/).find('select').select('delivered');
    cy.contains('label', /^Desde/).find('input').type('2026-12-04');
    cy.contains('label', /^Hasta/).find('input').type('2026-12-04');
    cy.get('input[placeholder="Buscar por nombre"]').type('Ana');
    then('la API recibe los límites del día de Bolivia y solo se presenta el pedido elegible');
    cy.wait('@filteredOrders').then(({ request }) => {
      expect(new URL(request.url).searchParams.getAll('created_at')).to.deep.equal([
        'gte.2026-12-04T04:00:00.000Z', 'lt.2026-12-05T04:00:00.000Z',
      ]);
    });
    cy.get('tbody tr').should('have.length', 1).and('contain.text', completed.order_number);
    cy.contains('button', 'Quitar filtros').click();
    cy.contains('tr', other.order_number).should('be.visible');
  });

  it('CP-010 registra una transición del pedido y muestra su historial', () => {
    mockOrders();
    visitAdmin();
    navigate('Pedidos');
    cy.contains('tr', 'ORD-000012').contains('button', 'Ver pedido').click();
    cy.get('[role="dialog"]').should('contain.text', sku);
    cy.contains('label', 'Nuevo estado').find('select').select('in_production');
    cy.contains('label', /^Observación/).find('textarea,input').type('Inicio de producción');
    cy.contains('button', 'Confirmar cambio').click();
    cy.wait('@transition').its('request.body').should('deep.equal', {
      p_order_id: orderId, p_new_status: 'in_production', p_note: 'Inicio de producción',
    });
    cy.contains('Estado actualizado.').scrollIntoView().should('be.visible');
    cy.contains('Inicio de producción').scrollIntoView();
    cy.contains('Inicio de producción').should('be.visible');
  });

  it('CP-011 muestra el rechazo del servidor al cambiar un pedido', () => {
    mockOrders();
    api('POST', 'rpc/transition_order_status', req => req.reply({
      statusCode: 409, body: { code: 'P0001', message: 'El estado del pedido ya cambió' },
    })).as('transitionRejected');
    visitAdmin();
    navigate('Pedidos');
    cy.contains('button', 'Ver pedido').click();
    cy.contains('label', 'Nuevo estado').find('select').select('in_production');
    cy.contains('button', 'Confirmar cambio').click();
    cy.wait('@transitionRejected').its('response.statusCode').should('eq', 409);
    cy.get('[role="alert"]').should('contain.text', 'El estado del pedido ya cambió');
    cy.contains('Estado actualizado.').should('not.exist');
  });

  it('CP-012 envía una oferta con el precio unitario editado', () => {
    mockQuotes();
    visitAdmin();
    navigate('Cotizaciones');
    cy.contains('tr', 'COT-000021').contains('button', 'Ver cotización').click();
    cy.contains('label', `Precio unitario ${sku}`).find('input').clear().type('45.25');
    cy.contains('button', 'Enviar oferta al cliente').click();
    cy.wait('@sendQuote').its('request.body').should('deep.equal', {
      p_quote_id: submittedId, p_items: [{ id: 'qi', unit_price: 45.25 }],
      p_discount: 0, p_shipping: 10, p_valid_until: '2035-12-15',
    });
    cy.contains('Oferta enviada. Sus precios quedan congelados.').should('be.visible');
    cy.contains('tr', 'COT-000021').should('contain.text', 'Enviada al cliente');
  });

  it('CP-013 convierte una cotización aprobada y muestra el pedido resultante', () => {
    mockQuotes();
    visitAdmin();
    navigate('Cotizaciones');
    cy.contains('tr', 'COT-000022').contains('button', 'Ver cotización').click();
    cy.contains('button', 'Convertir a pedido').click();
    cy.wait('@convertQuote').its('request.body').should('deep.equal', { p_quote_id: approvedId });
    cy.contains('Pedido disponible:').should('contain.text', orderId);
    cy.contains('button', 'Convertir a pedido').should('not.exist');
    cy.contains('button', 'Abrir pedido').should('be.visible');
  });

  it('CP-027 exige un motivo válido antes de cancelar un pedido', () => {
    mockOrders();
    visitAdmin();
    navigate('Pedidos');
    cy.contains('tr', 'ORD-000012').contains('button', 'Ver pedido').click();
    cy.contains('label', 'Nuevo estado').find('select').select('cancelled');
    cy.contains('label', /^Observación/).find('textarea').type('      ');
    cy.contains('button', 'Confirmar cambio').click();
    cy.get('[role="dialog"] [role="alert"]').should('contain.text', 'La cancelación requiere un motivo');
    cy.get('@transition.all').should('have.length', 0);

    const note = 'Cancelación solicitada por el cliente';
    cy.contains('label', /^Observación/).find('textarea').clear().type(note);
    cy.contains('button', 'Confirmar cambio').click();
    cy.wait('@transition').its('request.body').should('deep.equal', {
      p_order_id: orderId, p_new_status: 'cancelled', p_note: note,
    });
    cy.contains('tr', 'ORD-000012').should('contain.text', 'Cancelado');
    cy.get('[aria-label="Historial de estados"]')
      .should('contain.text', 'Confirmado → Cancelado').and('contain.text', note);
    cy.contains('button', 'Confirmar cambio').should('not.exist');
  });

  it('CP-028 rechaza un precio inválido y permite corregirlo antes de enviar', () => {
    mockQuotes();
    visitAdmin();
    navigate('Cotizaciones');
    cy.contains('tr', 'COT-000021').contains('button', 'Ver cotización').click();
    const price = () => cy.contains('label', `Precio unitario ${sku}`).find('input');
    price().clear().type('45.255');
    cy.contains('button', 'Enviar oferta al cliente').click();
    cy.get('[role="dialog"] [role="alert"]').should('contain.text', 'máximo de dos decimales');
    cy.get('@sendQuote.all').should('have.length', 0);
    cy.contains('tr', 'COT-000021').should('contain.text', 'Solicitud recibida');

    price().clear().type('0');
    cy.contains('button', 'Enviar oferta al cliente').click();
    cy.wait('@sendQuote').its('request.body.p_items').should('deep.equal', [{ id: 'qi', unit_price: 0 }]);
    cy.get('[role="dialog"] [role="alert"]').should('not.exist');
    cy.contains('tr', 'COT-000021').should('contain.text', 'Enviada al cliente');
  });

  it('TF-CP-001 confirma una oferta mayorista con cantidades por talla', () => {
    given('una solicitud tiene dos tallas para la misma prenda');
    mockQuotes();
    const bulk = {
      id: submittedId, quote_number: 'COT-000021', status: 'submitted', customer,
      valid_until: '2035-12-15', discount_amount: 0, shipping_amount: 10, delivery_method: 'delivery', created_at: timestamp,
      batches: [{ position: 1, product_name: 'Polera', sizes: { M: 2, L: 3 }, color: 'Azul', design: null }],
    };
    api('GET', 'quotes', req => req.reply({ body: req.headers.accept?.includes('vnd.pgrst.object') ? bulk : [bulk] }));
    api('GET', 'quote_items', []);
    api('GET', 'v_quote_item_pricing', []);
    api('POST', 'rpc/admin_send_bulk_offer', req => {
      bulk.status = 'sent';
      req.reply({ statusCode: 204 });
    }).as('bulkOffer');
    visitAdmin();
    navigate('Cotizaciones');
    cy.contains('button', 'Ver cotización').click();
    when('el administrador confirma un precio para cada talla');
    for (const [label, value] of [['2 unidades · M', '50'], ['3 unidades · L', '70']]) {
      cy.contains('legend', label).parent().within(() => {
        cy.contains('label', /Precio/).find('input').type(value);
      });
    }
    cy.contains('button', 'Enviar oferta al cliente').click();
    then('la API recibe las dos líneas y se confirma el envío al cliente');
    cy.wait('@bulkOffer').its('request.body').should('deep.equal', {
      p_quote_id: submittedId, p_offers: [
        { position: 1, requested: 'M', size: 'M', color: 'Azul', price: 50 },
        { position: 1, requested: 'L', size: 'L', color: 'Azul', price: 70 },
      ],
      p_discount: 0, p_shipping: 10, p_valid_until: '2035-12-15',
    });
    cy.contains('tr', 'COT-000021').should('contain.text', 'Enviada al cliente');
  });

  it('TF-CP-002 conserva la cotización aprobada si la API rechaza la conversión', () => {
    given('una oferta aprobada cuyo producto no tiene stock suficiente');
    mockQuotes();
    api('POST', 'rpc/convert_quote_to_order', req => req.reply({
      statusCode: 400, body: { code: 'P0001', message: 'Stock insuficiente para convertir el pedido' },
    })).as('convertRejected');
    visitAdmin();
    navigate('Cotizaciones');
    cy.contains('tr', 'COT-000022').contains('button', 'Ver cotización').click();
    when('el administrador solicita convertirla');
    cy.contains('button', 'Convertir a pedido').click();
    cy.wait('@convertRejected').its('request.body').should('deep.equal', { p_quote_id: approvedId });
    then('la interfaz presenta el motivo y permite reintentar sin mostrar un pedido creado');
    cy.get('[role=dialog] [role=alert]').should('contain.text', 'Stock insuficiente');
    cy.contains('Pedido disponible:').should('not.exist');
    cy.contains('button', 'Convertir a pedido').should('be.enabled');
  });
});
