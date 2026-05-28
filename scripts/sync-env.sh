#!/usr/bin/env bash
# Add a Vercel env var to Production + Preview (all branches) + Development at once.
#
# Usage:
#   ./scripts/sync-env.sh NAME "value"
#   ./scripts/sync-env.sh NAME "value" --sensitive
#
# Notes:
# - Preview is applied to ALL preview branches.
# - Existing values are removed first so the new value wins.
# - Requires: vercel CLI logged in, repo linked.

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

remove_silent() {
  local env="$1"
  vercel env rm "$NAME" "$env" --yes >/dev/null 2>&1 || true
}

add_env() {
  local env="$1"
  remove_silent "$env"
  echo "→ $NAME → $env"
  # Vercel rejects --sensitive on Development; drop it for that target.
  local flag="$SENSITIVE_FLAG"
  if [ "$env" = "development" ]; then
    flag=""
  fi
  vercel env add "$NAME" "$env" --value "$VALUE" $flag --yes >/dev/null
}

# Production + Development are straightforward.
add_env production
add_env development

# Preview needs a git branch arg in non-interactive mode. The Vercel UI option
# "Add to all Preview branches" maps to printing the branch token "preview" with
# no extra arg through the API — the CLI requires a piped selection. Use the
# REST API directly so the script stays one shot.
TOKEN_FILE="${HOME}/.local/share/com.vercel.cli/auth.json"
[ -f "$TOKEN_FILE" ] || TOKEN_FILE="${HOME}/Library/Application Support/com.vercel.cli/auth.json"

PROJECT_ID="$(jq -r .projectId .vercel/project.json)"
TEAM_ID="$(jq -r .orgId .vercel/project.json)"
TOKEN="$(jq -r .token "$TOKEN_FILE" 2>/dev/null || true)"

if [ -n "$TOKEN" ] && [ -n "$PROJECT_ID" ] && [ -n "$TEAM_ID" ]; then
  echo "→ $NAME → preview (via API)"
  # Remove any existing preview value to avoid duplicate-key errors.
  EXISTING_ID="$(curl -s -H "Authorization: Bearer $TOKEN" \
    "https://api.vercel.com/v9/projects/$PROJECT_ID/env?teamId=$TEAM_ID" \
    | jq -r --arg n "$NAME" '.envs[] | select(.key==$n and (.target|index("preview"))) | .id' | head -n1)"
  if [ -n "$EXISTING_ID" ]; then
    curl -s -X DELETE -H "Authorization: Bearer $TOKEN" \
      "https://api.vercel.com/v9/projects/$PROJECT_ID/env/$EXISTING_ID?teamId=$TEAM_ID" >/dev/null
  fi
  TYPE="encrypted"
  if [ -n "$SENSITIVE_FLAG" ]; then
    TYPE="sensitive"
  fi
  curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    "https://api.vercel.com/v10/projects/$PROJECT_ID/env?teamId=$TEAM_ID" \
    -d "{\"key\":\"$NAME\",\"value\":$(jq -Rsa . <<<"$VALUE"),\"type\":\"$TYPE\",\"target\":[\"preview\"]}" >/dev/null
else
  echo "⚠ Preview skipped — could not locate Vercel auth token. Add manually:" >&2
  echo "  vercel env add $NAME preview master --value '$VALUE' $SENSITIVE_FLAG --yes" >&2
fi

echo
echo "✓ $NAME synced"
vercel env ls | grep -E "^\s+$NAME\s" || true
