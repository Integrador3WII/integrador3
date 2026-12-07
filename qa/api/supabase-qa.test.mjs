import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadPublicCatalog } from '../../apps/client-web/src/publicCatalog.mjs';

function required(name) {
  const value = process.env[name];
  assert.ok(value?.trim(), `Falta configurar ${name} para el proyecto de QA.`);
  return value;
}

function qaClient() {
  const url = required('QA_SUPABASE_URL');
  const key = required('QA_SUPABASE_PUBLISHABLE_KEY');
  let publicKey = key.startsWith('sb_publishable_');
  if (!publicKey) {
    try {
      const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
      publicKey = payload.role === 'anon';
    } catch {
      publicKey = false;
    }
  }
  assert.ok(publicKey, 'Utiliza una clave publicable o anon en QA_SUPABASE_PUBLISHABLE_KEY.');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

test('TF-CP-412 Auth y PostgREST aplican la sesión y el rol de cliente en QA', async () => {
  const supabase = qaClient();
  const email = required('QA_SUPABASE_CUSTOMER_EMAIL');
  const password = required('QA_SUPABASE_CUSTOMER_PASSWORD');
  const login = await supabase.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  assert.ok(login.data.session);
  try {
    const identity = await supabase.auth.getUser();
    assert.ifError(identity.error);
    assert.equal(identity.data.user.id, login.data.user.id);
    const activity = await supabase.rpc('customer_activity', { p_limit: 1, p_offset: 0 });
    assert.ifError(activity.error);
    assert.ok(Array.isArray(activity.data.quotes));
    assert.ok(Array.isArray(activity.data.orders));
    const staff = await supabase.rpc('staff_work_orders', { p_offset: 0 });
    assert.equal(staff.status, 403);
    assert.equal(staff.error?.code, '42501');
  } finally {
    const logout = await supabase.auth.signOut({ scope: 'local' });
    assert.ifError(logout.error);
  }
  const anonymousActivity = await supabase.rpc('customer_activity', { p_limit: 1, p_offset: 0 });
  assert.equal(anonymousActivity.status, 401);
  assert.equal(anonymousActivity.error?.code, '42501');
});

test('TF-CP-413 PostgREST y Storage entregan la foto publicada de una prenda de QA', async () => {
  const supabase = qaClient();
  const catalog = await loadPublicCatalog(supabase, AbortSignal.timeout(15000));
  const product = catalog.find(row => row.image_path);
  assert.ok(product, 'Publica una prenda de prueba con una foto en product-images.');
  const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(product.image_path);
  const response = await fetch(publicUrl, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^image\//i);
  assert.ok((await response.arrayBuffer()).byteLength > 0);
});
