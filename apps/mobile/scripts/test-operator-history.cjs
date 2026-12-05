const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const email = 'opmoviltextilflow@example.com';
const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

const endpoint = 'http://127.0.0.1:8006/';

const foreignTask =
  '1ea7a957-67bd-4fa5-abff-6f3a8b22874c';

const completedForeignTask =
  'b9b53003-d0dc-4283-8239-49224fb1811e';

const nonexistentTask =
  '00000000-0000-4000-8000-000000000000';

async function check(
  name,
  expectedStatus,
  {
    taskId = foreignTask,
    token,
    method = 'GET',
  } = {}
) {
  const target = new URL(endpoint);

  if (taskId !== null) {
    target.searchParams.set('taskId', taskId);
  }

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

    assert.equal(result.history, undefined);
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

  console.log('===== PRUEBAS OPERATOR-HISTORY =====');

  await check(
    'API-HISTORY-01 Sin autenticacion',
    401
  );

  await check(
    'API-HISTORY-02 Token invalido',
    401,
    { token: 'token-invalido' }
  );

  await check(
    'API-HISTORY-03 Metodo no permitido',
    405,
    { method: 'POST' }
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
      'API-HISTORY-04 Sin identificador',
      400,
      { taskId: null, token }
    );

    await check(
      'API-HISTORY-05 Identificador invalido',
      400,
      { taskId: 'invalid', token }
    );

    await check(
      'API-HISTORY-06 Historial de tarea ajena',
      404,
      { token }
    );

    await check(
      'API-HISTORY-07 Tarea inexistente',
      404,
      { taskId: nonexistentTask, token }
    );

    await check(
      'API-HISTORY-08 Tarea ajena completada',
      404,
      {
        taskId: completedForeignTask,
        token,
      }
    );

    await check(
      'API-HISTORY-09 Repetir acceso no autorizado',
      404,
      { token }
    );

    await check(
      'API-HISTORY-10 Impedir modificacion',
      405,
      { token, method: 'PATCH' }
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

  if (error.cause?.code) {
    console.error('Causa:', error.cause.code);
  }

  process.exitCode = 1;
});
