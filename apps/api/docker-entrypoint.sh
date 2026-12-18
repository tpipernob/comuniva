#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS_ON_START:-false}" = "true" ]; then
  ./node_modules/.bin/prisma migrate deploy
fi

exec node dist/main.js
