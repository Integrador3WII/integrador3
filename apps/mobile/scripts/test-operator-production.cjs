const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const email = 'opmoviltextilflow@example.com';
const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

const endpoint = 'http://127.0.0.1:8003/';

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

  console.log('===== PRUEBAS OPERATOR-PRODUCTION =====');

  const validBody = {
    taskId: foreignTask,
    status: 'in_progress',
  };

  await check(
    'API-PROD-01 Sin autenticacion',
    401,
    validBody
  );

  await check(
    'API-PROD-02 Token invalido',
    401,
    validBody,
    'token-invalido'
  );

  await check(
    'API-PROD-03 Metodo no permitido',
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
      'API-PROD-04 Solicitud vacia',
      400,
      {},
      token
    );

    await check(
      'API-PROD-05 ID invalido',
      400,
      {
        taskId: 'invalid',
        status: 'in_progress',
      },
      token
    );

    await check(
      'API-PROD-06 Estado invalido',
      400,
      {
        taskId: foreignTask,
        status: 'invalid',
      },
      token
    );

    await check(
      'API-PROD-07 Tarea ajena',
      404,
      validBody,
      token
    );

    await check(
      'API-PROD-08 Tarea inexistente',
      404,
      {
        taskId: nonexistentTask,
        status: 'in_progress',
      },
      token
    );

    await check(
      'API-PROD-09 Intento de autoasignacion',
      400,
      {
        taskId: foreignTask,
        status: 'assigned',
      },
      token
    );

    await check(
      'API-PROD-10 Intento de aprobar calidad',
      400,
      {
        taskId: foreignTask,
        status: 'approved',
      },
      token
    );

    await check(
      'API-PROD-11 Manipulacion de propietario',
      400,
      {
        ...validBody,
        assigned_to: expectedId,
      },
      token
    );

    await check(
      'API-PROD-12 Manipulacion de fecha',
      400,
      {
        ...validBody,
        started_at: '2026-01-01T00:00:00Z',
      },
      token
    );

    console.log('RESULTADO: 12/12 PRUEBAS SUPERADAS');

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
