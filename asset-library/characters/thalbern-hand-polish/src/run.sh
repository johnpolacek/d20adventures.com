#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p work proof
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs thalbern-hand-polish -- bash src/run.sh "$@"
fi
envdir="${TMPDIR:-/tmp}/d20-hand-env"
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
case "${1:-build}" in
  setup)
    uv venv --python 3.12 "$envdir"
    uv pip install --python "$envdir/bin/python" numpy==2.5.5 scipy==1.18.1 pillow==13.0.0 xatlas==0.0.11 ;;
  build|shape)
    shasum -a 256 -c src/source.sha256
    node --import tsx src/build.mjs "$envdir/bin/python" "${1:-build}" ;;
  check)
    private=$(mktemp -d)
    trap 'rm -rf "$private"' EXIT
    HOME="$private" BLENDER_USER_EXTENSIONS="$private/extensions" /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python src/check.py ;;
  verify) node --import tsx src/verify.mjs ;;
  web) node --import tsx src/web-check.mjs ;;
  proof) bash src/run.sh shape && node src/view.mjs && node src/blind.mjs ;;
  *) exit 2 ;;
esac
