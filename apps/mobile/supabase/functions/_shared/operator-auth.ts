/// <reference lib="deno.ns" />

import { createClient } from "@supabase/supabase-js";

import { HttpError } from "./http.ts";

export async function requireOperator(
  request: Request,
) {
  const authorization = request.headers.get("Authorization") ?? "";

  const match = authorization.match(
    /^Bearer\s+(\S+)$/i,
  );

  if (!match) {
    throw new HttpError(
      401,
      "Se requiere una sesión autenticada.",
    );
  }

  const token = match[1];

  const supabaseUrl = Deno.env.get("SUPABASE_URL");

  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !supabaseKey) {
    throw new HttpError(
      500,
      "Servicio no configurado.",
    );
  }

  const supabase = createClient(
    supabaseUrl,
    supabaseKey,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    throw new HttpError(
      401,
      "La sesión no es válida.",
    );
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(`
        id,
        full_name,
        phone,
        avatar_path,
        role,
        is_active,
        is_superadmin,
        created_at,
        updated_at
      `)
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw new HttpError(
      500,
      "No se pudo consultar el perfil.",
    );
  }

  if (
    !profile ||
    profile.id !== user.id ||
    profile.role !== "operator" ||
    profile.is_active !== true ||
    profile.is_superadmin !== false
  ) {
    throw new HttpError(
      403,
      "El usuario no está autorizado como operador.",
    );
  }

  return {
    user,
    profile,
    supabase,
  };
}
