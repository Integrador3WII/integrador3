const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const gateway = 'http://127.0.0.1:8080/api';
const email = 'opmoviltextilflow@example.com';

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

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (error || !data.session || !data.user) {
    throw new Error('Autenticacion fallida.');
  }

  try {
    const token = data.session.access_token;
    const operatorId = data.user.id;

    assert.equal(
      operatorId,
      'e1241eb0-fda8-4156-9661-60137cd2f93b'
    );

    console.log('LOGIN REAL: CORRECTO');

    async function get(service) {
      const response = await fetch(
        `${gateway}/${service}`,
        {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(25000),
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      assert.equal(response.status, 200, service);

      const result = await response.json();

      console.log(`${service}: HTTP 200`);

      return result;
    }

    const profile = await get('operator-profile');

    assert.equal(profile.id, operatorId);
    assert.equal(profile.role, 'operator');
    assert.equal(profile.is_active, true);
    assert.equal(profile.is_superadmin, false);

    console.log('PERFIL:', profile.full_name);
    console.log('ROL:', profile.role);

    const tasks = await get('operator-tasks');

    assert.ok(Array.isArray(tasks.tasks));

    assert.ok(
      tasks.tasks.every(
        task => task.assigned_to === operatorId
      )
    );

    assert.equal(tasks.total, tasks.tasks.length);

    console.log('TAREAS ASIGNADAS:', tasks.total);

    const notifications =
      await get('operator-notifications');

    assert.ok(
      Array.isArray(notifications.notifications)
    );

    assert.ok(
      notifications.notifications.every(
        item => item.recipient_id === operatorId
      )
    );

    assert.equal(
      notifications.total,
      notifications.notifications.length
    );

    console.log('NOTIFICACIONES:', notifications.total);
    console.log('NO LEIDAS:', notifications.unread);

    console.log('GATEWAY AUTENTICADO: CORRECTO');

  } finally {
    const { error } = await supabase.auth.signOut({
      scope: 'local',
    });

    if (error) {
      throw new Error('Error al cerrar sesion.');
    }

    console.log('CIERRE DE SESION: CORRECTO');
  }
}

main().catch(error => {
  console.error('ERROR:', error.message);
  process.exitCode = 1;
});
