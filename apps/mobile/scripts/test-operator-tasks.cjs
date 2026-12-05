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
    console.log('===== PRUEBA REAL OPERATOR-TASKS =====');

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error || !data.session || !data.user) {
      throw new Error('Autenticacion fallida.');
    }

    authenticated = true;

    assert.equal(data.user.id, expectedId);

    console.log('Autenticacion: CORRECTA');

    const response = await fetch(
      'http://127.0.0.1:8001/',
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

    const result = await response.json();

    assert.ok(Array.isArray(result.tasks));
    assert.equal(result.total, result.tasks.length);

    for (const task of result.tasks) {
      assert.equal(
        task.assigned_to,
        data.user.id,
        'Se encontro una tarea de otro operador.'
      );
    }

    console.log('Formato de respuesta: CORRECTO');
    console.log('Total de tareas:', result.total);

    assert.equal(
      result.total,
      0,
      'La asignacion cambio desde la consulta SQL.'
    );

    console.log('Estado sin tareas: CORRECTO');
    console.log('Tareas ajenas devueltas: 0');
    console.log('RESULTADO: PRUEBA EXITOSA');

  } finally {
    if (authenticated) {
      const { error } = await supabase.auth.signOut({
        scope: 'local',
      });

      if (error) {
        throw new Error('Error al cerrar la sesion.');
      }

      console.log('Cierre de sesion: CORRECTO');
    }
  }
}

main().catch((error) => {
  console.error('PRUEBA FALLIDA:', error.message);
  process.exitCode = 1;
});
