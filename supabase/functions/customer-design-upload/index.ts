import { createClient } from 'npm:@supabase/supabase-js@2';
import { Buffer } from 'node:buffer';
import { PNG } from 'npm:pngjs@7.0.0';
import jpeg from 'npm:jpeg-js@0.4.4';

const maximumBytes = 5 * 1024 * 1024;
const maximumPixels = 12_000_000;
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-upload-id',
};

function response(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers });
}

async function readImage(request: Request) {
  if (!request.body || Number(request.headers.get('content-length')) > maximumBytes) {
    throw new Error('El diseño debe pesar como máximo 5 MB.');
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumBytes) {
        await reader.cancel();
        throw new Error('El diseño debe pesar como máximo 5 MB.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

function decodeImage(bytes: Buffer, mime: string) {
  if (mime === 'image/png') {
    if (bytes.length < 33 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        bytes.toString('ascii', 12, 16) !== 'IHDR') throw new Error('PNG inválido');
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (!width || !height || width * height > maximumPixels) throw new Error('PNG fuera de límite');
    PNG.sync.read(bytes, { checkCRC: true });
  } else {
    jpeg.decode(bytes, { useTArray: true, tolerantDecoding: false, maxResolutionInMP: 12, maxMemoryUsageInMB: 128 });
  }
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return response(405, { error: 'Método no permitido.' });
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token) return response(401, { error: 'Inicia sesión para adjuntar un diseño.' });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return response(503, { error: 'El servicio de adjuntos no está disponible.' });
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user) return response(401, { error: 'Vuelve a iniciar sesión.' });
    const { data: profile, error: profileError } = await db.from('profiles').select('role,is_active')
      .eq('id', user.id).maybeSingle();
    if (profileError) return response(503, { error: 'No se pudo comprobar tu cuenta.' });
    if (!profile?.is_active || profile.role !== 'customer') {
      return response(403, { error: 'Se requiere una cuenta de cliente activa.' });
    }
    const mime = request.headers.get('content-type');
    if (mime !== 'image/png' && mime !== 'image/jpeg') return response(415, { error: 'Adjunta una imagen PNG o JPEG.' });
    const uploadId = request.headers.get('x-upload-id') ?? '';
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uploadId)) {
      return response(400, { error: 'Identificador de adjunto inválido.' });
    }
    let bytes: Buffer;
    try {
      bytes = await readImage(request);
    } catch {
      return response(413, { error: 'El diseño debe pesar como máximo 5 MB.' });
    }
    try {
      decodeImage(bytes, mime);
    } catch {
      return response(422, { error: 'La imagen debe ser un PNG o JPEG válido de hasta 12 megapíxeles.' });
    }
    const input = new Uint8Array(Buffer.concat([Buffer.from(uploadId.toLowerCase()), bytes]));
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    const identity = Array.from(hash.subarray(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
    const uuid = [identity.slice(0, 8), identity.slice(8, 12), identity.slice(12, 16), identity.slice(16, 20), identity.slice(20)].join('-');
    const path = `${user.id}/${uuid}.${mime === 'image/png' ? 'png' : 'jpg'}`;
    const size = bytes.byteLength;
    const bucket = db.storage.from('customer-designs');
    const { error } = await bucket.upload(path, bytes, {
      contentType: mime, upsert: false, metadata: { validated_image: true, mime, size },
    });
    if (error) {
      const { data } = await bucket.info(path);
      if (!data) return response(503, { error: 'No pudimos subir el diseño. Vuelve a intentarlo.' });
    }
    return response(200, { path, mime, size });
  } catch {
    return response(503, { error: 'No pudimos subir el diseño. Vuelve a intentarlo.' });
  }
});
