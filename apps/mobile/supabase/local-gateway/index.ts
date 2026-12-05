/// <reference lib="deno.ns" />

const SERVICES: Record<string, number> = {
  "operator-profile": 8000,
  "operator-tasks": 8001,
  "operator-qr": 8002,
  "operator-production": 8003,
  "operator-quality": 8004,
  "operator-evidence": 8005,
  "operator-history": 8006,
  "operator-notifications": 8007,
};

const ALLOWED_ORIGINS = new Set([
  "http://localhost:8081",
  "http://127.0.0.1:8081",
]);

function json(
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function handleRequest(
  request: Request,
): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/health") {
    if (request.method !== "GET") {
      return json({
        error: "Metodo no permitido.",
      }, 405);
    }

    return json({
      service: "textilflow-mobile-gateway",
      status: "running",
      mode: "local_validation",
      persistenceEnabled: false,
      services: Object.keys(SERVICES),
    });
  }

  const match = url.pathname.match(
    /^\/api\/(operator-[a-z]+)\/?$/,
  );

  if (
    !match ||
    !Object.hasOwn(SERVICES, match[1])
  ) {
    return json({
      error: "Servicio no disponible.",
    }, 404);
  }

  const port = SERVICES[match[1]];

  const target = new URL(
    `http://127.0.0.1:${port}/`,
  );

  target.search = url.search;

  const headers = new Headers();

  for (
    const name of [
      "Authorization",
      "Content-Type",
      "Accept",
    ]
  ) {
    const value = request.headers.get(name);

    if (value !== null) {
      headers.set(name, value);
    }
  }

  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" ||
          request.method === "HEAD"
        ? undefined
        : request.body,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });

    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    for (
      const name of [
        "Content-Type",
        "Allow",
      ]
    ) {
      const value = response.headers.get(name);

      if (value !== null) {
        responseHeaders.set(name, value);
      }
    }

    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      ["TimeoutError", "AbortError"].includes(
        error.name,
      )
    ) {
      return json({
        error: "Tiempo de espera agotado.",
      }, 504);
    }

    return json({
      error: "Servicio temporalmente no disponible.",
    }, 502);
  }
}

Deno.serve(
  {
    hostname: "127.0.0.1",
    port: 8080,
  },
  async (request: Request) => {
    const origin = request.headers.get("Origin");

    if (
      origin &&
      !ALLOWED_ORIGINS.has(origin)
    ) {
      return json({
        error: "Origen no autorizado.",
      }, 403);
    }

    const corsHeaders = new Headers({
      "Vary": "Origin",
    });

    if (origin) {
      corsHeaders.set(
        "Access-Control-Allow-Origin",
        origin,
      );

      corsHeaders.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PATCH, OPTIONS",
      );

      corsHeaders.set(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type, Accept",
      );

      corsHeaders.set(
        "Access-Control-Max-Age",
        "600",
      );
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    const response = await handleRequest(request);

    const headers = new Headers(response.headers);

    corsHeaders.forEach((value, name) => {
      headers.set(name, value);
    });

    return new Response(response.body, {
      status: response.status,
      headers,
    });
  },
);
