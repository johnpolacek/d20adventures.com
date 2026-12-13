#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p work
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs owlbear-polish -- bash src/run.sh "$@"
fi
shasum -a 256 -c art/original.sha256
if [[ ! -x work/env/bin/python ]]; then
  uv venv --python 3.12 work/env
  uv pip install --python work/env/bin/python numpy==2.5.5 scipy==1.18.1
fi
PYTHON=work/env/bin/python node --import tsx src/build.mjs
node --import tsx src/verify.mjs
