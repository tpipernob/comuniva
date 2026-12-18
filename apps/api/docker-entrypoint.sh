#!/bin/sh
set -e

echo "[comuniva-api] Starting API server (PORT=${PORT:-3000}, RUN_MIGRATIONS_ON_START=${RUN_MIGRATIONS_ON_START:-false})..."

if [ "${RUN_MIGRATIONS_ON_START:-false}" = "true" ]; then
  ./node_modules/.bin/prisma migrate deploy
fi

exec node dist/main.js
