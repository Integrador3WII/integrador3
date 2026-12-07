import { apiScenarios, fixtureTokens } from '../../../qa/api/scenarios.mjs';
import { given, then, when } from '../../support/portal-fixtures.js';

describe('Contratos RPC HTTP de TextilFlow', () => {
  beforeEach(() => cy.task('resetApiFixture'));

  for (const scenario of apiScenarios) {
    it(`${scenario.id} ${scenario.name}`, () => {
      given(scenario.given);
      when(scenario.when);
      for (const call of scenario.calls) {
        const token = fixtureTokens[call.as];
        cy.request({
          method: 'POST',
          url: `${Cypress.expose('contractOrigin')}/rest/v1/rpc/${call.rpc}`,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: call.body ?? {},
          failOnStatusCode: false,
        }).then(response => {
          expect(response.status, JSON.stringify(response.body)).to.equal(call.expected.status);
          const result = { status: response.status, body: response.body };
          expect(call.select ? call.select(result) : result, scenario.then).to.deep.equal(call.expected);
        });
      }
      then(scenario.then);
    });
  }
});
