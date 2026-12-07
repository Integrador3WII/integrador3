import { button, email, field, fitsViewport, given, jacket, logIn, password, profile, product, rpc, stubLogin, stubRegistration, then, when } from '../../support/portal-fixtures.js';

const quoteId = '55555555-5555-4555-8555-555555555555';
const item = { name: product.product_name, color: 'Azul', size: 'M', quantity: 2, total: 95 };
const quote = { id: quoteId, quote_number: 'COT-000123', status: 'sent', total: 95, items: [item] };
const delivery = {
  id: '66666666-6666-4666-8666-666666666666',
  order_number: 'ORD-000123', status: 'delivered', total: 95, items: [], history: [],
};

function openCatalog(rows = [product, jacket]) {
  rpc('storefront_products', rows);
  cy.visit('/');
  button(/^Catálogo$/).click();
  cy.wait('@storefront_products');
}

function addPolera(quantity = '2') {
  cy.get('.client-product').contains('h3', product.product_name).closest('.client-product').within(() => {
    button(/^Cotizar prenda$/).click();
  });
  cy.get('dialog').within(() => {
    cy.get('input[aria-label="Cantidad talla M"]').clear().type(quantity);
    button(/^Agregar a mi selección$/).click();
  });
}

function signInClient(activity = { quotes: [], orders: [] }) {
  stubLogin();
  rpc('customer_profile', profile);
  rpc('customer_activity', activity);
  rpc('storefront_products', [product]);
  cy.visit('/');
  button(/^Acceder$/).click();
  logIn();
  cy.wait('@customer_profile');
}

