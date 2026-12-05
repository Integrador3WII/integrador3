import {
  createRemoteOperatorAccess,
  type OperatorAccessResult,
} from './operator-access.service';

import {
  createRemoteProfileProvider,
} from './remote-profile.service';

import {
  saveRemoteSession,
  restoreRemoteSession,
  clearRemoteSession,
} from './remote-session.service';

import type {
  LoginCredentials,
} from '../types/auth';

export function createMobileAuthService(
  profileEndpoint: string
) {
  const getProfile =
    createRemoteProfileProvider(profileEndpoint);

  const accessService =
    createRemoteOperatorAccess(getProfile);

  let busy = false;
  let cleanupRequired = false;

  async function cleanup(): Promise<boolean> {
    try {
      await clearRemoteSession();
      cleanupRequired = false;
      return true;
    } catch {
      cleanupRequired = true;
      return false;
    }
  }

  async function login(
    credentials: LoginCredentials
  ): Promise<OperatorAccessResult> {

    if (busy || cleanupRequired) {
      return {
        success: false,
        message:
          'Existe una operación de sesión pendiente.',
      };
    }

    busy = true;

    try {
      const result =
        await accessService.login(credentials);

      if (!result.success) {
        const cleared = await cleanup();

        return {
          ...result,
          cleanupFailed: !cleared,
        };
      }

      await saveRemoteSession(result.session);

      return result;

    } catch {
      const cleared = await cleanup();

      return {
        success: false,
        cleanupFailed: !cleared,
        message:
          'No se pudo establecer una sesión segura.',
      };

    } finally {
      busy = false;
    }
  }

  async function restore():
    Promise<OperatorAccessResult> {

    if (busy || cleanupRequired) {
      return {
        success: false,
        message:
          'Existe una operación de sesión pendiente.',
      };
    }

    busy = true;

    try {
      const result =
        await restoreRemoteSession(getProfile);

      if (!result.success && result.cleanupFailed) {
        cleanupRequired = true;
      }

      return result;

    } finally {
      busy = false;
    }
  }

  async function logout(): Promise<void> {
    if (busy) {
      throw new Error(
        'Existe una operación de sesión en proceso.'
      );
    }

    busy = true;

    try {
      const cleared = await cleanup();

      if (!cleared) {
        throw new Error(
          'No se pudo completar el cierre de sesión.'
        );
      }

    } finally {
      busy = false;
    }
  }

  return {
    login,
    restore,
    logout,
  };
}
