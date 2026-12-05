import { getMobileAuthService } from './mobile-auth.instance';

import type { LoginCredentials } from '../types/auth';

type SessionResult = Awaited<
  ReturnType<
    ReturnType<typeof getMobileAuthService>['login']
  >
>;

type AuthorizedSession = Extract<
  SessionResult,
  { success: true }
>;

let activeSession: AuthorizedSession | null = null;

let sessionQueue: Promise<void> = Promise.resolve();

let closing = false;

let generation = 0;

const REFRESH_MARGIN_MS = 60_000;

function serialize<T>(
  operation: () => Promise<T>
): Promise<T> {
  const result = sessionQueue.then(
    operation,
    operation
  );

  sessionQueue = result.then(
    () => undefined,
    () => undefined
  );

  return result;
}

export async function openActiveSession(
  credentials: LoginCredentials
): Promise<SessionResult> {

  if (closing) {
    return {
      success: false,
      message: 'El cierre de sesión está en proceso.',
    };
  }

  const requestGeneration = ++generation;

  activeSession = null;

  return serialize(async () => {
    if (
      closing ||
      requestGeneration !== generation
    ) {
      return {
        success: false,
        message: 'Operación de sesión cancelada.',
      };
    }

    const result =
      await getMobileAuthService().login(credentials);

    if (
      closing ||
      requestGeneration !== generation
    ) {
      return {
        success: false,
        message: 'Operación de sesión cancelada.',
      };
    }

    if (result.success) {
      activeSession = result;
    }

    return result;
  });
}

export async function restoreActiveSession():
  Promise<SessionResult> {

  if (closing) {
    return {
      success: false,
      message: 'El cierre de sesión está en proceso.',
    };
  }

  const requestGeneration = ++generation;

  activeSession = null;

  return serialize(async () => {
    if (
      closing ||
      requestGeneration !== generation
    ) {
      return {
        success: false,
        message: 'Operación de sesión cancelada.',
      };
    }

    const result =
      await getMobileAuthService().restore();

    if (
      closing ||
      requestGeneration !== generation
    ) {
      return {
        success: false,
        message: 'Operación de sesión cancelada.',
      };
    }

    if (result.success) {
      activeSession = result;
    }

    return result;
  });
}

export async function getActiveAccessToken(
  operatorId: string
): Promise<string> {

  const requestGeneration = generation;

  return serialize(async () => {

    if (
      closing ||
      requestGeneration !== generation ||
      !activeSession ||
      activeSession.operator.id !== operatorId ||
      !activeSession.session.access_token
    ) {
      throw new Error(
        'No existe una sesión autorizada.'
      );
    }

    const expiresAt =
      activeSession.session.expires_at;

    const remaining = expiresAt
      ? expiresAt * 1000 - Date.now()
      : 0;

    if (remaining > REFRESH_MARGIN_MS) {
      return activeSession.session.access_token;
    }

    const result =
      await getMobileAuthService().restore();

    if (
      closing ||
      requestGeneration !== generation
    ) {
      throw new Error(
        'La sesión fue cerrada o modificada.'
      );
    }

    if (!result.success) {
      activeSession = null;

      throw new Error(result.message);
    }

    if (
      result.operator.id !== operatorId ||
      result.user.id !== operatorId ||
      !result.session.access_token
    ) {
      activeSession = null;

      await getMobileAuthService().logout();

      throw new Error(
        'No se pudo verificar la identidad del operador.'
      );
    }

    const renewedExpiry =
      result.session.expires_at;

    if (
      !renewedExpiry ||
      renewedExpiry * 1000 <= Date.now()
    ) {
      activeSession = null;

      await getMobileAuthService().logout();

      throw new Error(
        'No se pudo renovar la sesión.'
      );
    }

    activeSession = result;

    return result.session.access_token;
  });
}

export async function closeActiveSession():
  Promise<void> {

  closing = true;

  generation += 1;

  activeSession = null;

  try {
    await serialize(async () => {
      await getMobileAuthService().logout();
    });
  } finally {
    closing = false;
  }
}
