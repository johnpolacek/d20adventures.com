#!/bin/zsh
# Strands and sheets in, three packed levels out, registered on the shelf.
set -e -o pipefail
M=${0:a:h}; B=${M:h}; S=${THALBERN_WORK:?name a working folder}; export D20_REPO=${0:a:h:h:h:h:h:h}
cd $M; ./py.sh gather.py; ./py.sh rig.py
for l in 0 1 2; do LOD=$l ./py.sh glb.py $S/raw$l.glb & done; wait
cd $D20_REPO
for l in 0 1 2; do pnpm exec tsx $B/clips.ts $S/raw$l.glb $S/moved$l.glb | tail -1 & done; wait
pnpm exec tsx $B/finish.ts $S/moved asset-library/characters/thalbern-opus | rg -v prune; $M/py.sh $M/reg.py
