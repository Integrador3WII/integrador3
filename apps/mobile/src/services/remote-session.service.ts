import type {
  Session,
} from '@supabase/supabase-js';

import {
  tokenStorage,
} from './tokenStorage';

import {
  getSupabaseClient,
} from '../api/supabase.client';

import {
  closeRemoteSession,
} from './remote-auth.service';

import {
  authorizeRemoteOperator,
} from './operator-authorization.service';

import type {
  RemoteProfileProvider,
  OperatorAccessResult,
} from './operator-access.service';

const SESSION_KEY =
  'textilflow.remote.refresh-token.v1';

export async function saveRemoteSession(
  session: Session
): Promise<void> {

  if (!session.refresh_token?.trim()) {
    throw new Error(
      'No existe un token de renovación válido.'
    );
  }

  await tokenStorage.setItem(
    SESSION_KEY,
    session.refresh_token
  );
}

export async function clearRemoteSession(): Promise<void> {
  let storageCleared = false;
  let remoteClosed = false;

  try {
    await tokenStorage.removeItem(SESSION_KEY);
    storageCleared = true;
  } finally {
    remoteClosed = await closeRemoteSession();
  }

  if (!storageCleared || !remoteClosed) {
    throw new Error(
      'No se pudo completar el cierre de sesión.'
    );
  }
}

export async function restoreRemoteSession(
  getProfile: RemoteProfileProvider
): Promise<OperatorAccessResult> {

  try {
    const refreshToken =
      await tokenStorage.getItem(SESSION_KEY);

    if (!refreshToken) {
      return {
        success: false,
        message: 'No existe una sesión guardada.',
      };
    }

    const supabase = getSupabaseClient();

    const { data, error } =
      await supabase.auth.refreshSession({
        refresh_token: refreshToken,
      });

    if (error || !data.session || !data.user) {
      throw new Error('Sesión inválida.');
    }

    const { session, user } = data;

    if (
      !user.email ||
      !user.id ||
      !session.access_token ||
      session.user.id !== user.id
    ) {
      throw new Error('Identidad inválida.');
    }

    const profile = await getProfile(
      session.access_token
    );

    const authorization =
      authorizeRemoteOperator(
        profile,
        user.id,
        user.email
      );

    if (
      !authorization.success ||
      !authorization.operator
    ) {
      throw new Error('Acceso no autorizado.');
    }

    await saveRemoteSession(session);

    return {
      success: true,
      operator: authorization.operator,
      user,
      session,
      message: 'Sesión restaurada correctamente.',
    };

  } catch {
    try {
      await clearRemoteSession();
    } catch {
      return {
        success: false,
        cleanupFailed: true,
        message:
          'No se pudo restaurar ni limpiar completamente la sesión.',
      };
    }

    return {
      success: false,
      message:
        'La sesión no pudo verificarse. Inicia sesión nuevamente.',
    };
  }
}
