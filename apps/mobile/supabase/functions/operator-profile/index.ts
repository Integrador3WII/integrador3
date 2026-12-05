/// <reference lib="deno.ns" />

import { handleError, jsonResponse } from "../_shared/http.ts";

import { requireOperator } from "../_shared/operator-auth.ts";

Deno.serve({ hostname: "127.0.0.1", port: 8000 }, async (request: Request) => {
  if (request.method !== "GET") {
    return jsonResponse(
      {
        error: "Método no permitido.",
      },
      405,
      {
        Allow: "GET",
      },
    );
  }

  try {
    const { profile } = await requireOperator(request);

    return jsonResponse(profile);
  } catch (error) {
    return handleError(error);
  }
});
