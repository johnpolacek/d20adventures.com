#!/bin/zsh
# The Covenant's two men in one go, once their pictures and slopes are read.   PERSON_WORK=<folder> make.sh <id> [from]   from: solid, light, bake or rig
# It is pipeline/extras/make.sh with this folder's own steps between: fit.py sets the skull, edge.py evens the hood, eyes.py lights the eyes, beside.py hangs the cloth,
# and finish.ts dyes it.
# OUT names another folder for the levels, so nothing on the shelf is touched.
set -e -o pipefail
O=${0:a:h}; REPO=${0:a:h:h:h:h:h}; X=$REPO/asset-library/pipeline/extras; ID=${1:?name a figure}; FROM=${2:-solid}; FIGURE=$REPO/asset-library/characters/$ID
export PERSON=$FIGURE/build/person.json PERSON_REFS=${PERSON_REFS:-$HOME/Desktop/d20-asset-library/$ID/refs} PERSON_WORK=${PERSON_WORK:?name a working folder} FINE=${FINE:-1.35} KEEP=${KEEP:-46000,30000,5200}
PY=(uv run -q --no-project --python 3.12 --with-requirements $X/requirements.txt python); BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
cd $REPO
if [[ $FROM == solid ]]; then
  $PY $O/fit.py; $PY $X/solid.py
  $PY $X/check.py $PERSON_WORK/check.png || print "look at $PERSON_WORK/check.png before going on"
  $PY $X/label.py
fi
if [[ $FROM == solid || $FROM == light ]]; then
  $BLENDER -b -P $X/lighten.py | rg "level|Error"; $PY $O/edge.py
fi
if [[ $FROM != rig ]]; then $PY $X/bake.py; $PY $O/eyes.py; fi
$PY $O/beside.py; pnpm exec tsx $O/finish.ts
pnpm exec tsx $X/moves.ts $PERSON_WORK/raw ${OUT:-$FIGURE} | rg -v prune
[[ -n $OUT ]] || $PY $X/shelf.py $FIGURE
