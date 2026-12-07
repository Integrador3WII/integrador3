import { account, api, metrics, mockAdmin, navigate, submitLogin, visitAdmin } from '../../support/admin';

describe('Admin Web · Acceso y resumen', () => {
  it('CP-001 abre el formulario de acceso sin sesión', () => {
    cy.visit('/');
    cy.contains('h1', 'Iniciar sesión').should('be.visible');
    cy.get('nav[aria-label="Navegación administrativa"], nav [aria-label="Resumen"]').should('not.exist');
  });

  it('CP-002 muestra un error con credenciales rechazadas', () => {
    cy.intercept({ method: 'POST', pathname: '/auth/v1/token' }, {
      statusCode: 400,
      body: { code: 'invalid_credentials', msg: 'Invalid login credentials' },
    }).as('rejectedLogin');
    cy.visit('/');
    submitLogin('credencial-invalida');
    cy.wait('@rejectedLogin').its('response.statusCode').should('eq', 400);
    cy.get('[role="alert"]').should('contain.text', 'No se pudo iniciar sesión');
    cy.contains('button', 'Ingresar al panel').should('be.enabled');
    cy.get('nav [aria-label="Resumen"]').should('not.exist');
  });

  it('CP-003 entra con una cuenta administrativa y cierra la sesión', () => {
    mockAdmin({ superadmin: true });
    cy.intercept('POST', '**/auth/v1/logout*', { statusCode: 204 }).as('logout');
    visitAdmin();
    cy.contains('strong', account.email).should('be.visible');
    cy.contains('span', 'Superadministrador').should('be.visible');
    cy.contains('button', /^Salir$/).click();
    cy.wait('@logout').its('response.statusCode').should('eq', 204);
    cy.contains('h1', 'Iniciar sesión').should('be.visible');
    cy.reload();
    cy.contains('h1', 'Iniciar sesión').should('be.visible');
  });

  it('CP-004 presenta los indicadores y recupera el resumen tras un error', () => {
    mockAdmin();
    cy.intercept({ method: 'POST', pathname: '/rest/v1/rpc/admin_order_metrics' }, {
      statusCode: 500, body: { message: 'Indicadores temporalmente no disponibles' },
    }).as('metricsError');
    visitAdmin();
    cy.wait('@metricsError');
    cy.get('[role="alert"]').should('contain.text', 'No se pudieron consultar los indicadores');
    api('POST', 'rpc/admin_order_metrics', { ...metrics, orders_today: 15 }).as('resumedMetrics');
    cy.contains('button', 'Actualizar resumen').click();
    cy.wait('@resumedMetrics');
    cy.get('[role="alert"]').should('not.exist');
    for (const [label, value] of [['Pedidos hoy', 15], ['En producción', 4], ['Entregados hoy', 3], ['Importe entregado hoy', 520]]) {
      cy.contains('.metric-card', label).find('strong').should('contain.text', String(value));
    }
  });

  it('CP-005 conserva acceso a navegación y tema en tamaño móvil', () => {
    mockAdmin();
    api('GET', 'orders', []).as('orders');
    cy.viewport(390, 844);
    visitAdmin();
    navigate('Pedidos');
    cy.wait('@orders');
    cy.get('button[aria-label="Modo oscuro"]').click();
    cy.get('button[aria-label="Modo claro"]').should('have.attr', 'aria-pressed', 'true');
    cy.document().then(doc => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
    navigate('Resumen');
    cy.get('section[aria-label="Métricas principales"]').should('be.visible');
  });
});
