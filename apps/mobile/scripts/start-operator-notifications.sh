#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

export SUPABASE_URL="$(node --env-file=.env -p 'process.env.EXPO_PUBLIC_SUPABASE_URL || ""')"

export SUPABASE_ANON_KEY="$(node --env-file=.env -p 'process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ""')"

if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "ERROR: Configuracion incompleta."
  exit 1
fi

echo "===== BACKEND MOVIL TEXTILFLOW ====="
echo "Servicio: operator-notifications"
echo "Puerto: 8007"
echo "Modo: consulta y validacion sin escritura"

deno run \
  --config supabase/functions/deno.json \
  --allow-env \
  --allow-net=127.0.0.1:8007,vqrzvtxvssvajafgoboc.supabase.co:443 \
  supabase/functions/operator-notifications/index.ts
