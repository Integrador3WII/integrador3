describe('TextilFlow - Materiales y producción', () => {
  beforeEach(() => {
    cy.visit('/');
    cy.get('button[aria-label="Materiales y producción"]').click();
    cy.get('#materials-title').should('be.visible');
  });

  it('muestra el módulo y comunica que falta configurar Supabase', () => {
    cy.get('[role="alert"]')
      .should('be.visible')
      .and('contain.text', 'Supabase');

    cy.contains('Materiales disponibles').should('be.visible');
    cy.contains('Recetas por variante').should('be.visible');
  });

  it('permite abrir el formulario de nuevo material', () => {
    cy.contains('button', 'Nuevo material').click();

    cy.get('[role="dialog"]')
      .should('be.visible')
      .and('contain.text', 'Nuevo material');

    cy.get('input[placeholder="TEL-ALG-01"]')
      .should('be.visible')
      .and('have.attr', 'required');

    cy.contains('button', 'Crear material').should('be.visible');
  });

  it('impide enviar el formulario con campos obligatorios vacíos', () => {
    cy.contains('button', 'Nuevo material').click();

    cy.get('[role="dialog"]').within(() => {
      cy.contains('button', 'Crear material').click();
      cy.get('input[placeholder="TEL-ALG-01"]')
        .invoke('prop', 'validity').its('valid').should('equal', false);
    });
  });

  it('informa que Supabase es necesario para crear materiales', () => {
    cy.contains('button', 'Nuevo material').click();

    cy.get('[role="dialog"]').within(() => {
      cy.get('input[placeholder="TEL-ALG-01"]').type('TEL-ALG-01');
      cy.get('input[placeholder="Tela de algodón"]').type('Tela de algodón');
      cy.get('input[type="number"]').clear().type('10');
      cy.get('textarea').type('Material para pruebas de Cypress');
      cy.contains('button', 'Crear material').click();
    });

    cy.get('[role="alert"]')
      .should('be.visible')
      .and('contain.text', 'Supabase');
  });
});




