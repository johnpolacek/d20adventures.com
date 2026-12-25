#!/bin/zsh
# Painted pictures in, a figure on the shelf out. The steps and what each number means are in README.md beside this.
#   make.sh <id> [from]     from: normals, solid (the default once the slopes are read), bake, rig or pack
# PERSON_REFS holds the pictures as PNGs, by default ~/Desktop/d20-asset-library/<id>/refs. PERSON_WORK is any folder to work in.
#   make.sh <id> who|apart <out.png> <row> <scale> <turns>    looks at what was built: which picture painted each place, or the paint and the shape apart
# OUT names another folder for the three levels, so nothing on the shelf is touched.
# The slopes and the bake fill the memory, so each waits its turn on scripts/heavy-lock.mjs. The rest of two builds can run side by side.
set -e -o pipefail
B=${0:a:h}; REPO=${0:a:h:h:h:h}; ID=${1:?name a figure}; FROM=${2:-normals}; FIGURE=$REPO/asset-library/characters/$ID
export PERSON=$FIGURE/build/person.json PERSON_REFS=${PERSON_REFS:-$HOME/Desktop/d20-asset-library/$ID/refs} PERSON_WORK=${PERSON_WORK:?name a working folder} FINE=${FINE:-1.6}
PY=(uv run -q --no-project --python 3.12 --with-requirements $B/requirements.txt python); BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
if [[ $FROM == who ]]; then WHO="$3 $4 $5 $6" $PY $B/bake.py | tail -1; exit; fi
if [[ $FROM == apart ]]; then $PY $B/view.py apart $3 $4 $5 $6 $7; exit; fi
STEPS=(normals solid bake rig pack); at=${STEPS[(Ie)$FROM]}; (( at )) || { print "no step called $FROM"; exit 1 }
mkdir -p $PERSON_WORK; cd $REPO
HOLD=(node $REPO/scripts/heavy-lock.mjs "extras $ID" --)
if (( at <= 1 )); then
  for v in front left back right; do [[ ! -e $PERSON_REFS/$v.png || -e $PERSON_WORK/$v-n.npy ]] || TILE=724 $HOLD $PY $B/normals.py $PERSON_REFS/$v.png; done
  for v in face head-left head-back head-right; do [[ ! -e $PERSON_REFS/$v.png || -e $PERSON_WORK/$v-n.npy ]] || TILE=836 $HOLD $PY $B/normals.py $PERSON_REFS/$v.png; done
fi
if (( at <= 2 )); then
  if rg -q "\"real\": (true|\{)" $PERSON; then $PY $B/skull.py; fi
  $PY $B/solid.py
  $PY $B/check.py $PERSON_WORK/check.png || print "look at $PERSON_WORK/check.png before going on"
  $PY $B/label.py; $BLENDER -b -P $B/lighten.py | rg "level|Error"
fi
if (( at <= 3 )); then $HOLD $PY $B/bake.py; fi
if (( at <= 4 )); then $PY $B/rig.py; $PY $B/view.py $PERSON_WORK/view; fi
pnpm exec tsx $B/moves.ts $PERSON_WORK/raw ${OUT:-$FIGURE} | rg -v prune
[[ -n $OUT ]] || $PY $B/shelf.py $FIGURE
