import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const directory = await mkdtemp(join(tmpdir(), 'textilflow-browser-'));
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  process.env.VITE_SUPABASE_URL = 'https://textilflow-fixture.supabase.co';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'fixture';
  for (const portal of ['client-web', 'mobile']) {
    await build({
      root: join(root, 'apps', portal),
      build: { outDir: join(directory, portal), emptyOutDir: false },
    });
  }

  const env = { ...process.env, QA_BROWSER: process.env.QA_BROWSER || 'chrome', QA_PORTALS_STATIC: directory };
  for (const spec of ['e2e/portals.cjs', 'e2e/customer-personalization.cjs']) {
    const result = spawnSync(process.execPath, [spec], { cwd: root, env, stdio: 'inherit' });
    if (result.status !== 0) {
      console.error(`${env.QA_BROWSER}: falló ${spec}`, result.error ?? '');
      process.exitCode = 1;
    }
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
