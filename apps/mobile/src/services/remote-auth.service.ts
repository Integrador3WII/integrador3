import type {
  Session,
  User,
} from '@supabase/supabase-js';

import {
  getSupabaseClient,
} from '../api/supabase.client';

import type {
  LoginCredentials,
} from '../types/auth';

export type RemoteAuthResult =
  | {
      success: true;
      user: User;
      session: Session;
    }
  | {
      success: false;
      message: string;
    };

export async function authenticateRemoteOperator(
  credentials: LoginCredentials
): Promise<RemoteAuthResult> {
  const email = credentials.email
    .trim()
    .toLowerCase();

  const password = credentials.password;

  if (!email || !password) {
    return {
      success: false,
      message:
        'Ingresa tu correo y contraseña.',
    };
  }

  try {
    const supabase = getSupabaseClient();

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error) {
      if (
        error.code === 'invalid_credentials'
      ) {
        return {
          success: false,
          message:
            'Correo o contraseña incorrectos.',
        };
      }

      if (
        error.code === 'email_not_confirmed'
      ) {
        return {
          success: false,
          message:
            'Debes confirmar tu correo electrónico.',
        };
      }

      if (error.status === 429) {
        return {
          success: false,
          message:
            'Demasiados intentos. Intenta más tarde.',
        };
      }

      return {
        success: false,
        message:
          'No se pudo autenticar la cuenta.',
      };
    }

    if (!data.user || !data.session) {
      return {
        success: false,
        message:
          'No se recibió una sesión válida.',
      };
    }

    return {
      success: true,
      user: data.user,
      session: data.session,
    };
  } catch {
    return {
      success: false,
      message:
        'No se pudo establecer conexión con el servicio de autenticación.',
    };
  }
}

export async function closeRemoteSession(): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();

    const { error } =
      await supabase.auth.signOut({
        scope: 'local',
      });

    return !error;
  } catch {
    return false;
  }
}
