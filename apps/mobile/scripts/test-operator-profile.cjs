const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email = 'opmoviltextilflow@example.com';
const password = process.env.TF_TEST_PASSWORD;

const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

async function main() {
  if (!url || !key || !password) {
    throw new Error('Configuracion incompleta.');
  }

  assert.equal(
    new URL(url).origin,
    'https://vqrzvtxvssvajafgoboc.supabase.co'
  );

  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  let authenticated = false;

  try {
    console.log('===== PRUEBA REAL OPERATOR-PROFILE =====');

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error || !data.session || !data.user) {
      throw new Error('No se pudo autenticar al operador.');
    }

    authenticated = true;

    assert.equal(data.user.id, expectedId);

    console.log('Autenticacion: CORRECTA');

    const response = await fetch(
      'http://127.0.0.1:8000/',
      {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: {
          Accept: 'application/json',
          Authorization:
            `Bearer ${data.session.access_token}`,
        },
      }
    );

    console.log('HTTP Status:', response.status);

    assert.equal(response.status, 200);

    const profile = await response.json();

    assert.equal(profile.id, expectedId);
    assert.equal(profile.role, 'operator');
    assert.equal(profile.is_active, true);
    assert.equal(profile.is_superadmin, false);

    console.log('ID verificado: CORRECTO');
    console.log('Nombre:', profile.full_name);
    console.log('Rol:', profile.role);
    console.log('Activo:', profile.is_active);
    console.log('Superadmin:', profile.is_superadmin);

    console.log('RESULTADO: OPERADOR AUTORIZADO');

  } finally {
    if (authenticated) {
      const { error } =
        await supabase.auth.signOut({
          scope: 'local',
        });

      if (error) {
        throw new Error('No se pudo cerrar la sesion.');
      }

      console.log('Cierre de sesion: CORRECTO');
    }
  }
}

main().catch((error) => {
  console.error('PRUEBA FALLIDA:', error.message);
  process.exitCode = 1;
});
