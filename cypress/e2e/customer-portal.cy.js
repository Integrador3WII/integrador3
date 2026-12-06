describe('TextilFlow - Portal del cliente', () => {
  const viewports = [
    { name: 'escritorio', width: 1366, height: 768 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'movil', width: 390, height: 844 },
  ];

  beforeEach(() => {
    cy.visit(`${Cypress.expose('clientBaseUrl')}/`);
  });

  it('muestra correctamente el encabezado del portal', () => {
    cy.contains('TextilFlow · Colección personalizable').should('be.visible');
    cy.get('h1').should('contain.text', 'Tu estilo.');
  });

  it('informa que Supabase necesita configuración', () => {
    cy.contains(
      'El catálogo está temporalmente fuera de servicio. Intenta nuevamente más tarde.'
    ).should('be.visible');
  });

  it('mantiene visible el portal después de recargar la página', () => {
    cy.reload();

    cy.get('h1')
      .should('be.visible')
      .and('contain.text', 'Tu estilo.');

    cy.contains(
      'El catálogo está temporalmente fuera de servicio. Intenta nuevamente más tarde.'
    ).should('be.visible');
  });

  viewports.forEach(({ name, width, height }) => {
    it(`muestra correctamente el portal en ${name} (${width}x${height})`, () => {
      cy.viewport(width, height);

      cy.get('.portal-shell').should('be.visible');
      cy.get('.client-header').should('be.visible');
      cy.get('h1')
        .should('be.visible')
        .and('contain.text', 'Tu estilo.');

      cy.get('[role="alert"]').should('be.visible');
    });
  });

  it('no genera desbordamiento horizontal en móvil', () => {
    cy.viewport(390, 844);

    cy.get('body').then(($body) => {
      const body = $body[0];

      expect(body.scrollWidth).to.be.at.most(
        body.clientWidth + 1
      );
    });
  });

  it('no genera errores JavaScript al cargar el portal', () => {
    const errors = [];

    cy.on('window:before:load', (win) => {
      win.addEventListener('error', (event) => {
        errors.push(event.message);
      });
    });

    cy.visit(`${Cypress.expose('clientBaseUrl')}/`);
    cy.get('h1').should('be.visible');

    cy.then(() => {
      expect(errors, 'errores JavaScript').to.have.length(0);
    });
  });
});
