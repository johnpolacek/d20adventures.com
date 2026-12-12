#!/bin/bash
# Keep all generated files and the Python environment here. No network
# access after setup. The source and target never share an output path.
set -eu
cd "$(dirname "$0")/.."
mkdir -p work proof
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs thalbern-polish -- bash src/run.sh "$@"
fi
function editable_source() {
  node --import tsx src/edit.mjs
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python src/blender.py
}
case "${1:-build}" in
  setup)
    uv venv --python 3.12 work/env
    uv pip install --python work/env/bin/python -r src/requirements.txt
    ;;
  build)
    shasum -a 256 -c art/original.sha256
    node --import tsx src/extract.mjs
    work/env/bin/python src/model.py
    node src/maps.mjs
    node src/wrap.mjs
    node --import tsx src/export.mjs
    node --import tsx src/verify.mjs
    editable_source
    ;;
  blend) editable_source ;;
  check) bash src/check.sh ;;
  proof)
    node src/view.mjs proof base
    node src/view.mjs proof
    node src/view.mjs proof eyes
    node src/view.mjs proof animate
    node src/view.mjs proof shoot
    node src/view.mjs proof shoot joints
    node src/view.mjs proof shoot sleeve
    node src/view.mjs proof controls ui
    node src/sheets.mjs
    ;;
  *) echo "Use setup, build, blend, check or proof." >&2; exit 2 ;;
esac
