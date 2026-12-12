#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p work proof
if [ -e Thalbern.blend ]; then
  cp Thalbern.blend work/previous.blend
fi
work/env/bin/python src/build.py "$@"
node src/maps.mjs "$@"
/Applications/Blender.app/Contents/MacOS/Blender -b -t 3 --factory-startup --python-exit-code 1 -P src/blender.py -P src/islands.py >work/blender.log 2>&1 || { tail -30 work/blender.log; exit 1; }
node --import tsx src/export.mjs "$@"
