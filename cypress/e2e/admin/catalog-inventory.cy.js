import { api, mockAdmin, navigate, timestamp, visitAdmin } from '../../support/admin';

const category = { id: 'c1', name: 'Esenciales', slug: 'esenciales', is_active: true };
const product = {
  id: 'p1', name: 'Polera de algodón', slug: 'polera-algodon', category_id: 'c1',
  status: 'active', allows_customization: true, categories: category,
};
const sku = 'POL-AZ-M';
const variant = {
  id: 'v1', product_id: 'p1', sku, color_name: 'Azul petróleo', size_code: 'M', base_price: 50,
  status: 'active', products: { name: product.name, status: 'active', categories: { is_active: true } },
  inventory: { quantity_available: 15, minimum_stock: 3 },
};

function rows(req, values) {
  req.reply({ body: values, headers: { 'content-range': values.length ? `0-${values.length - 1}/${values.length}` : '*/0' } });
}

function submitStockEntry(reason) {
  cy.get(`button[aria-label="Registrar movimiento de ${sku}"]`).click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'Cantidad de prendas').find('input').type('5');
    cy.contains('label', 'Motivo').find('textarea').type(reason);
    cy.contains('button', 'Confirmar movimiento').click();
  });
}

describe('Admin Web · Catálogo y prendas terminadas', () => {
  beforeEach(() => {
    mockAdmin();
    api('GET', 'categories', [category]);
    api('GET', 'products', req => rows(req, [product])).as('products');
    api('GET', 'product_variants', req => rows(req, [variant]));
  });

  it('CP-006 abre una variante y comprueba SKU, precio y cierre del editor', () => {
    visitAdmin();
    navigate('Catálogo');
    cy.get('button[aria-label="Variantes de Polera de algodón"]').click();
    cy.contains('tr', sku).should('contain.text', 'Bs 50.00').and('contain.text', 'Azul petróleo');
    cy.get(`button[aria-label="Editar variante ${sku}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="sku"]').should('have.value', sku);
      cy.get('input[name="price"]').should('have.value', '50');
      cy.contains('button', 'Cancelar').click();
    });
    cy.get('[role="dialog"]').should('not.exist');
  });

  it('CP-007 conserva el catálogo restringido cuando el servidor deniega el permiso', () => {
    api('POST', 'rpc/admin_catalog_access', false).as('catalogDenied');
    visitAdmin();
    navigate('Catálogo');
    cy.wait('@catalogDenied');
    cy.get('[role="alert"]').should('contain.text', 'requiere una cuenta de administrador activa');
    cy.contains('button', 'Nuevo producto').should('not.exist');
    cy.get('button[aria-label="Variantes de Polera de algodón"]').should('not.exist');
    cy.get('@products.all').should('have.length', 0);
  });

  it('CP-008 muestra el movimiento de una variante con el saldo resultante', () => {
    api('GET', 'inventory_movements', req => rows(req, [{
      id: 'm1', product_variant_id: variant.id, movement_type: 'purchase',
      quantity_delta: 5, quantity_after: 15, reason: 'Recepción de compra al proveedor',
      created_at: timestamp, profiles: { full_name: 'Administrador Cypress' },
    }])).as('inventoryHistory');
    visitAdmin();
    navigate('Prendas terminadas');
    cy.contains('tr', sku).should('contain.text', '15');
    cy.get(`button[aria-label="Historial de ${sku}"]`).click();
    cy.wait('@inventoryHistory').its('request.query.product_variant_id').should('eq', 'eq.v1');
    cy.get('[role="dialog"]').should('contain.text', 'Recepción de compra al proveedor').and('contain.text', '15');
  });

  it('CP-009 registra una entrada y actualiza el saldo de prendas', () => {
    let quantity = 15;
    api('GET', 'product_variants', req => rows(req, [{ ...variant, inventory: { ...variant.inventory, quantity_available: quantity } }]));
    api('POST', 'rpc/admin_record_inventory_movement', req => {
      quantity += req.body.p_quantity;
      req.reply({ body: { id: 'm2', product_variant_id: variant.id, quantity_delta: 5, quantity_after: quantity } });
    }).as('recordMovement');
    visitAdmin();
    navigate('Prendas terminadas');
    submitStockEntry('Compra Cypress de prueba');
    cy.wait('@recordMovement').its('request.body').should('deep.include', {
      p_variant_id: variant.id, p_direction: 'in', p_quantity: 5, p_reason: 'Compra Cypress de prueba',
    });
    cy.get('[role="dialog"]').should('not.exist');
    cy.contains('tr', sku).find('.stock-amount').should('have.text', '20');
  });

  it('CP-026 recupera una operación de inventario incierta tras recargar', () => {
    const reason = 'Recepción con respuesta incierta';
    const gatewayError = 'La pasarela no pudo confirmar el resultado del movimiento.';
    const initialStock = variant.inventory.quantity_available;
    const movements = new Map();
    let stock = initialStock;
    api('GET', 'product_variants', req => rows(req, [{
      ...variant, inventory: { ...variant.inventory, quantity_available: stock },
    }]));
    api('GET', 'inventory_movements', req => rows(req, [...movements.values()]));
    api('POST', 'rpc/admin_record_inventory_movement', req => {
      const { p_operation_id: operationId, p_quantity: quantity, p_reason: note } = req.body;
      if (movements.has(operationId)) {
        req.reply({ body: movements.get(operationId) });
        return;
      }

      stock += quantity;
      const movement = {
        id: operationId, operation_id: operationId, product_variant_id: variant.id, movement_type: 'purchase',
        quantity_delta: quantity, quantity_after: stock, reason: note, created_at: timestamp,
      };
      movements.set(operationId, movement);
      // A gateway response keeps the outcome uncertain without a transport-level retry.
      if (movements.size === 1) req.reply({ statusCode: 502, body: { message: gatewayError } });
      else req.reply({ body: movement });
    }).as('uncertainMovement');

    visitAdmin();
    navigate('Prendas terminadas');
    submitStockEntry(reason);
    cy.wait('@uncertainMovement').its('response.statusCode').should('eq', 502);
    cy.get('@uncertainMovement.1').its('request.body').should('deep.include', {
      p_variant_id: variant.id, p_direction: 'in', p_quantity: 5, p_reason: reason,
    }).as('originalMovement');
    cy.get('@originalMovement').its('p_operation_id')
      .should('match', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    cy.get('[role="dialog"] [role="alert"]').should('contain.text', gatewayError);

    cy.reload();
    navigate('Prendas terminadas');
    cy.get(`button[aria-label="Registrar movimiento de ${sku}"]`).should('be.disabled');
    cy.contains('button', 'Revisar operación pendiente').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[type="number"]').should('have.value', '5').and('be.disabled');
      cy.get('textarea').should('have.value', reason).and('be.disabled');
      cy.contains('button', 'Reintentar la misma operación').click();
    });

    cy.get('@originalMovement').then(original => {
      cy.wait('@uncertainMovement').should(({ request, response }) => {
        expect(request.body).to.deep.equal(original);
        expect(response.statusCode).to.equal(200);
      });
    });
    cy.contains('button', 'Revisar operación pendiente').should('not.exist');
    cy.contains('tr', sku).find('.stock-amount').should('have.text', String(initialStock + 5));
    cy.get(`button[aria-label="Historial de ${sku}"]`).click();
    cy.get('[role="dialog"] .movement-history li').should('have.length', 1).and('contain.text', reason);
    cy.get('@uncertainMovement.all').should('have.length', 2);
  });
});
