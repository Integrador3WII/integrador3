export const account = {
  id: '10000000-0000-4000-8000-000000000100',
  email: 'admin@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};

export const timestamp = '2026-11-01T15:00:00Z';
export const metrics = {
  orders_today: 12,
  in_production: 4,
  delivered_today: 3,
  delivered_amount_today: 520,
  as_of: timestamp,
  timezone: 'America/La_Paz',
};

export function api(method, resource, reply) {
  return cy.intercept({ method, pathname: `/rest/v1/${resource}` },
    typeof reply === 'function' ? reply : { body: reply });
}

export function mockAdmin({ superadmin = false } = {}) {
  api('GET', 'profiles', [{ role: 'admin', is_active: true, is_superadmin: superadmin }]);
  api('POST', 'rpc/admin_catalog_access', true);
  api('POST', 'rpc/admin_order_metrics', metrics).as('metrics');
}

export function mockLogin() {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const jwtHeader = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const jwtBody = btoa(JSON.stringify({ sub: account.id, exp: expiresAt, role: 'authenticated' }));
  cy.intercept({ method: 'POST', pathname: '/auth/v1/token', query: { grant_type: 'password' } }, {
    body: {
      access_token: `${jwtHeader}.${jwtBody}.cypress-fixture`,
      refresh_token: 'local-fixture',
      expires_in: 3600,
      expires_at: expiresAt,
      token_type: 'bearer',
      user: account,
    },
  }).as('login');
}

export function submitLogin(password = 'Cypress-fixture-2026') {
  cy.get('#email').type(account.email);
  cy.get('#password').type(password, { log: false });
  cy.contains('button', 'Ingresar al panel').click();
}

export function visitAdmin() {
  mockLogin();
  cy.visit('/');
  submitLogin();
  cy.wait('@login').its('response.statusCode').should('eq', 200);
  cy.get('nav [aria-label="Resumen"]').should('have.attr', 'aria-current', 'page');
}

export function navigate(label) {
  cy.get(`nav button[aria-label="${label}"]`).click()
    .should('have.attr', 'aria-current', 'page');
}
