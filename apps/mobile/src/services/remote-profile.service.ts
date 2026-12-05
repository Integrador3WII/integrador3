import { isAllowedBackendUrl } from '../config/backend-url.validator';

import {
  API_CONFIG,
} from '../config/api.config';

import {
  createFetchWithTimeout,
} from '../api/fetch-with-timeout';

export function createRemoteProfileProvider(
  endpoint: string
) {
  const url = new URL(endpoint);

  if (
    !isAllowedBackendUrl(url) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  ) {
    throw new Error(
      'El endpoint del perfil debe utilizar HTTPS.'
    );
  }

  const request = createFetchWithTimeout(
    API_CONFIG.timeout
  );

  return async function getProfile(
    accessToken: string
  ): Promise<unknown> {

    if (!accessToken.trim()) {
      throw new Error(
        'No existe una sesión autenticada.'
      );
    }

    const response = await request(
      url.toString(),
      {
        method: 'GET',
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (response.status === 401) {
      throw new Error(
        'La sesión no es válida.'
      );
    }

    if (response.status === 403) {
      throw new Error(
        'El usuario no está autorizado.'
      );
    }

    if (!response.ok) {
      throw new Error(
        'No se pudo consultar el perfil.'
      );
    }

    const profile: unknown = await response.json();

    return profile;
  };
}
