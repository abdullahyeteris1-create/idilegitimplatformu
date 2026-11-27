#!/usr/bin/env bash
set -euo pipefail

image="${1:-idil/zihin-arenasi:local}"
dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
scratch="$(mktemp -d)"
prefix="idil-arena-smoke-$(basename "$scratch" | tr -cd '[:alnum:]')"
fixture="$prefix-fixture"
arena="$prefix-arena"
volume="$prefix-results"

cleanup() {
  docker rm -fv "$arena" "$fixture" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -f "$scratch/arena.env"
  rmdir "$scratch"
}
trap cleanup EXIT

umask 077
{
  printf '%s\n' 'ARENA_APP_URL=http://127.0.0.1:3218' 'ARENA_LISTEN_HOST=127.0.0.1' 'ARENA_ENABLE_ANONYMOUS=1'
  printf 'ARENA_SERVICE_SECRET=%s\n' "$(openssl rand -hex 32)"
  printf 'ARENA_TICKET_SECRET=%s\n' "$(openssl rand -hex 32)"
} > "$scratch/arena.env"
docker volume create "$volume" >/dev/null
docker run -d --name "$fixture" --network none --cpus 0.5 --memory 192m --pids-limit 96 \
  --mount "type=bind,src=$dir/arena-smoke.mjs,dst=/app/arena-smoke.mjs,readonly" \
  --env-file "$scratch/arena.env" "$image" node /app/arena-smoke.mjs fixture >/dev/null
start_arena() {
  docker run -d --name "$arena" --network "container:$fixture" --init --cpus 1 --memory 256m --pids-limit 128 \
    --read-only --tmpfs /tmp:rw,size=16m,mode=1777 --cap-drop ALL --security-opt no-new-privileges \
    --mount "source=$volume,target=/var/lib/zihin-arenasi" --env-file "$scratch/arena.env" "$image" >/dev/null
}
start_arena
docker exec "$fixture" node /app/arena-smoke.mjs first
docker rm -fv "$arena" >/dev/null
start_arena
docker exec "$fixture" node /app/arena-smoke.mjs second
