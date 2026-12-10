#!/bin/bash
# Deploys everything to production in order:
#   1. Stage art, trees, backgrounds & update images to S3 (skips unchanged files)
#   2. Finished 3D figures, hero props & library.json to S3 (skips unchanged files)
#   3. Convex schema & functions to production
#   4. Website (origin/main) to Vercel production
#
# Flags:
#   --bench        Also deploy D20 Bench (Cloudflare Pages)
#   --skip-assets  Skip pnpm assets:sync
#   --skip-stage   Skip pnpm stage:sync
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

bench=0
skip_assets=0
skip_stage=0
for arg in "$@"; do
  case "$arg" in
    --bench) bench=1 ;;
    --skip-assets) skip_assets=1 ;;
    --skip-stage) skip_stage=1 ;;
    -h|--help)
      sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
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

if [ "$skip_stage" -eq 0 ]; then
  echo "==> Syncing stage assets to S3..."
  pnpm stage:sync
fi

if [ "$skip_assets" -eq 0 ]; then
  echo "==> Syncing 3D asset library to S3..."
  pnpm assets:sync
fi

echo "==> Deploying Convex to production..."
pnpm convex:deploy --yes

echo "==> Deploying site (origin/main) to Vercel production..."
pnpm deploy:site

if [ "$bench" -eq 1 ]; then
  echo "==> Deploying D20 Bench to Cloudflare Pages..."
  pnpm bench:deploy
fi

echo "==> Deploy complete."
