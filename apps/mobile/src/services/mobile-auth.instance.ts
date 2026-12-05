import { isAllowedBackendUrl } from '../config/backend-url.validator';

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

  if (!API_CONFIG.profileEndpoint) {
    throw new Error(
      'El endpoint del operador no está configurado.'
    );
  }

  const backend = new URL(API_CONFIG.backendUrl);
  const profile = new URL(API_CONFIG.profileEndpoint);

  if (
    !isAllowedBackendUrl(backend) ||
    backend.username ||
    backend.password ||
    profile.origin !== backend.origin
  ) {
    throw new Error(
      'El endpoint no pertenece al backend configurado.'
    );
  }

  if (!instance) {
    instance = createMobileAuthService(
      API_CONFIG.profileEndpoint
    );
  }

  return instance;
}
