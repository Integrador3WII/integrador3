import {
  canAccessOperatorApp,
  adaptOperatorProfile,
} from '../adapters/supabase.adapter';

import type { ProfileRow } from '../types/supabase';
import type { AuthResult } from '../types/auth';

export function isValidRemoteProfile(
  value: unknown
): value is ProfileRow {

  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const profile = value as Record<string, unknown>;

  return (
    typeof profile.id === 'string' &&
    profile.id.trim().length > 0 &&

    (
      profile.full_name === null ||
      typeof profile.full_name === 'string'
    ) &&

    (
      profile.phone === null ||
      typeof profile.phone === 'string'
    ) &&

    (
      profile.role === 'operator' ||
      profile.role === 'customer' ||
      profile.role === 'admin'
    ) &&

    typeof profile.is_active === 'boolean' &&
    typeof profile.is_superadmin === 'boolean' &&

    (
      profile.avatar_path === null ||
      typeof profile.avatar_path === 'string'
    ) &&

    typeof profile.created_at === 'string' &&
    typeof profile.updated_at === 'string'
  );
}

export function authorizeRemoteOperator(
  profile: unknown,
  authenticatedUserId: string,
  authenticatedEmail: string
): AuthResult {

  if (
    !authenticatedUserId.trim() ||
    !authenticatedEmail.trim()
  ) {
    return {
      success: false,
      message: 'La identidad autenticada no es válida.',
    };
  }

  if (!isValidRemoteProfile(profile)) {
    return {
      success: false,
      message: 'No se pudo verificar el perfil del usuario.',
    };
  }

  if (
    !canAccessOperatorApp(
      profile,
      authenticatedUserId
    )
  ) {
    return {
      success: false,
      message:
        'Esta aplicación es exclusiva para operadores autorizados.',
    };
  }

  try {

    const operator = adaptOperatorProfile(
      profile,
      authenticatedUserId,
      authenticatedEmail
    );

    return {
      success: true,
      operator,
      message: 'Operador autorizado correctamente.',
    };

  } catch {

    return {
      success: false,
      message: 'No se pudo validar el acceso del operador.',
    };

  }
}