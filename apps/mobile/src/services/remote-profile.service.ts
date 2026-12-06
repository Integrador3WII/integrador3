import { API_CONFIG } from '../config/api.config';

import {
  createFetchWithTimeout,
} from '../api/fetch-with-timeout';

export function createRemoteProfileProvider(
  endpoint: string
) {
  const baseUrl = new URL(endpoint);

  if (
    baseUrl.protocol !== 'https:' ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.hash ||
    baseUrl.search ||
    baseUrl.origin !== new URL(API_CONFIG.supabaseUrl).origin
  ) {
    throw new Error(
      'La conexión con Supabase no es válida.'
    );
  }

  const request = createFetchWithTimeout(
    API_CONFIG.timeout
  );

  return async function getProfile(
    accessToken: string
  ): Promise<unknown> {

    const token = accessToken.trim();

    if (!token) {
      throw new Error(
        'No existe una sesión autenticada.'
      );
    }

    const headers = {
      Accept: 'application/json',
      apikey: API_CONFIG.supabasePublishableKey,
      Authorization: `Bearer ${token}`,
    };

    // Verificar la identidad del usuario autenticado.
    const userUrl = new URL(
      '/auth/v1/user',
      baseUrl
    );

    const userResponse = await request(
      userUrl.toString(),
      {
        method: 'GET',
        redirect: 'error',
        headers,
      }
    );

    if (!userResponse.ok) {
      throw new Error(
        'La sesión no es válida.'
      );
    }

    const user = await userResponse.json();

    if (
      !user ||
      typeof user.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id)
    ) {
      throw new Error(
        'No se pudo verificar la identidad del usuario.'
      );
    }

    // Consultar únicamente el perfil del usuario autenticado.
    const profileUrl = new URL(
      '/rest/v1/profiles',
      baseUrl
    );

    profileUrl.searchParams.set(
      'select',
      [
        'id',
        'full_name',
        'phone',
        'role',
        'is_active',
        'is_superadmin',
        'avatar_path',
        'created_at',
        'updated_at',
      ].join(',')
    );

    profileUrl.searchParams.set(
      'id',
      `eq.${user.id}`
    );

    profileUrl.searchParams.set(
      'limit',
      '1'
    );

    const profileResponse = await request(
      profileUrl.toString(),
      {
        method: 'GET',
        redirect: 'error',
        headers,
      }
    );

    if (profileResponse.status === 401) {
      throw new Error(
        'La sesión no es válida.'
      );
    }

    if (profileResponse.status === 403) {
      throw new Error(
        'El usuario no está autorizado.'
      );
    }

    if (!profileResponse.ok) {
      throw new Error(
        'No se pudo consultar el perfil.'
      );
    }

    const profiles = await profileResponse.json();

    if (
      !Array.isArray(profiles) ||
      profiles.length !== 1
    ) {
      throw new Error(
        'No se encontró un perfil autorizado.'
      );
    }

    const profile = profiles[0];

    if (
      !profile ||
      profile.id !== user.id
    ) {
      throw new Error(
        'El perfil no pertenece al usuario autenticado.'
      );
    }

    if (
      profile.role !== 'operator' ||
      profile.is_active !== true ||
      profile.is_superadmin !== false
    ) {
      throw new Error(
        'La cuenta no está autorizada para utilizar la aplicación móvil.'
      );
    }

    return profile;
  };
}