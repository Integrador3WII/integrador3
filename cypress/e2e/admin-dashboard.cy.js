describe('TextilFlow - Panel administrativo', () => {
  const viewports = [
    { name: 'escritorio', width: 1366, height: 768 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'movil', width: 390, height: 844 },
  ];

  beforeEach(() => {
    cy.visit('/');
  });

  it('muestra el resumen del panel administrativo', () => {
    cy.get('#dashboard-title').should('be.visible');
    cy.contains('TextilFlow 2.0').should('be.visible');
  });

  it('permite navegar por las siete secciones administrativas', () => {
    const sections = [
      'Resumen',
      'Usuarios',
      'Catálogo',
      'Prendas terminadas',
      'Materiales y producción',
      'Pedidos',
      'Cotizaciones',
    ];

    sections.forEach((section) => {
      cy.get('aside[aria-label="Navegación administrativa"]')
        .find(`button[aria-label="${section}"]`)
        .click()
        .should('have.attr', 'aria-current', 'page');
    });
  });

  it('permite activar y desactivar el modo oscuro', () => {
    cy.get('button[aria-label="Modo oscuro"]').click();
    cy.get('.admin-shell').should('have.class', 'dark-mode');

    cy.get('button[aria-label="Modo claro"]').click();
    cy.get('.admin-shell').should('not.have.class', 'dark-mode');
  });

  it('permite regresar al resumen desde otra sección', () => {
    cy.get('button[aria-label="Pedidos"]').click();
    cy.get('button[aria-label="TextilFlow, inicio"]').click();

    cy.get('button[aria-label="Resumen"]')
      .should('have.attr', 'aria-current', 'page');

    cy.get('#dashboard-title').should('be.visible');
  });

  viewports.forEach(({ name, width, height }) => {
    it(`mantiene el panel utilizable en ${name} (${width}x${height})`, () => {
      cy.viewport(width, height);

      cy.get('.admin-shell').should('be.visible');
      cy.get('#dashboard-title').should('be.visible');

      cy.get('aside[aria-label="Navegación administrativa"]')
        .should('be.visible');

      cy.get('button[aria-label="Resumen"]')
        .should('be.visible')
        .and('not.be.disabled');

      cy.get('button[aria-label="Materiales y producción"]')
        .should('be.visible')
        .and('not.be.disabled');

      cy.get('button[aria-label="Pedidos"]')
        .should('be.visible')
        .and('not.be.disabled');
    });
  });

  it('no genera desbordamiento horizontal en el resumen móvil', () => {
    cy.viewport(390, 844);

    cy.get('body').then(($body) => {
      const body = $body[0];

      expect(body.scrollWidth).to.be.at.most(
        body.clientWidth + 1
      );
    });
  });

  it('no genera errores JavaScript al abrir el panel', () => {
    const errors = [];

    cy.on('window:before:load', (win) => {
      win.addEventListener('error', (event) => {
        errors.push(event.message);
      });
    });

    cy.visit('/');
    cy.get('#dashboard-title').should('be.visible');

    cy.then(() => {
      expect(errors, 'errores JavaScript').to.have.length(0);
    });
  });
});
