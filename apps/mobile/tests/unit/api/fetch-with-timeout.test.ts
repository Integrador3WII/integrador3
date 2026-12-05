import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
  afterEach,
} from '@jest/globals';

import {
  createFetchWithTimeout,
  RequestTimeoutError,
} from '../../../src/api/fetch-with-timeout';

const URL = 'https://example.com/test';

function createResponse(
  status = 200
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
  } as Response;
}

function createPendingFetch() {
  return jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {

        const signal = init?.signal;

        const abort = () => {
          const error = new Error(
            'Solicitud cancelada'
          );

          error.name = 'AbortError';

          reject(error);
        };

        if (signal?.aborted) {
          abort();
          return;
        }

        signal?.addEventListener(
          'abort',
          abort,
          { once: true }
        );
      })
  );
}

describe('Control de tiempo límite HTTP', () => {

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('NET-01: devuelve una respuesta correcta', async () => {

    const response = createResponse();

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(response);

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    await expect(
      request(URL)
    ).resolves.toBe(response);

  });

  test('NET-02: cancela al superar el tiempo límite', async () => {

    const mockFetch = createPendingFetch();

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    const result = request(URL);

    const assertion = expect(result)
      .rejects.toBeInstanceOf(
        RequestTimeoutError
      );

    await jest.advanceTimersByTimeAsync(15000);

    await assertion;

  });

  test('NET-03: conserva errores de red', async () => {

    const error = new Error(
      'Sin conexión a Internet'
    );

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockRejectedValue(error);

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    await expect(
      request(URL)
    ).rejects.toBe(error);

  });

  test('NET-04: conserva respuestas HTTP 401', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(createResponse(401));

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    const result = await request(URL);

    expect(result.status).toBe(401);

  });

  test('NET-05: conserva respuestas HTTP 500', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(createResponse(500));

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    const result = await request(URL);

    expect(result.status).toBe(500);

  });

  test('NET-06: conserva método y cuerpo HTTP', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(createResponse());

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    await request(URL, {
      method: 'POST',
      body: '{"test":true}',
    });

    expect(mockFetch).toHaveBeenCalledWith(
      URL,
      expect.objectContaining({
        method: 'POST',
        body: '{"test":true}',
      })
    );

  });

  test('NET-07: conserva encabezados HTTP', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(createResponse());

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    const headers = {
      'Content-Type': 'application/json',
    };

    await request(URL, { headers });

    expect(mockFetch).toHaveBeenCalledWith(
      URL,
      expect.objectContaining({ headers })
    );

  });

  test('NET-08: admite cancelación externa', async () => {

    const controller = new AbortController();

    const request = createFetchWithTimeout(
      15000,
      createPendingFetch()
    );

    const result = request(URL, {
      signal: controller.signal,
    });

    const assertion = expect(result)
      .rejects.toMatchObject({
        name: 'AbortError',
      });

    controller.abort();

    await assertion;

  });

  test('NET-09: limpia el temporizador al responder', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockResolvedValue(createResponse());

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    await request(URL);

    expect(jest.getTimerCount()).toBe(0);

  });

  test('NET-10: limpia el temporizador ante errores', async () => {

    const mockFetch = jest.fn<
    (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>
  >()
      .mockRejectedValue(new Error('Error de red'));

    const request = createFetchWithTimeout(
      15000,
      mockFetch
    );

    await expect(
      request(URL)
    ).rejects.toThrow('Error de red');

    expect(jest.getTimerCount()).toBe(0);

  });

  test('NET-11: rechaza un tiempo límite de cero', () => {

    expect(() =>
      createFetchWithTimeout(0)
    ).toThrow();

  });

  test('NET-12: rechaza tiempos negativos', () => {

    expect(() =>
      createFetchWithTimeout(-100)
    ).toThrow();

  });

  test('NET-13: rechaza tiempos no numéricos', () => {

    expect(() =>
      createFetchWithTimeout(NaN)
    ).toThrow();

  });

  test('NET-14: rechaza un tiempo infinito', () => {

    expect(() =>
      createFetchWithTimeout(Infinity)
    ).toThrow();

  });

  test('NET-15: reconoce una señal previamente cancelada', async () => {

    const controller = new AbortController();

    controller.abort();

    const request = createFetchWithTimeout(
      15000,
      createPendingFetch()
    );

    await expect(
      request(URL, {
        signal: controller.signal,
      })
    ).rejects.toMatchObject({
      name: 'AbortError',
    });

  });

});
