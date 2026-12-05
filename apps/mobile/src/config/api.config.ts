import {
  isPublicSupabaseKey,
} from './public-key.validator';

export type AppMode = 'demo' | 'api';

const configuredMode =
  process.env.EXPO_PUBLIC_APP_MODE?.trim() || 'demo';

if (
  configuredMode !== 'demo' &&
  configuredMode !== 'api'
) {
  throw new Error(
    'Modo de aplicación inválido.'
  );
}

export const API_CONFIG = {
  mode: configuredMode as AppMode,

  supabaseUrl:
    process.env.EXPO_PUBLIC_SUPABASE_URL
      ?.trim()
      .replace(/\/+$/, '') || '',

  supabasePublishableKey:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ?.trim() || '',

  backendUrl:
    process.env.EXPO_PUBLIC_API_URL
      ?.trim()
      .replace(/\/+$/, '') || '',

  profileEndpoint:
    process.env.EXPO_PUBLIC_OPERATOR_PROFILE_URL
      ?.trim() || '',

  timeout: 15000,
};

export const isDemoMode =
  API_CONFIG.mode === 'demo';

export const isApiMode =
  API_CONFIG.mode === 'api';

export function validateSupabaseConfig(): void {

  if (!API_CONFIG.supabaseUrl) {
    throw new Error(
      'La URL de Supabase no está configurada.'
    );
  }

  const url = new URL(API_CONFIG.supabaseUrl);

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  ) {
    throw new Error(
      'La URL de Supabase debe ser una URL base HTTPS válida.'
    );
  }

  if (
    !isPublicSupabaseKey(
      API_CONFIG.supabasePublishableKey
    )
  ) {
    throw new Error(
      'La aplicación móvil requiere una clave pública de Supabase válida.'
    );
  }
}