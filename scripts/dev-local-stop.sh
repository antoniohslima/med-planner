#!/usr/bin/env bash
#
# Tear down the local environment started by scripts/dev-local.sh:
# stops the Supabase stack and the Colima Docker VM. Data is preserved
# (`npm run local:up` brings it back with the same database).
set -uo pipefail
cd "$(dirname "$0")/.."

[ -d /opt/homebrew/bin ] && export PATH="/opt/homebrew/bin:$PATH"
supa() { if command -v supabase >/dev/null 2>&1; then supabase "$@"; else npx --yes supabase@latest "$@"; fi; }

echo "▶ stopping Supabase local…"
supa stop || true
echo "▶ stopping Colima…"
colima stop || true
echo "✓ local stack stopped (data preserved)."
