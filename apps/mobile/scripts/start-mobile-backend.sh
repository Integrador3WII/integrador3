#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

PIDS=()

cleanup() {
  trap - EXIT INT TERM

  echo
  echo "Deteniendo backend movil..."

  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done

  for pid in "${PIDS[@]}"; do
    wait "$pid" 2>/dev/null || true
  done

  echo "Backend detenido."
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export SUPABASE_URL="$(node --env-file=.env -p 'process.env.EXPO_PUBLIC_SUPABASE_URL || ""')"

export SUPABASE_ANON_KEY="$(node --env-file=.env -p 'process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ""')"

if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "ERROR: Configuracion incompleta."
  exit 1
fi

SERVICES=(
  profile
  tasks
  qr
  production
  quality
  evidence
  history
  notifications
)

echo "======================================"
echo " TEXTILFLOW MOBILE - BACKEND LOCAL"
echo "======================================"

for i in "${!SERVICES[@]}"; do
  service="${SERVICES[$i]}"
  port=$((8000 + i))

  echo "Iniciando operator-$service en $port"

  deno run \
    --config supabase/functions/deno.json \
    --allow-env \
    --allow-net="127.0.0.1:$port,vqrzvtxvssvajafgoboc.supabase.co:443" \
    "supabase/functions/operator-$service/index.ts" &

  PIDS+=("$!")
done

echo "Iniciando Gateway en 8080"

deno run \
  --allow-net=127.0.0.1:8080,127.0.0.1:8000,127.0.0.1:8001,127.0.0.1:8002,127.0.0.1:8003,127.0.0.1:8004,127.0.0.1:8005,127.0.0.1:8006,127.0.0.1:8007 \
  supabase/local-gateway/index.ts &

PIDS+=("$!")

sleep 3

for pid in "${PIDS[@]}"; do
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "ERROR: Un servicio no pudo iniciarse."
    exit 1
  fi
done

for i in "${!SERVICES[@]}"; do
  port=$((8000 + i))
  method="GET"

  case "${SERVICES[$i]}" in
    production|quality|evidence)
      method="POST"
      ;;
  esac

  status="$(curl -s --max-time 5 \
    -X "$method" \
    -o /dev/null \
    -w '%{http_code}' \
    "http://127.0.0.1:$port/")"

  if [ "$status" != "401" ]; then
    echo "ERROR: Puerto $port devolvio $status"
    exit 1
  fi

  echo "operator-${SERVICES[$i]}: OK"
done

curl -fsS --max-time 5 \
  http://127.0.0.1:8080/health

echo
echo "======================================"
echo " BACKEND LOCAL INICIADO"
echo " Gateway: http://127.0.0.1:8080"
echo " Servicios: 8"
echo " Modo: validacion sin escritura"
echo " Ctrl+C para detener todo"
echo "======================================"

wait -n

echo "Un servicio termino inesperadamente."
exit 1
