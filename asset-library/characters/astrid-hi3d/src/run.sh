#!/bin/bash
# Astrid's hands, by the pass made for Lyra's, on the copies in work/.
set -eu
cd "$(dirname "$0")/.."
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs astrid-hands -- bash src/run.sh "$@"
fi
node --import tsx ../lyra-scholar/src/build.mjs
