const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const email = 'opmoviltextilflow@example.com';
const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

const endpoint = 'http://127.0.0.1:8004/';

const foreignTask =
  '1ea7a957-67bd-4fa5-abff-6f3a8b22874c';

const nonexistentTask =
  '00000000-0000-4000-8000-000000000000';

async function check(
  name,
  expectedStatus,
  body,
  token,
  method = 'POST'
) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: method === 'GET'
      ? undefined
      : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });

  assert.equal(
    response.status,
    expectedStatus,
    name
  );

  const result = await response.json();

  if (expectedStatus === 404) {
    assert.equal(
      result.error,
      'Tarea no disponible.'
    );
  }

  console.log(`${name}: PASS (${expectedStatus})`);
}

async function main() {
  if (!url || !key || !password) {
    throw new Error('Configuracion incompleta.');
  }

  assert.equal(
    new URL(url).origin,
    'https://vqrzvtxvssvajafgoboc.supabase.co'
  );

  console.log('===== PRUEBAS OPERATOR-QUALITY =====');

  const validBody = {
    taskId: foreignTask,
    result: 'pending',
    observation: 'Inspeccion de prueba',
  };

  await check(
    'API-QUALITY-01 Sin autenticacion',
    401,
    validBody
  );

  await check(
    'API-QUALITY-02 Token invalido',
    401,
    validBody,
    'token-invalido'
  );

  await check(
    'API-QUALITY-03 Metodo no permitido',
    405,
    undefined,
    undefined,
    'GET'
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
      'API-QUALITY-04 Solicitud vacia',
      400,
      {},
      token
    );

    await check(
      'API-QUALITY-05 ID invalido',
      400,
      {
        ...validBody,
        taskId: 'invalid',
      },
      token
    );

    await check(
      'API-QUALITY-06 Aprobacion no autorizada',
      403,
      {
        ...validBody,
        result: 'approved',
      },
      token
    );

    await check(
      'API-QUALITY-07 Rechazo no autorizado',
      403,
      {
        ...validBody,
        result: 'rejected',
      },
      token
    );

    await check(
      'API-QUALITY-08 Rework no autorizado',
      403,
      {
        ...validBody,
        result: 'rework',
      },
      token
    );

    await check(
      'API-QUALITY-09 Tarea ajena',
      404,
      validBody,
      token
    );

    await check(
      'API-QUALITY-10 Tarea inexistente',
      404,
      {
        ...validBody,
        taskId: nonexistentTask,
      },
      token
    );

    await check(
      'API-QUALITY-11 Observacion extensa',
      400,
      {
        ...validBody,
        observation: 'a'.repeat(501),
      },
      token
    );

    await check(
      'API-QUALITY-12 Observacion invalida',
      400,
      {
        ...validBody,
        observation: 123,
      },
      token
    );

    await check(
      'API-QUALITY-13 Manipulacion responsable',
      400,
      {
        ...validBody,
        performed_by: expectedId,
      },
      token
    );

    await check(
      'API-QUALITY-14 Manipulacion fecha',
      400,
      {
        ...validBody,
        checked_at: '2026-01-01T00:00:00Z',
      },
      token
    );

    await check(
      'API-QUALITY-15 Manipulacion pedido',
      400,
      {
        ...validBody,
        order_id: nonexistentTask,
      },
      token
    );

    console.log('RESULTADO: 15/15 PRUEBAS SUPERADAS');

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

  if (error.cause?.code) {
    console.error('Causa:', error.cause.code);
  }

  process.exitCode = 1;
});
