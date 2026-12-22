#!/bin/zsh
# Painted pictures in, three packed levels out, registered on the shelf. It took about two minutes on a quiet 8 GB Mac, step by step.
# PERSON_REFS holds front, left, back, face, head-left and head-back as PNGs. PERSON_WORK is any empty folder.
set -e -o pipefail
B=${0:a:h}; REPO=${0:a:h:h:h:h:h}; export PERSON_WORK=${PERSON_WORK:?name a working folder} PERSON_REFS=${PERSON_REFS:?name the folder of pictures}
PY=(uv run -q --no-project --python 3.12 --with-requirements $B/requirements.txt python); BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; cd $REPO
for v in front left back; do [[ -e $PERSON_WORK/$v-n.npy ]] || TILE=724 $PY $B/normals.py $PERSON_REFS/$v.png; done
for v in face head-left; do [[ -e $PERSON_WORK/$v-n.npy ]] || TILE=836 $PY $B/normals.py $PERSON_REFS/$v.png; done
FINE=1.6 $PY $B/solid.py; $PY $B/label.py
$BLENDER -b -P $B/lighten.py | rg "level|Error"
$PY $B/bake.py; $PY $B/rig.py
pnpm exec tsx $B/moves.ts $PERSON_WORK/raw ${OUT:-${B:h}} | rg -v prune
[[ -n $OUT ]] || $PY $B/shelf.py
