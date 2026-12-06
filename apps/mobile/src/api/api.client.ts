import { isAllowedBackendUrl } from '../config/backend-url.validator';

import { API_CONFIG } from '../config/api.config';

export type ApiMethod =
  | 'GET'
  | 'POST'
  | 'PATCH'
  | 'PUT'
  | 'DELETE';

export type ApiRequestOptions = {
  method?: ApiMethod;
  accessToken: string;
  body?: unknown;

  binaryBody?: ArrayBuffer;

  binaryContentType?: 'image/jpeg' | 'image/png';
  idempotencyKey?: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function resolveEndpoint(endpoint: string): URL {
  if (!API_CONFIG.backendUrl) {
    throw new ApiError(
      'Esta operación requiere el servidor de calidad y evidencias configurado.',
      0,
      'INVALID_CONFIGURATION'
    );
  }
  let base: URL;
  try {
    base = new URL(API_CONFIG.backendUrl.replace(/\/+$/, '') + '/');
  } catch {
    throw new ApiError(
      'La URL del servidor de operaciones no es válida.',
      0,
      'INVALID_CONFIGURATION'
    );
  }

  if (
    !isAllowedBackendUrl(base) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new ApiError(
      'Configuración del servidor no válida.',
      0,
      'INVALID_CONFIGURATION'
    );
  }

  if (
    !endpoint.trim() ||
    endpoint.startsWith('/') ||
    endpoint.includes('\\') ||
    endpoint.includes('..') ||
    endpoint.includes('%')
  ) {
    throw new ApiError(
      'Ruta de API no válida.',
      0,
      'INVALID_ENDPOINT'
    );
  }

  const target = new URL(endpoint, base);

  if (
    target.origin !== base.origin ||
    !target.pathname.startsWith(base.pathname) ||
    target.username ||
    target.password ||
    target.hash
  ) {
    throw new ApiError(
      'Destino de API no autorizado.',
      0,
      'INVALID_ENDPOINT'
    );
  }

  return target;
}

function getErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return 'La solicitud contiene datos inválidos.';
    case 401:
      return 'Tu sesión ha expirado.';
    case 403:
      return 'No tienes autorización para esta operación.';
    case 404:
      return 'El recurso solicitado no está disponible.';
    case 409:
      return 'La operación presenta un conflicto.';
    case 413:
      return 'El archivo supera el tamaño permitido.';
    case 422:
      return 'No se pudieron validar los datos.';
    case 429:
      return 'Demasiadas solicitudes. Intenta nuevamente.';
    default:
      return 'No se pudo completar la operación.';
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions
): Promise<T> {
  if (API_CONFIG.mode !== 'api') {
    throw new ApiError(
      'La conexión de producción todavía no está habilitada.',
      0,
      'API_MODE_DISABLED'
    );
  }

  const token = options.accessToken.trim();

  if (!token) {
    throw new ApiError(
      'Debes iniciar sesión.',
      401,
      'SESSION_REQUIRED'
    );
  }

  const url = resolveEndpoint(endpoint);

  const method = options.method ?? 'GET';

  if (options.binaryBody !== undefined) {
    if (
      method !== 'POST' ||
      options.body !== undefined ||
      (
        options.binaryContentType !== 'image/jpeg' &&
        options.binaryContentType !== 'image/png'
      )
    ) {
      throw new ApiError(
        'Solicitud binaria inválida.',
        0,
        'INVALID_BINARY_REQUEST'
      );
    }

    if (
      options.binaryBody.byteLength === 0 ||
      options.binaryBody.byteLength > 5 * 1024 * 1024
    ) {
      throw new ApiError(
        'Tamaño de archivo inválido.',
        0,
        'INVALID_FILE_SIZE'
      );
    }
  }

  if (
    method === 'GET' &&
    options.body !== undefined
  ) {
    throw new ApiError(
      'Una consulta GET no admite cuerpo.',
      0,
      'INVALID_REQUEST'
    );
  }

  const controller = new AbortController();

  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_CONFIG.timeout);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    };

    if (
      options.binaryBody !== undefined &&
      options.binaryContentType
    ) {
      headers['Content-Type'] =
        options.binaryContentType;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (options.idempotencyKey) {
      headers['Idempotency-Key'] =
        options.idempotencyKey;
    }

    const response = await fetch(url.toString(), {
      method,
      headers,
      signal: controller.signal,
      redirect: 'error',
      body:
        options.binaryBody !== undefined
          ? options.binaryBody
          : options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
    });

    if (!response.ok) {
      throw new ApiError(
        getErrorMessage(response.status),
        response.status,
        `HTTP_${response.status}`
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    try {
      return (await response.json()) as T;
    } catch {
      if (timedOut) {
        throw new ApiError(
          'El servidor tardó demasiado en responder.',
          0,
          'TIMEOUT'
        );
      }

      throw new ApiError(
        'El servidor devolvió una respuesta inválida.',
        response.status,
        'INVALID_RESPONSE'
      );
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (timedOut) {
      throw new ApiError(
        'El servidor tardó demasiado en responder.',
        0,
        'TIMEOUT'
      );
    }

    throw new ApiError(
      'No se pudo conectar con el servidor.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }
}
