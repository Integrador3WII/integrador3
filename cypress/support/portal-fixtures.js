export const product = {
  product_id: '11111111-1111-4111-8111-111111111111',
  product_name: 'Polera de algodón',
  category: 'Básicos',
  description: 'Algodón de prueba',
  base_price: 45,
  min_quantity: 1,
  max_quantity: 50,
  allows_customization: true,
  variants: [{
    variant_id: '22222222-2222-4222-8222-222222222222',
    color: 'Azul', size: 'M', base_price: 45, min_quantity: 1, max_quantity: 50,
  }],
};

export const jacket = {
  ...product,
  product_id: '33333333-3333-4333-8333-333333333333',
  product_name: 'Chaqueta Oliva',
  category: 'Chaquetas',
  description: 'Prenda de abrigo',
  base_price: 200,
  variants: [{
    ...product.variants[0],
    variant_id: '44444444-4444-4444-8444-444444444444',
    size: 'L', base_price: 200,
  }],
};

export const profile = { full_name: 'Ana Cliente', phone: null, address: null };
export const email = 'cliente@example.test';
export const staffEmail = 'taller@example.test';
export const password = 'fixture-password';

function session(address) {
  const user = {
    id: address === staffEmail ? 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' : 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: address, role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {},
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const encode = value => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return {
    user,
    access_token: `${encode({ alg: 'HS256' })}.${encode({ sub: user.id, exp: expiresAt })}.fixture`,
    refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: expiresAt,
  };
}

export function stubLogin(address = email) {
  cy.intercept({ method: 'POST', pathname: '/auth/v1/token', query: { grant_type: 'password' } }, request => {
    expect(request.body).to.include({ email: address, password });
    request.reply({ statusCode: 200, body: session(address) });
  }).as('login');
  cy.intercept({ method: 'POST', pathname: '/auth/v1/logout' }, { statusCode: 204 }).as('logout');
}

export function stubRegistration() {
  cy.intercept({ method: 'POST', pathname: '/auth/v1/signup' }, request => {
    expect(request.body).to.deep.include({ email, password, data: { full_name: profile.full_name } });
    request.reply({ statusCode: 200, body: session(email) });
  }).as('registration');
}

export function logIn(address = email) {
  cy.get('input[type=email]').type(address);
  cy.get('input[type=password]').type(password, { log: false });
  button(/^Entrar$/).click();
  cy.wait('@login');
}

export function rpc(name, response) {
  return cy.intercept({ method: 'POST', pathname: `/rest/v1/rpc/${name}` }, typeof response === 'function'
    ? response
    : { statusCode: 200, body: response }).as(name);
}

export function button(text) {
  return cy.contains('button', text);
}

export function field(name) {
  return cy.contains('label', name).find('input, select, textarea');
}

export function fitsViewport() {
  cy.document().should(doc => {
    expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth + 1);
  });
}

// These steps appear in Cypress's command log beside the actions and assertions.
export const given = description => cy.log(`Dado ${description}`);
export const when = description => cy.log(`Cuando ${description}`);
export const then = description => cy.log(`Entonces ${description}`);
