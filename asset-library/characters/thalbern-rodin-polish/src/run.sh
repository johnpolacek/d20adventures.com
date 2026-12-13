#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p work proof
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs thalbern-rodin-polish -- bash src/run.sh "$@"
fi
shared=../thalbern-hi3d-polish/src
function local_blender() {
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 "$@"
}
function editable_source() {
  node --import tsx "$shared/edit.mjs"
  local_blender --python src/blender.py
}
case "${1:-build}" in
  setup)
    uv venv --python 3.12 work/env
    uv pip install --python work/env/bin/python -r "$shared/requirements.txt"
    ;;
  build)
    shasum -a 256 -c src/base.sha256
    bash src/base.sh
    node --import tsx src/extract.mjs
    work/env/bin/python src/sculpt.py
    local_blender --python src/relax.py --python src/shade.py
    work/env/bin/python src/drape.py
    node src/maps.mjs
    node "$shared/wrap.mjs"
    node src/temples.mjs
    node --import tsx src/export.mjs
    node --import tsx src/manifest.mjs
    node --import tsx src/verify.mjs
    editable_source
    ;;
  blend) editable_source ;;
  check)
    node --import tsx src/verify.mjs
    work/env/bin/python ../../../.agents/skills/build-rigged-game-assets/scripts/validate_asset_manifest.py manifest.json --root ../../..
    bash src/check.sh
    ;;
  proof)
    bash src/review.sh
    ;;
  *) echo "Use setup, build, blend, check or proof." >&2; exit 2 ;;
esac
