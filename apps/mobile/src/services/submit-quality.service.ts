import { randomUUID } from 'expo-crypto';
import { createFetchWithTimeout } from '../api/fetch-with-timeout';
import { API_CONFIG, validateSupabaseConfig } from '../config/api.config';
import type { QualityEvidence } from '../types/quality';
import type { Task } from '../types/task';
import { getActiveAccessToken } from './active-session.service';
import { readEvidenceBytes } from './evidence-reader.service';

export async function submitRemoteQuality(
  task: Task, operationId: string, notes: string, photos: QualityEvidence[], photoIds: Map<string, string>
) {
  validateSupabaseConfig();
  if (!task.orderId || task.remoteStatus !== 'completed' || photos.length < 1 || photos.length > 5) {
    throw new Error('Completa la tarea y adjunta entre una y cinco fotografías.');
  }
  const token = await getActiveAccessToken(task.operatorId);
  const headers = { apikey: API_CONFIG.supabasePublishableKey, Authorization: `Bearer ${token}` };
  const request = createFetchWithTimeout(API_CONFIG.timeout);
  const paths: string[] = [];
  for (const photo of photos) {
    const id = photoIds.get(photo.id) ?? randomUUID();
    photoIds.set(photo.id, id);
    const extension = photo.mimeType === 'image/png' ? 'png' : 'jpg';
    const path = `${task.orderId}/${id}.${extension}`;
    const response = await request(`${API_CONFIG.supabaseUrl}/storage/v1/object/quality-evidence/${path}`, {
      method: 'POST', redirect: 'error', headers: { ...headers, 'Content-Type': photo.mimeType },
      body: await readEvidenceBytes(photo),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      if (response.status !== 409 && String(error?.statusCode) !== '409') {
        throw new Error('No se pudo subir una fotografía. Vuelve a intentar el envío.');
      }
    }
    paths.push(path);
  }
  const response = await request(`${API_CONFIG.supabaseUrl}/rest/v1/rpc/submit_quality_inspection`, {
    method: 'POST', redirect: 'error', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_task_id: task.id, p_operation_id: operationId, p_notes: notes, p_paths: paths }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || 'No se pudo registrar la inspección.');
  }
}
