export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(
    JSON.stringify(body),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...extraHeaders,
      },
    },
  );
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function handleError(
  error: unknown,
): Response {
  if (error instanceof HttpError) {
    return jsonResponse(
      { error: error.message },
      error.status,
    );
  }

  return jsonResponse(
    { error: "Error interno del servidor." },
    500,
  );
}
