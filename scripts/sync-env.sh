#!/usr/bin/env bash
# Add a Vercel env var to Production + Preview + Development at once.
#
# Usage:
#   ./scripts/sync-env.sh NAME "value"
#   ./scripts/sync-env.sh NAME "value" --sensitive
#
# Requires: vercel CLI logged in, repo linked.

set -euo pipefail

NAME="${1:-}"
VALUE="${2:-}"
SENSITIVE_FLAG=""

if [ "${3:-}" = "--sensitive" ]; then
  SENSITIVE_FLAG="--sensitive"
fi

if [ -z "$NAME" ] || [ -z "$VALUE" ]; then
  echo "Usage: $0 NAME VALUE [--sensitive]" >&2
  exit 1
fi

for ENV in production preview development; do
  echo "→ $NAME → $ENV"
  vercel env rm "$NAME" "$ENV" --yes 2>/dev/null || true
  vercel env add "$NAME" "$ENV" --value "$VALUE" $SENSITIVE_FLAG --yes
done

echo
echo "✓ $NAME synced across all environments"
vercel env ls | grep -E "^\s+$NAME\s" || true
