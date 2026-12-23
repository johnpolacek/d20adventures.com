#!/bin/zsh
# Builds a person with the scripts of a commit and with the scripts as they are now, from the same pictures, and says what changed.
#   PERSON_REFS=<pictures> same.sh <id> [commit]     HEAD if no commit is named. Four to six minutes, one at a time.
set -e -o pipefail
B=${0:a:h}; REPO=${0:a:h:h:h:h}; ID=${1:?name a figure}; AT=${2:-HEAD}; T=$(mktemp -d); trap 'rm -rf $T' EXIT
export PERSON=$REPO/asset-library/characters/$ID/build/person.json PERSON_REFS=${PERSON_REFS:-$HOME/Desktop/d20-asset-library/$ID/refs}
export FINE=1.6 SIZE=${SIZE:-2048,1024,512}
PY=(uv run -q --no-project --python 3.12 --with-requirements $B/requirements.txt python); BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
cd $REPO; mkdir $T/old $T/new; git archive $AT asset-library/pipeline | tar -x -C $T
for k in old new; do
  D=$B; [[ $k == old ]] && D=$T/asset-library/pipeline/extras
  export PERSON_WORK=$T/$k
  if [[ $k == old ]]; then
    for v in front left back right; do [[ ! -e $PERSON_REFS/$v.png ]] || TILE=724 $PY $D/normals.py $PERSON_REFS/$v.png; done
    for v in face head-left head-back head-right; do [[ ! -e $PERSON_REFS/$v.png ]] || TILE=836 $PY $D/normals.py $PERSON_REFS/$v.png; done
  else cp $T/old/*-n.npy $T/new/; fi
  if rg -q "\"real\": (true|\{)" $PERSON; then $PY $D/skull.py; fi
  $PY $D/solid.py; $PY $D/label.py; $BLENDER -b -P $D/lighten.py; $PY $D/bake.py
done > $T/log.txt 2>&1 || { tail -20 $T/log.txt; exit 1 }
bad=0; for f in solid.ply {col,nrm,rm}{0,1,2}.png; do cmp -s $T/old/$f $T/new/$f && print "same     $f" || { print "CHANGED  $f"; bad=1 }; done; exit $bad
