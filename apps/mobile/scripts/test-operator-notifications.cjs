const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.TF_TEST_PASSWORD;

const email = 'opmoviltextilflow@example.com';
const expectedId = 'e1241eb0-fda8-4156-9661-60137cd2f93b';

const endpoint = 'http://127.0.0.1:8007/';

const nonexistentId =
  '00000000-0000-4000-8000-000000000000';

async function check(
  name,
  expectedStatus,
  {
    token,
    method = 'GET',
    body,
    validate,
  } = {}
) {
  const headers = {
    Accept: 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: body === undefined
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

  if (validate) {
    validate(result);
  }

  console.log(`${name}: PASS (${expectedStatus})`);

  return result;
}

async function main() {
  if (!url || !key || !password) {
    throw new Error('Configuracion incompleta.');
  }

  assert.equal(
    new URL(url).origin,
    'https://vqrzvtxvssvajafgoboc.supabase.co'
  );

  console.log('===== PRUEBAS OPERATOR-NOTIFICATIONS =====');

  await check(
    'API-NOTIFY-01 Sin autenticacion',
    401
  );

  await check(
    'API-NOTIFY-02 Token invalido',
    401,
    { token: 'token-invalido' }
  );

  await check(
    'API-NOTIFY-03 Metodo no permitido',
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

    const list = await check(
      'API-NOTIFY-04 Consultar notificaciones propias',
      200,
      {
        token,
        validate(result) {
          assert.ok(Array.isArray(result.notifications));

          assert.equal(
            result.total,
            result.notifications.length
          );

          assert.ok(
            result.notifications.every(
              (item) =>
                item.recipient_id === expectedId
            )
          );

          assert.ok(
            Number.isInteger(result.unread)
          );

          assert.ok(result.unread >= 0);
        },
      }
    );

    console.log('Total recibido:', list.total);
    console.log('No leidas:', list.unread);

    await check(
      'API-NOTIFY-05 Solicitud vacia',
      400,
      {
        token,
        method: 'PATCH',
        body: {},
      }
    );

    await check(
      'API-NOTIFY-06 Accion invalida',
      400,
      {
        token,
        method: 'PATCH',
        body: { action: 'delete' },
      }
    );

    await check(
      'API-NOTIFY-07 Identificador invalido',
      400,
      {
        token,
        method: 'PATCH',
        body: {
          action: 'mark_read',
          notificationId: 'invalid',
        },
      }
    );

    await check(
      'API-NOTIFY-08 Notificacion inexistente',
      404,
      {
        token,
        method: 'PATCH',
        body: {
          action: 'mark_read',
          notificationId: nonexistentId,
        },
        validate(result) {
          assert.equal(
            result.error,
            'Notificación no disponible.'
          );
        },
      }
    );

    await check(
      'API-NOTIFY-09 Manipulacion destinatario',
      400,
      {
        token,
        method: 'PATCH',
        body: {
          action: 'mark_all_read',
          recipient_id: expectedId,
        },
      }
    );

    await check(
      'API-NOTIFY-10 Manipulacion fecha',
      400,
      {
        token,
        method: 'PATCH',
        body: {
          action: 'mark_all_read',
          read_at: '2026-01-01T00:00:00Z',
        },
      }
    );

    await check(
      'API-NOTIFY-11 Validar lectura general',
      200,
      {
        token,
        method: 'PATCH',
        body: {
          action: 'mark_all_read',
        },
        validate(result) {
          assert.equal(
            result.mode,
            'validation_only'
          );

          assert.equal(result.persisted, false);

          assert.ok(
            Number.isInteger(result.wouldChange)
          );

          assert.ok(result.wouldChange >= 0);
        },
      }
    );

    await check(
      'API-NOTIFY-12 Impedir eliminacion',
      405,
      {
        token,
        method: 'DELETE',
      }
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

  if (error.cause?.code) {
    console.error('Causa:', error.cause.code);
  }

  process.exitCode = 1;
});