describe('Cliente · catálogo, cotización y seguimiento', () => {
  beforeEach(() => {
    cy.intercept('GET', '**/rest/v1/quote_batches?*', []);
    cy.intercept('GET', '**/rest/v1/quote_product_requests?*', []);
  });
  it('TF-CP-101 filtra, ordena y recupera un catálogo sin coincidencias', () => {
    given('hay una polera M y una chaqueta L publicadas');
    openCatalog();
    when('se selecciona la categoría Chaquetas y la talla M');
    button(/^Chaquetas$/).click();
    cy.contains('label', 'Talla publicada').find('select').select('M');
    then('se muestra el estado vacío y se pueden limpiar los filtros');
    cy.contains('No encontramos prendas para esta selección.').should('be.visible');
    button(/^Limpiar filtros$/).click();
    field(/Ordenar por/).select('high');
    cy.get('.client-product h3').first().should('have.text', jacket.product_name);
    field(/Buscar prendas/).type('algodón');
    cy.get('.client-product h3').should('have.length', 1).and('have.text', product.product_name);
  });

  it('TF-CP-102 conserva el borrador al recargar y solicita acceso antes de enviarlo', () => {
    given('una persona invitada añade unidades a su cotización');
    openCatalog([product]);
    addPolera();
    when('vuelve a la selección después de recargar');
    cy.reload();
    button(/^Mi selección/).click();
    then('se conservan la prenda y las unidades, y el envío solicita autenticación');
    cy.get('.client-estimate strong').should('have.text', '2');
    cy.contains(product.product_name).should('be.visible');
    button(/^Solicitar cotización$/).click();
    cy.get('input[type=email]').should('be.visible');
  });

  it('TF-CP-103 reintenta el envío fallido con el mismo identificador', () => {
    given('el servidor devuelve un error temporal en el primer envío');
    const attempts = [];
    stubLogin();
    rpc('customer_profile', profile);
    rpc('customer_activity', request => request.reply({
      statusCode: 200,
      body: { quotes: attempts.length === 2 ? [{ ...quote, status: 'submitted' }] : [], orders: [] },
    }));
    rpc('customer_request_bulk_quote', request => {
      expect(request.body.p_lines).to.deep.equal([
        { product_id: product.product_id, sizes: { M: 2 }, color: null, design: null },
      ]);
      expect(request.body.p_notes).to.equal('Bordado al frente');
      attempts.push(request.body.p_request_id);
      if (attempts.length === 1) request.reply({ statusCode: 503, body: { message: 'Fallo temporal' } });
      else request.reply({ statusCode: 200, body: JSON.stringify(quoteId), headers: { 'content-type': 'application/json' } });
    });
    openCatalog([product]);
    addPolera();
    button(/^Mi selección/).click();
    field(/Detalles de personalización/).type('Bordado al frente');
    button(/^Solicitar cotización$/).click();
    logIn();
    cy.wait('@customer_request_bulk_quote').its('response.statusCode').should('eq', 503);
    cy.contains('[role=alert]', 'No se pudo completar').should('be.visible');
    when('la persona vuelve a enviar el mismo borrador');
    button(/^Solicitar cotización$/).click();
    cy.wait('@customer_request_bulk_quote').its('response.statusCode').should('eq', 200);
    then('se reutiliza la clave de la solicitud y aparece una sola cotización');
    cy.contains('h3', quote.quote_number).should('be.visible');
    cy.then(() => {
      expect(attempts).to.have.length(2);
      expect(attempts[0]).to.match(/^[a-f0-9-]{36}$/i);
      expect(attempts[1]).to.equal(attempts[0]);
    });
  });

  for (const [id, approve, action, status, feedback] of [
    ['TF-CP-104', true, 'Aprobar oferta', 'approved', 'Oferta aprobada.'],
    ['TF-CP-105', false, 'Rechazar oferta', 'rejected', 'Oferta rechazada.'],
  ]) {
    it(`${id} registra la respuesta del cliente a una oferta`, () => {
      given('hay una oferta enviada y un pedido entregado en la actividad');
      let current = quote;
      signInClient();
      rpc('customer_activity', request => request.reply({
        statusCode: 200, body: { quotes: [current], orders: [delivery] },
      }));
      rpc('respond_to_quote', request => {
        expect(request.body).to.deep.equal({ p_quote_id: quoteId, p_approve: approve });
        current = { ...quote, status };
        request.reply({ statusCode: 200, body: null });
      });
      button(/^Mis cotizaciones y pedidos$/).click();
      cy.contains(delivery.order_number).should('be.visible');
      when(`el cliente elige «${action}»`);
      button(new RegExp(`^${action}$`)).click();
      cy.wait('@respond_to_quote');
      then('se confirma la respuesta y la oferta deja de aceptar acciones');
      cy.contains('[role=status]', feedback).should('be.visible');
      cy.contains('button', /^Aprobar oferta$/).should('not.exist');
      cy.contains('button', /^Rechazar oferta$/).should('not.exist');
    });
  }

  it('TF-CP-106 guarda una dirección y muestra los datos devueltos al reabrir el perfil', () => {
    given('el cliente tiene un perfil sin dirección de entrega');
    signInClient();
    let currentProfile = profile;
    rpc('customer_profile', request => request.reply({ statusCode: 200, body: currentProfile }));
    rpc('customer_save_profile', request => {
      expect(request.body).to.deep.include({
        p_full_name: profile.full_name, p_phone: '70000000',
      });
      expect(request.body.p_address).to.include({ city: 'Sucre' });
      currentProfile = { ...profile, phone: '70000000', address: { ...request.body.p_address, id: quoteId } };
      request.reply({ statusCode: 200, body: currentProfile });
    });
    when('guarda sus datos de entrega');
    button(/^Mi perfil$/).click();
    field(/^Teléfono\s*$/).type('70000000');
    field(/Agregar dirección de entrega/).check();
    field(/^Destinatario/).type('Ana Cliente');
    field(/^Teléfono de entrega/).type('70000000');
    field(/^Dirección\s*$/).type('Calle Uno 123');
    field(/^Ciudad/).type('Sucre');
    button(/^Guardar perfil$/).click();
    cy.wait('@customer_save_profile');
    then('se confirma el guardado y la ciudad sigue visible al volver al perfil');
    cy.contains('Tu perfil está guardado.').should('be.visible');
    button(/^Catálogo$/).click();
    button(/^Mi perfil$/).click();
    field(/^Ciudad/).should('have.value', 'Sucre');
  });

  for (const [id, width, height] of [['TF-CP-107', 390, 844], ['TF-CP-108', 768, 1024], ['TF-CP-109', 1440, 900]]) {
    it(`${id} permite usar catálogo y cotización a ${width} px`, () => {
      given(`un viewport de ${width} × ${height}`);
      cy.viewport(width, height);
      openCatalog([product]);
      when('se abre el configurador y se agrega la prenda');
      addPolera();
      button(/^Mi selección/).click();
      then('el flujo conserva sus acciones sin desbordamiento horizontal del documento');
      button(/^Solicitar cotización$/).should('be.visible');
      fitsViewport();
    });
  }

  it('TF-CP-110 limpia la sesión y oculta el acceso a datos personales tras cerrar sesión', () => {
    given('un cliente autenticado accede a su perfil');
    signInClient();
    button(/^Mi perfil$/).click();
    when('cierra sesión y recarga la página');
    button(/^Cerrar sesión$/).click();
    cy.wait('@logout');
    cy.reload();
    then('se pide autenticación y la navegación privada desaparece');
    button(/^Acceder$/).should('be.visible');
    cy.contains('button', /^Mi perfil$/).should('not.exist');
    cy.contains('button', /^Mis cotizaciones y pedidos$/).should('not.exist');
  });

  it('TF-CP-111 registra una cuenta de cliente y habilita el perfil', () => {
    given('un visitante todavía no tiene una cuenta');
    stubRegistration();
    rpc('customer_profile', profile);
    rpc('storefront_products', [product]);
    cy.visit('/');
    button(/^Acceder$/).click();
    button(/^Crear una cuenta$/).click();
    when('completa y envía el registro');
    field(/^Nombre completo/).type(profile.full_name);
    cy.get('input[type=email]').type(email);
    cy.get('input[type=password]').type(password, { log: false });
    button(/^Registrarme$/).click();
    cy.wait('@registration');
    then('la sesión de prueba permite abrir el perfil de la cuenta creada');
    button(/^Mi perfil$/).click();
    field(/^Nombre completo/).should('have.value', profile.full_name);
  });

  it('TF-CP-112 permite corregir tallas y quitar una línea del borrador', () => {
    given('hay dos unidades de una polera en la selección');
    openCatalog([product]);
    addPolera();
    button(/^Mi selección/).click();
    when('el cliente edita las cantidades');
    cy.get('.client-selection').within(() => button(/^Editar$/).click());
    cy.get('dialog').within(() => {
      cy.get('input[aria-label="Cantidad talla M"]').clear().type('4');
      button(/^Guardar cambios$/).click();
    });
    then('se actualiza el total y, tras quitar la línea, se bloquea el envío vacío');
    cy.get('.client-estimate strong').should('have.text', '4');
    cy.get('.client-selection').within(() => {
      button(/^Quitar$/).click();
      button(/^Solicitar cotización$/).should('be.disabled');
    });
    cy.get('.client-estimate strong').should('have.text', '0');
    cy.reload();
    button(/^Solicitar cotización$/).should('be.disabled');
  });

  it('TF-CP-113 presenta estados, historial fechado y detalle de entrega de un pedido', () => {
    given('la actividad del cliente contiene pedidos en curso, entregados y cancelados');
    const timeline = ['confirmed', 'in_production', 'quality_check', 'ready', 'delivered']
      .map((status, index) => ({ status, created_at: `2026-12-0${index + 1}T14:00:00Z` }));
    const completed = {
      ...delivery, items: [item], history: timeline, delivery_method: 'delivery',
      shipping_recipient_name: 'Ana Cliente', shipping_address: 'Calle Uno 123', shipping_city: 'Sucre',
    };
    signInClient({ quotes: [{ ...quote, status: 'approved', order_id: completed.id, order_number: completed.order_number }], orders: [
      { ...delivery, id: 'cancelled', order_number: 'ORD-000124', status: 'cancelled' },
      { ...delivery, id: 'working', order_number: 'ORD-000125', status: 'in_production' },
    ] });
    rpc('customer_order_detail', request => {
      expect(request.body).to.deep.equal({ p_order_id: completed.id });
      request.reply({ body: completed });
    });
    when('el cliente abre la actividad y el historial del pedido entregado');
    button(/^Mis cotizaciones y pedidos$/).click();
    cy.contains('article', 'ORD-000124').find('.activity-status').should('have.text', 'Cancelado');
    cy.contains('article', 'ORD-000125').find('.activity-status').should('have.text', 'En producción');
    button(/^Ver pedido ORD-000123$/).click();
    cy.wait('@customer_order_detail');
    cy.get('section[aria-label="Detalle del pedido"]').within(() => {
      cy.contains('summary', 'Ver detalle del pedido').click();
      cy.contains('summary', 'Ver historial').click();
      then('se ven la prenda, el destino y las fechas de cada transición');
      cy.contains(product.product_name).should('be.visible');
      cy.contains('Calle Uno 123 · Sucre').should('be.visible');
      cy.get('.client-timeline li strong').then(values => {
        expect([...values].map(value => value.textContent)).to.deep.equal([
          'Confirmado', 'En producción', 'Control de calidad', 'Listo', 'Entregado',
        ]);
      });
      cy.get('.client-timeline time').should('have.length', 5).and('be.visible');
      cy.get('.client-timeline time').last().should('have.attr', 'datetime', timeline.at(-1).created_at);
    });
  });

  it('TF-CP-114 informa el rechazo de credenciales del cliente', () => {
    given('Auth rechaza las credenciales de acceso');
    rpc('storefront_products', [product]);
    cy.intercept({ method: 'POST', pathname: '/auth/v1/token', query: { grant_type: 'password' } }, {
      statusCode: 400, body: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
    }).as('rejectedClientLogin');
    cy.visit('/');
    button(/^Acceder$/).click();
    when('la persona intenta iniciar sesión');
    cy.get('input[type=email]').type(email);
    cy.get('input[type=password]').type('credenciales-de-prueba', { log: false });
    button(/^Entrar$/).click();
    cy.wait('@rejectedClientLogin').its('response.statusCode').should('eq', 400);
    then('el formulario permite corregir los datos y la actividad sigue protegida');
    cy.contains('[role=alert]', 'Revisa tus credenciales').should('be.visible');
    button(/^Entrar$/).should('be.enabled');
    cy.contains('button', /^Mis cotizaciones y pedidos$/).should('not.exist');
  });

  it('TF-CP-115 recupera el catálogo al restablecerse la consulta pública', () => {
    given('la consulta de prendas falla hasta que se restablece el servicio');
    let available = false;
    rpc('storefront_products', req => req.reply(available
      ? { statusCode: 200, body: [product] }
      : { statusCode: 503, body: { message: 'Catálogo de prueba indisponible' } }));
    cy.visit('/#catalog-title');
    button(/^Reintentar catálogo$/).should('be.visible');
    cy.contains('h3', product.product_name).should('not.exist');
    when('se restablece la consulta y la persona pulsa reintentar');
    cy.then(() => { available = true; });
    button(/^Reintentar catálogo$/).click();
    then('se vuelve a presentar la prenda publicada y desaparece el error');
    cy.contains('h3', product.product_name).should('be.visible');
    cy.contains('button', /^Reintentar catálogo$/).should('not.exist');
  });

  it('TF-CP-116 solicita una dirección antes de enviar una cotización a domicilio', () => {
    given('el cliente inició sesión y todavía no guardó una dirección');
    rpc('customer_request_bulk_quote', { message: 'El formulario debía impedir esta llamada' });
    signInClient();
    button(/^Catálogo$/).click();
    addPolera();
    button(/^Mi selección/).click();
    when('selecciona entrega a domicilio e intenta enviar la cotización');
    field(/^Entrega/).select('delivery');
    button(/^Solicitar cotización$/).click();
    then('la interfaz solicita completar la dirección y conserva la selección');
    cy.contains('[role=alert]', 'Completa la dirección').should('be.visible');
    cy.get('.client-estimate strong').should('have.text', '2');
    cy.get('@customer_request_bulk_quote.all').should('have.length', 0);
  });
});
