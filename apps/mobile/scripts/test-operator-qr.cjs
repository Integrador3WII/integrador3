const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const email = 'opmoviltextilflow@example.com';
const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

const endpoint = 'http://127.0.0.1:8002/';

async function check(name, code, status, token, method = 'GET') {
  const target = new URL(endpoint);
  target.searchParams.set('code', code);

  const headers = {
    Accept: 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(target, {
    method,
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });

  assert.equal(response.status, status, name);

  const body = await response.json();

  if (status === 404) {
    assert.equal(body.error, 'Pedido no disponible.');
  }

  console.log(`${name}: PASS (${status})`);
}

async function main() {
  if (!url || !key || !password) {
    throw new Error('Configuracion incompleta.');
  }

  assert.equal(
    new URL(url).origin,
    'https://vqrzvtxvssvajafgoboc.supabase.co'
  );

  console.log('===== PRUEBAS OPERATOR-QR =====');

  await check(
    'QR-01 Sin autenticacion',
    'ORD-005005',
    401
  );

  await check(
    'QR-02 Token invalido',
    'ORD-005005',
    401,
    'token-invalido'
  );

  await check(
    'QR-03 Metodo no permitido',
    'ORD-005005',
    405,
    undefined,
    'POST'
  );

  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (error || !data.session || !data.user) {
    throw new Error('Autenticacion fallida.');
  }

  try {
    assert.equal(data.user.id, expectedId);

    const token = data.session.access_token;

    await check(
      'QR-04 Codigo vacio',
      '',
      400,
      token
    );

    await check(
      'QR-05 Codigo malformado',
      'CODIGO-INVALIDO',
      400,
      token
    );

    await check(
      'QR-06 Pedido de otro operador',
      'ORD-005005',
      404,
      token
    );

    await check(
      'QR-07 Segundo pedido ajeno',
      'ORD-005006',
      404,
      token
    );

    await check(
      'QR-08 Pedido finalizado ajeno',
      'ORD-005003',
      404,
      token
    );

    await check(
      'QR-09 Codigo de prueba sin asignacion',
      'ORD-999999',
      404,
      token
    );

    await check(
      'QR-10 Escaneo repetido',
      'ORD-005005',
      404,
      token
    );

    console.log('RESULTADO: 10/10 PRUEBAS SUPERADAS');

  } finally {
    const { error } = await supabase.auth.signOut({
      scope: 'local',
    });

    if (error) {
      throw new Error('Error al cerrar la sesion.');
    }

    console.log('Cierre de sesion: CORRECTO');
  }
}

main().catch((error) => {
  console.error('PRUEBA FALLIDA:', error.message);
  process.exitCode = 1;
});
