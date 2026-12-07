import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { startLocalApi, validResponse } from './local-api.mjs';

const { values } = parseArgs({
  options: {
    profile: { type: 'string', default: 'smoke' },
    transport: { type: 'string', default: 'http' },
    output: { type: 'string', default: 'cypress/results/performance/report.json' },
  },
});
if (!['smoke', 'local'].includes(values.profile)) throw new Error('Usa --profile smoke o --profile local.');
if (!['http', 'direct'].includes(values.transport)) throw new Error('Usa --transport http o --transport direct.');

const smoke = values.profile === 'smoke';
const mix = ['/catalogo', '/catalogo', '/catalogo', '/actividad', '/actividad', '/taller'];
const thresholds = { nominalMs: 3000, nominalError: 0.01, peakMs: 5000, peakError: 0.03 };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const seconds = (smokeValue, localValue) => 1000 * (smoke ? smokeValue : localValue);
const environments = new Map();

function summarize(samples, elapsedMs) {
  const times = samples.map(sample => sample.ms).sort((a, b) => a - b);
  return {
    requests: samples.length,
    throughput: Math.round(samples.length / elapsedMs * 100000) / 100,
    p95Ms: times.length ? times[Math.ceil(times.length * 0.95) - 1] : null,
    errorRate: times.length ? samples.filter(sample => !sample.ok).length / times.length : 1,
    failures: Object.fromEntries([...new Set(samples.filter(s => !s.ok).map(s => s.outcome))]
      .map(outcome => [outcome, samples.filter(s => !s.ok && s.outcome === outcome).length])),
  };
}

async function stage(name, target, users, runtime, fault) {
  const begin = performance.now();
  const samples = [];
  const rssBefore = process.memoryUsage().rss;
  const cpuBefore = process.cpuUsage();
  let index = 0;

  async function user() {
    while (performance.now() - begin < runtime) {
      const path = mix[index++ % mix.length];
      const expectedStatus = path === '/actividad' && fault === 'unavailable' ? 503 : 200;
      const started = performance.now();
      let outcome;
      try {
        const { status, body } = await target.request(path, fault);
        if (status === expectedStatus) {
          outcome = expectedStatus === 503 && body.error === 'Fallo simulado' ? 'expected-503'
            : status === 200 && validResponse(path, body) ? 'ok' : 'invalid-body';
        } else {
          outcome = `status-${status}-${body.error ?? 'unexpected'}`;
        }
      } catch (error) {
        outcome = error.name === 'TimeoutError' ? 'timeout' : 'request-failed';
      }
      samples.push({ path, ms: Math.round(performance.now() - started), ok: ['ok', 'expected-503'].includes(outcome), outcome });
      await sleep(30);
    }
  }

  await Promise.all(Array.from({ length: users }, user));
  const elapsedMs = performance.now() - begin;
  const cpu = process.cpuUsage(cpuBefore);
  return {
    name, users, durationMs: Math.round(elapsedMs),
    ...summarize(samples, elapsedMs),
    expected503: samples.filter(sample => sample.outcome === 'expected-503').length,
    byTransaction: Object.fromEntries([...new Set(mix)].map(path =>
      [path, summarize(samples.filter(sample => sample.path === path), elapsedMs)])),
    processRssBeforeMiB: Math.round(rssBefore / 1048576),
    processRssAfterMiB: Math.round(process.memoryUsage().rss / 1048576),
    processCpuPercentOfOneCore: Math.round((cpu.user + cpu.system) / elapsedMs / 10),
  };
}

const within = (measurement, latency = thresholds.nominalMs, errors = thresholds.nominalError) =>
  measurement.requests > 0 && measurement.p95Ms <= latency && measurement.errorRate < errors;
const meetsNominal = measurement => within(measurement) && Object.values(measurement.byTransaction).every(result => within(result));

