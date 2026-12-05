const {
  createClient
} = require('@supabase/supabase-js');

async function main() {
  const url =
    process.env.EXPO_PUBLIC_SUPABASE_URL;

  const key =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const password =
    process.env.TF_TEST_PASSWORD;

  const email =
    'opmoviltextilflow@example.com';

  if (!url || !key || !password) {
    throw new Error(
      'Configuracion o contraseña de prueba incompleta.'
    );
  }

  if (
    url.replace(/\/+$/, '') !==
    'https://vqrzvtxvssvajafgoboc.supabase.co'
  ) {
    throw new Error('Proyecto Supabase incorrecto.');
  }

  if (!key.startsWith('sb_publishable_')) {
    let role;

    try {
      role = JSON.parse(
        Buffer.from(
          key.split('.')[1],
          'base64url'
        ).toString('utf8')
      ).role;
    } catch {}

    if (role !== 'anon') {
      throw new Error(
        'Solo se permiten claves publicas.'
      );
    }
  }

  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });

  console.log(
    '========== AUTENTICACION REAL =========='
  );

  console.log('Correo:', email);

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password
    });

  if (error) {
    console.log('Login: DENEGADO');
    console.log('Codigo:', error.code);
    console.log('Mensaje:', error.message);

    process.exitCode = 1;
    return;
  }

  if (!data.user || !data.session) {
    throw new Error(
      'No se recibio una sesion valida.'
    );
  }

  try {
    console.log('Login: CORRECTO');
    console.log('Usuario ID:', data.user.id);
    console.log('Correo:', data.user.email);

    console.log(
      'Correo confirmado:',
      Boolean(data.user.email_confirmed_at)
    );

    console.log(
      'Access token recibido:',
      Boolean(data.session.access_token)
    );

    console.log(
      'Refresh token recibido:',
      Boolean(data.session.refresh_token)
    );

    console.log(
      'Identidad esperada:',
      data.user.id ===
        'e1241eb0-fda8-4156-9661-60137cd2f93b'
    );

    console.log(
      'RESULTADO: IDENTIDAD AUTENTICADA'
    );
  } finally {
    const { error: logoutError } =
      await supabase.auth.signOut({
        scope: 'local'
      });

    console.log(
      'Cierre de sesion:',
      logoutError ? 'ERROR' : 'CORRECTO'
    );

    if (logoutError) {
      process.exitCode = 1;
    }
  }
}

main().catch(error => {
  console.error('ERROR:', error.message);
  process.exitCode = 1;
});