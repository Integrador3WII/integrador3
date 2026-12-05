export class RequestTimeoutError extends Error {
  readonly code = 'REQUEST_TIMEOUT';

  constructor() {
    super('Se agotó el tiempo de conexión.');
    this.name = 'RequestTimeoutError';
  }
}

export function createFetchWithTimeout(
  timeoutMs: number,
  fetchImplementation: typeof fetch = fetch
): typeof fetch {

  if (
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  ) {
    throw new Error(
      'El tiempo límite debe ser mayor que cero.'
    );
  }

  return async (input, init) => {

    const controller = new AbortController();

    const externalSignal =
      init?.signal ??
      (
        typeof Request !== 'undefined' &&
        input instanceof Request
          ? input.signal
          : undefined
      );

    let timedOut = false;

    const abortRequest = () => {
      controller.abort();
    };

    if (externalSignal?.aborted) {
      controller.abort();
    } else {
      externalSignal?.addEventListener(
        'abort',
        abortRequest,
        { once: true }
      );
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {

      return await fetchImplementation(input, {
        ...init,
        signal: controller.signal,
      });

    } catch (error) {

      if (timedOut) {
        throw new RequestTimeoutError();
      }

      throw error;

    } finally {

      clearTimeout(timer);

      externalSignal?.removeEventListener(
        'abort',
        abortRequest
      );

    }
  };
}