async function getTarget(size) {
  if (!environments.has(size)) environments.set(size, await startLocalApi(size, values.transport));
  return environments.get(size);
}

const scenarios = [];
function record(id, stages, pass, observations = {}) {
  scenarios.push({ id, status: pass ? 'passed' : 'failed', stages, ...observations });
  console.log(`${id} ${pass ? 'PASS' : 'FAIL'}: ${stages.map(s => `${s.name} p95=${s.p95Ms}ms, ${s.throughput} req/s`).join(' | ')}`);
}

try {
  const target = await getTarget(100);
  const nominalUsers = smoke ? 2 : 8;
  const base = await stage('base', target, 1, seconds(1, 60));
  record('PERF-01', [base], meetsNominal(base) && base.errorRate === 0);

  const nominal = await stage('nominal', target, nominalUsers, seconds(1.5, 300));
  record('PERF-02', [nominal], meetsNominal(nominal));

  const peak = await stage('pico', target, Math.ceil(nominalUsers * 2.5), seconds(1, 60));
  const recovery = await stage('recuperación', target, nominalUsers, seconds(1, 15));
  record('PERF-03', [nominal, peak, recovery],
    within(peak, thresholds.peakMs, thresholds.peakError) && meetsNominal(recovery) && recovery.durationMs <= 300000);

  const stress = [];
  let firstFailure = null;
  for (const users of (smoke ? [4, 8, 16] : [16, 32, 64])) {
    const ramp = await stage(`escalón ${users}`, target, users, seconds(1, 45));
    stress.push(ramp);
    if (!within(ramp, thresholds.peakMs, 0.05)) {
      firstFailure = users;
      break;
    }
  }
  const afterStress = await stage('recuperación', target, nominalUsers, seconds(1, 15));
  record('PERF-04', [...stress, afterStress], meetsNominal(afterStress), {
    firstFailureUsers: firstFailure, highestUsersTested: stress.at(-1).users,
  });

  const soak = [];
  for (let window = 1; window <= 4; window += 1) {
    soak.push(await stage(`ventana ${window}`, target, nominalUsers, seconds(1, 3600)));
  }
  const first = soak[0];
  const last = soak.at(-1);
  const p95Change = (last.p95Ms - first.p95Ms) / Math.max(1, first.p95Ms);
  const rssChange = last.processRssAfterMiB - soak[1].processRssAfterMiB;
  const limitedDrift = p95Change <= 0.10 && rssChange <= 32;
  record('PERF-05', soak, soak.every(meetsNominal) && (smoke || limitedDrift), {
    p95Change, rssChangeMiB: rssChange, stabilityGateEvaluated: !smoke,
  });

  const volumeRowsPerTable = smoke ? 500 : 10000;
  const volume = await stage('volumen', await getTarget(volumeRowsPerTable), nominalUsers, seconds(1, 120));
  record('PERF-06', [volume], meetsNominal(volume), { volumeRowsPerTable });

  const failure = await stage('actividad indisponible', target, nominalUsers, seconds(1, 30), 'unavailable');
  const slow = await stage('actividad lenta', target, nominalUsers, seconds(1, 30), 'slow');
  const restored = await stage('actividad restablecida', target, nominalUsers, seconds(1, 30));
  record('PERF-07', [failure, slow, restored],
    failure.expected503 > 0 && meetsNominal(failure) && meetsNominal(slow) && meetsNominal(restored));

  const output = resolve(values.output);
  await mkdir(resolve(output, '..'), { recursive: true });
  await writeFile(output, JSON.stringify({
    profile: values.profile, transport: values.transport, backend: 'PGlite con migraciones de TextilFlow',
    executedAt: new Date().toISOString(), thresholds, scenarios,
  }, null, 2) + '\n', 'utf8');
  console.log(output);
  if (scenarios.some(scenario => scenario.status === 'failed')) process.exitCode = 1;
} finally {
  await Promise.all([...environments.values()].map(environment => environment.close()));
}
