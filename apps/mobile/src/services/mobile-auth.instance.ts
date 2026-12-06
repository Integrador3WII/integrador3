import {
  API_CONFIG,
  isApiMode,
} from '../config/api.config';

import {
  createMobileAuthService,
} from './mobile-auth.service';

let instance:
  ReturnType<typeof createMobileAuthService> | null = null;

export function getMobileAuthService() {

  if (!isApiMode) {
    throw new Error(
      'La autenticación remota no está habilitada.'
    );
  }

  if (
    !API_CONFIG.supabaseUrl ||
    !API_CONFIG.supabasePublishableKey
  ) {
    throw new Error(
      'La conexión con Supabase no está configurada.'
    );
  }

  const backend = new URL(
    API_CONFIG.supabaseUrl
  );

  if (
    backend.protocol !== 'https:' ||
    backend.username ||
    backend.password ||
    backend.hash ||
    backend.search ||
    backend.pathname !== '/'
  ) {
    throw new Error(
      'La dirección de Supabase no es válida.'
    );
  }

  if (!instance) {
    instance = createMobileAuthService(
      backend.origin
    );
  }

  return instance;
}