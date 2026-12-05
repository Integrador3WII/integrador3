import type {
  Session,
  User,
} from '@supabase/supabase-js';

import type {
  LoginCredentials,
  Operator,
} from '../types/auth';

import {
  authenticateRemoteOperator,
  closeRemoteSession,
} from './remote-auth.service';

import {
  authorizeRemoteOperator,
} from './operator-authorization.service';

export type RemoteProfileProvider = (
  accessToken: string
) => Promise<unknown>;

export type OperatorAccessResult =
  | {
      success: true;
      operator: Operator;
      user: User;
      session: Session;
      message: string;
    }
  | {
      success: false;
      message: string;
      cleanupFailed?: boolean;
    };

export interface OperatorAccessDependencies {
  authenticate: typeof authenticateRemoteOperator;
  closeSession: typeof closeRemoteSession;
  getProfile: RemoteProfileProvider;
}

export function createOperatorAccessService(
  dependencies: OperatorAccessDependencies
) {
  let loginInProgress = false;
  let cleanupRequired = false;

  async function denyAccess(
    message: string
  ): Promise<OperatorAccessResult> {

    try {
      const closed = await dependencies.closeSession();

      if (!closed) {
        cleanupRequired = true;

        return {
          success: false,
          message:
            'Acceso denegado. No se pudo cerrar la sesión remota.',
          cleanupFailed: true,
        };
      }

      cleanupRequired = false;

    } catch {
      cleanupRequired = true;

      return {
        success: false,
        message:
          'Acceso denegado. Error al cerrar la sesión remota.',
        cleanupFailed: true,
      };
    }

    return {
      success: false,
      message,
    };
  }

  async function login(
    credentials: LoginCredentials
  ): Promise<OperatorAccessResult> {

    if (loginInProgress) {
      return {
        success: false,
        message: 'Ya existe un inicio de sesión en proceso.',
      };
    }

    loginInProgress = true;

    try {
      if (cleanupRequired) {
        return await denyAccess(
          'Sesión anterior cerrada. Intenta iniciar sesión nuevamente.'
        );
      }

      const authentication =
        await dependencies.authenticate(credentials);

      if (!authentication.success) {
        return await denyAccess(
          authentication.message
        );
      }

      const { user, session } = authentication;

      if (
        !user.id?.trim() ||
        !user.email?.trim() ||
        !session.access_token?.trim() ||
        !session.refresh_token?.trim() ||
        session.user?.id !== user.id
      ) {
        return await denyAccess(
          'La sesión autenticada no es válida.'
        );
      }

      const profile = await dependencies.getProfile(
        session.access_token
      );

      const authorization = authorizeRemoteOperator(
        profile,
        user.id,
        user.email
      );

      if (
        !authorization.success ||
        !authorization.operator
      ) {
        return await denyAccess(
          authorization.message ||
          'El usuario no está autorizado.'
        );
      }

      return {
        success: true,
        operator: authorization.operator,
        user,
        session,
        message: 'Acceso del operador autorizado.',
      };

    } catch {
      return await denyAccess(
        'No se pudo verificar el acceso. Comprueba tu conexión.'
      );

    } finally {
      loginInProgress = false;
    }
  }

  return {
    login,
  };
}

export function createRemoteOperatorAccess(
  getProfile: RemoteProfileProvider
) {
  return createOperatorAccessService({
    authenticate: authenticateRemoteOperator,
    closeSession: closeRemoteSession,
    getProfile,
  });
}
