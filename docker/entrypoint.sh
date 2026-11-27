#!/bin/sh
# UNMUTE container startup:
#   1. push the Drizzle schema (idempotent — no migration files needed)
#   2. seed demo content if the database is empty (skips silently otherwise)
#   3. start the production server
set -e

echo "▸ UNMUTE entrypoint"

if [ -z "$DATABASE_URL" ]; then
  echo "✗ DATABASE_URL is not set. docker-compose provides it automatically;" >&2
  echo "  if running the image directly, set DATABASE_URL first." >&2
  exit 1
fi

echo "▸ Applying database schema (drizzle-kit push)…"
node_modules/.bin/drizzle-kit push \
  --dialect postgresql \
  --schema ./src/db/schema.ts \
  --url "$DATABASE_URL"

echo "▸ Seeding sample content (skips if data already present)…"
node scripts/seed.js || echo "⚠ seed failed — continuing with an empty database"

echo "▸ Starting UNMUTE on port 3000 (voice service enabled: $( [ -n "$WISPR_API_KEY" ] && echo yes || echo no ))…"
exec node_modules/.bin/next start -p 3000
