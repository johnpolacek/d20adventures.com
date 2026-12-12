#!/bin/bash
# Deploys the D20 Adventures backend and site to production in order:
#   1. Convex schema & functions
#   2. Website (origin/main) to Vercel
#
# With --assets (pnpm deploy:game:all), first uploads art to S3, skipping unchanged files:
#   - Stage art, trees, backgrounds & update images (pnpm stage:sync)
#   - Finished 3D figures, hero props & library.json (pnpm assets:sync)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

assets=0
for arg in "$@"; do
  case "$arg" in
    --assets) assets=1 ;;
    -h|--help)
      sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown flag: $arg" >&2
      exit 1
      ;;
  esac
done

# Refuse to deploy Convex if convex/ has uncommitted edits (e.g. another session mid-edit).
dirty_convex=$(git status --porcelain -- convex/)
if [ -n "$dirty_convex" ]; then
  echo "Refusing to deploy Convex: uncommitted changes in convex/:" >&2
  echo "$dirty_convex" >&2
  exit 1
fi

git fetch -q origin main
ahead=$(git rev-list --count origin/main..HEAD)
if [ "$ahead" -gt 0 ]; then
  echo "Warning: local branch has $ahead unpushed commit(s); deploy:site deploys origin/main." >&2
fi

if [ "$assets" -eq 1 ]; then
  echo "==> Syncing stage assets to S3..."
  pnpm stage:sync
  echo "==> Syncing 3D asset library to S3..."
  pnpm assets:sync
else
  echo "==> Not uploading art. If any is new or changed, run pnpm deploy:game:all instead."
fi

echo "==> Deploying Convex to production..."
pnpm convex:deploy --yes

echo "==> Deploying site (origin/main) to Vercel production..."
pnpm deploy:site

echo "==> Game deploy complete."
