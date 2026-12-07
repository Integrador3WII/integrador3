import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { apiScenarios } from './api/scenarios.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const integrated = JSON.parse(await read('docs/qa/textilflow/casos.json'));
const admin = JSON.parse(await read('docs/qa/admin-web/casos.json'));
const equivalences = JSON.parse(await read('docs/qa/textilflow/Equivalencias_Wasiy_TextilFlow.json'));

test('traceability links every test case and user story', async () => {
  const requirements = new Set([...integrated.requirements, ...admin.requirements].map(([id]) => id));
  const cases = [...integrated.cases, ...admin.cases];
  assert.equal(new Set(cases.map(([id]) => id)).size, cases.length, 'Unique case IDs');
  for (const [id, requirement] of cases) assert.ok(requirements.has(requirement), `${id} → ${requirement}`);
  for (const requirement of requirements) {
    assert.ok(cases.some(([, story]) => story === requirement), `Missing case for ${requirement}`);
  }
  for (const [id, , , type, , , , source] of integrated.cases) {
    if (type === 'Manual QA') {
      assert.equal(source, '', id);
      continue;
    }
    const implementation = await read(source);
    if (['Cypress', 'Cypress API', 'Vitest', 'Node/Supabase QA'].includes(type) || id.startsWith('PERF-')) {
      assert.ok(implementation.includes(id), `Missing identifier in ${source}: ${id}`);
    }
  }
});

test('Cypress API scenarios have documented IDs and complete BDD steps', () => {
  const documented = integrated.cases.filter(([, , , type]) => type === 'Cypress API').map(([id]) => id);
  assert.deepEqual(apiScenarios.map(scenario => scenario.id).sort(), documented.sort());
  for (const { id, given, when, then, calls } of apiScenarios) {
    assert.ok(given && when && then && calls.length, `Incomplete scenario: ${id}`);
  }
});

test('admin and portal Cypress specs are accounted for in the case registers', async () => {
  const sources = ['cypress/e2e/admin/', 'cypress/e2e/portals/'];
  const expected = [
    ...integrated.cases.filter(([, , , type]) => type === 'Cypress').map(([id]) => id),
    ...admin.cases.filter(([, , , , , , spec]) => !/^manual/i.test(spec)).map(([id]) => id),
  ].sort();
  const observed = [];
  for (const dir of sources) {
    for (const name of await readdir(new URL(dir, root))) {
      if (!name.endsWith('.cy.js')) continue;
      const contents = await read(dir + name);
      observed.push(...new Set(contents.match(/\b(?:TF-)?CP-\d{3}\b/g) ?? []));
    }
  }
  assert.deepEqual(observed.sort(), expected);
});

test('all 57 requirements from the reference have a traceable adaptation or explicit gap', () => {
  const known = new Set([...integrated.cases, ...admin.cases].map(([id]) => id));
  assert.deepEqual(equivalences.map(([id]) => id),
    Array.from({ length: 57 }, (_, index) => `REQ-${String(index + 1).padStart(3, '0')}`));
  for (const [id, module, adaptation, evidence, status] of equivalences) {
    assert.ok(module && adaptation && status, id);
    if (status === 'Sin equivalencia implementada') {
      assert.equal(evidence, '', id);
      continue;
    }
    assert.ok(evidence, id);
    for (const caseId of evidence.split(', ')) assert.ok(known.has(caseId), `${id}: ${caseId}`);
  }
});
