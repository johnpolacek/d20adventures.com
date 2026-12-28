#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs lyra-hands -- bash src/run.sh "$@"
fi
(cd work && shasum -a 256 -c ../src/source.sha256)
node --import tsx src/build.mjs
