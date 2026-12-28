#!/usr/bin/env bash
# fishing-dex 로컬 개발 서버 실행
#   bash scripts/dev.sh [port]   (기본 포트 8788)
set -euo pipefail
cd "$(dirname "$0")/.."

find_node() {
  if [ -n "${NODE_BIN:-}" ] && [ -x "$NODE_BIN" ]; then echo "$NODE_BIN"; return 0; fi
  if command -v node >/dev/null 2>&1; then command -v node; return 0; fi
  for c in /workspace/.local/lib/python3.12/site-packages/playwright/driver/node /usr/local/bin/node /usr/bin/node; do
    if [ -x "$c" ]; then echo "$c"; return 0; fi
  done
  return 0
}

find_wrangler() {
  if [ -n "${WRANGLER_BIN:-}" ] && [ -x "$WRANGLER_BIN" ]; then echo "$WRANGLER_BIN"; return 0; fi
  if command -v wrangler >/dev/null 2>&1; then command -v wrangler; return 0; fi
  for c in /workspace/.npm/_npx/*/node_modules/.bin/wrangler; do
    if [ -x "$c" ]; then echo "$c"; return 0; fi
  done
  return 0
}

NODE="$(find_node || true)"
WRANGLER="$(find_wrangler || true)"
if [ -z "$NODE" ]; then echo "node 를 찾지 못했습니다. NODE_BIN 환경변수로 지정해 주세요." >&2; exit 1; fi
if [ -z "$WRANGLER" ]; then echo "wrangler 를 찾지 못했습니다. WRANGLER_BIN 환경변수로 지정해 주세요." >&2; exit 1; fi
export PATH="$(dirname "$WRANGLER"):$(dirname "$NODE"):$PATH"
PORT="${1:-8788}"

if [ ! -f .dev.vars ]; then
  cp .dev.vars.example .dev.vars
  echo "▶ .dev.vars 가 없어 예시 파일을 복사했습니다. ADMIN_PASSWORD / SESSION_SECRET 을 바꿔 주세요."
fi

echo "▶ 로컬 D1 마이그레이션 적용..."
"$WRANGLER" d1 migrations apply fishing-dex-db --local

echo "▶ http://127.0.0.1:${PORT} 에서 실행합니다 (Ctrl+C 종료)"
exec "$WRANGLER" pages dev public --ip 127.0.0.1 --port "$PORT"
