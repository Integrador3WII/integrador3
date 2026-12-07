import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createContractFixture, startContractServer } from './fixture.mjs';
import { apiScenarios, fixtureTokens } from './scenarios.mjs';

let fixture;
let request;
before(async () => {
  if (process.env.QA_API_TRANSPORT === 'http') {
    fixture = await startContractServer();
    request = async ({ rpc, token, body = {} }) => {
      const response = await fetch(`${fixture.origin}/rest/v1/rpc/${rpc}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
  } else {
    fixture = await createContractFixture();
    request = fixture.request;
  }
});
after(() => fixture?.close());
beforeEach(() => fixture.reset());

for (const scenario of apiScenarios) {
  test(`${scenario.id} ${scenario.name}`, async () => {
    for (const call of scenario.calls) {
      const result = await request({ rpc: call.rpc, token: fixtureTokens[call.as], body: call.body });
      assert.equal(result.status, call.expected.status, JSON.stringify(result.body));
      assert.deepEqual(call.select ? call.select(result) : result, call.expected);
    }
  });
}
