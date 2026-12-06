const { spawnSync } = require('node:child_process');
const [mode, ...options] = process.argv.slice(2);
if (mode !== 'api') throw new Error('La aplicación utiliza las cuentas y pedidos de Supabase.');

const result = spawnSync(process.execPath, [
  require.resolve('expo/bin/cli'), 'start', '--go', '--offline', ...options,
], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_APP_MODE: mode },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
