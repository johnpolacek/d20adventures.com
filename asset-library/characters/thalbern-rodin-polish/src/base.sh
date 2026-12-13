#!/bin/bash
# A local shell for pilot.ts. Never rewrite the source or pay for new tasks.
set -eu
root=$(cd ../../.. && pwd)
branch=work/project/asset-library
folder=$branch/characters
mkdir -p "$folder/study"
test -e "$branch/moves" || ln -s "$root/asset-library/moves" "$branch/moves"
from=$folder/thalbern-rodin
mkdir -p "$from"
for file in pilot-*.json apose-front.png; do
  for path in ../thalbern-rodin/$file; do
    test -e "$from/${path##*/}" || ln -s "$PWD/$path" "$from/"
  done
done
test -f ../thalbern-rodin/pilot/rigged-all.glb
node --input-type=module <<'JS'
import fs from "node:fs"
const original = JSON.parse(fs.readFileSync("../thalbern-rodin/character.json"))
delete original.face
fs.writeFileSync("work/project/asset-library/characters/thalbern-rodin/character.json", JSON.stringify(original))
const {name, height, role, borrowed, drawn, eased, chin, bob} = JSON.parse(fs.readFileSync("character.json"))
fs.writeFileSync("work/project/asset-library/characters/study/character.json", JSON.stringify({
  id:"study",variantOf:"thalbern-rodin",name, height,role,cast:[],maker:"rodin",borrowed,drawn,eased,chin,bob
}))
JS
node --import tsx src/size.mjs
cd work/project
"$root/node_modules/.bin/tsx" "$root/asset-library/pipeline/pilot.ts" study
