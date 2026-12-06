import { account, api, mockAdmin, navigate, visitAdmin } from '../../support/admin';

const material = {
  id: '30000000-0000-4000-8000-000000000001', code: 'TEL-ALG-01', name: 'Tela de algodón',
  unit: 'm', is_active: true, quantity_on_hand: 20, quantity_reserved: 4, reorder_point: 5,
};
const variant = {
  id: '40000000-0000-4000-8000-000000000001', sku: 'POL-AZ-M', color_name: 'Azul petróleo',
  size_code: 'M', fulfillment_mode: 'stock', products: { name: 'Polera de algodón' },
};

function mockMaterials() {
  api('GET', 'materials', [material]);
  api('GET', 'product_variants', [variant]);
}

describe('Admin Web · Materiales y usuarios', () => {
  it('CP-014 registra la recepción de material y refleja el saldo disponible', () => {
    mockAdmin();
    mockMaterials();
    let onHand = material.quantity_on_hand;
    api('GET', 'materials', req => req.reply({ body: [{ ...material, quantity_on_hand: onHand }] }));
    api('POST', 'rpc/admin_receive_material', req => {
      onHand += req.body.p_quantity;
      req.reply({ statusCode: 204 });
    }).as('receiveMaterial');
    visitAdmin();
    navigate('Materiales y producción');
    cy.contains('.material-card', material.name).find('.material-balance strong').should('have.text', '16 m');
    cy.contains('.material-card', material.name).contains('button', 'Recepción').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('[name="quantity"]').type('2.5');
      cy.get('[name="reason"]').type('Recepción QA del proveedor');
      cy.contains('button', 'Confirmar recepción').click();
    });
    cy.wait('@receiveMaterial').its('request.body').should('deep.include', {
      p_material_id: material.id, p_quantity: 2.5, p_reason: 'Recepción QA del proveedor',
    });
    cy.contains('Recepción registrada para Tela de algodón.').should('be.visible');
    cy.contains('.material-card', material.name).find('.material-balance strong').should('contain.text', '18,5');
  });

  it('CP-015 publica una receta con consumo y merma válidos', () => {
    mockAdmin();
    mockMaterials();
    api('GET', 'product_recipes', []);
    api('POST', 'rpc/admin_save_recipe', req => req.reply({ statusCode: 204 })).as('saveRecipe');
    visitAdmin();
    navigate('Materiales y producción');
    cy.contains('.variant-recipe-row', variant.sku).contains('button', 'Añadir o editar receta').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('select').select(material.id);
      cy.contains('label', 'Consumo por prenda').find('input').type('1.5');
      cy.contains('label', 'Merma (%)').find('input').clear().type('10');
      cy.contains('button', 'Guardar receta').click();
    });
    cy.wait('@saveRecipe').its('request.body').should('deep.include', {
      p_variant_id: variant.id, p_lines: [{ material_id: material.id, quantity_per_unit: 1.5, waste_percent: 10 }],
    });
    cy.contains('Nueva versión de receta publicada.').should('be.visible');
  });

  it('CP-016 lista usuarios y limita los roles asignables por un administrador regular', () => {
    mockAdmin();
    cy.intercept({ method: 'POST', pathname: '/functions/v1/admin-users' }, {
      body: { users: [{ ...account, role: 'admin', is_active: true, full_name: 'Administrador Cypress' }] },
    }).as('listUsers');
    visitAdmin();
    navigate('Usuarios');
    cy.wait('@listUsers').its('request.body.action').should('eq', 'list');
    cy.contains('tr', 'Administrador Cypress').should('be.visible');
    cy.contains('button', 'Nuevo usuario').click();
    cy.get('form[aria-label="Crear usuario"]').within(() => {
      cy.contains('label', 'Rol').find('select').should('have.value', 'operator');
      cy.get('option[value="customer"]').should('exist');
      cy.get('option[value="admin"]').should('not.exist');
    });
  });

  it('CP-029 muestra un rechazo de alta y conserva el formulario para corregirlo', () => {
    mockAdmin();
    const name = 'Operador de prueba';
    const email = 'operador-cypress@example.test';
    cy.intercept({ method: 'POST', pathname: '/functions/v1/admin-users' }, req => {
      if (req.body.action === 'list') {
        req.reply({ body: { users: [{ ...account, role: 'admin', is_active: true, full_name: 'Administrador Cypress' }] } });
      } else if (req.body.action === 'create') {
        req.alias = 'createUserRejected';
        req.reply({ statusCode: 403, body: { error: 'Tu cuenta no puede crear este usuario.' } });
      } else {
        req.reply({ statusCode: 400, body: { error: 'Operación inesperada en la prueba.' } });
      }
    });
    visitAdmin();
    navigate('Usuarios');
    cy.contains('tr', 'Administrador Cypress').should('be.visible');
    cy.contains('button', 'Nuevo usuario').click();
    cy.get('form[aria-label="Crear usuario"]').within(() => {
      cy.contains('label', 'Nombre completo').find('input').type(name);
      cy.get('input[type="email"]').type(email);
      cy.get('input[type="password"]').type('Cypress-fixture-2026', { log: false });
      cy.contains('button', 'Guardar cambios').click();
    });
    cy.wait('@createUserRejected').should(({ request, response }) => {
      expect(request.body).to.include({ action: 'create', full_name: name, email, role: 'operator' });
      expect(response.statusCode).to.equal(403);
    });
    cy.get('[role="alert"]').should('contain.text', 'Tu cuenta no puede crear este usuario.');
    cy.get('form[aria-label="Crear usuario"]').within(() => {
      cy.get('input[type="email"]').should('have.value', email);
      cy.contains('button', 'Guardar cambios').should('be.enabled');
    });
    cy.contains('tr', email).should('not.exist');
    cy.contains('Usuario creado correctamente.').should('not.exist');
  });
});
