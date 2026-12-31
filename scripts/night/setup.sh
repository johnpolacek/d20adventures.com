#!/bin/sh
# Makes a fresh night worktree able to run the checks. Run it from the worktree. It copies no secrets.
set -eu
root="$(git worktree list --porcelain | sed -n 's/^worktree //p' | head -1)"
[ "$(git rev-parse --show-toplevel)" != "$root" ] || { echo "ERROR: run this from a worktree, not the main checkout" >&2; exit 1; }
pnpm install --frozen-lockfile --ignore-scripts --prefer-offline
[ -d convex/_generated ] || cp -R "$root/convex/_generated" convex/_generated
pnpm --filter @d20/desktop prepare:runtime
