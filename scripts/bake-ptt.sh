#!/bin/sh
# Run from a checkout with Node and npm. Keep all generator dependencies outside the workspace.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/public/stage-lab/trees-ptt"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
cp scripts/bake-ptt.mjs "$scratch/"
mkdir -p "$out"
cp asset-library/comparisons/trees-ptt/PACK.md "$out/README.md"
cd "$scratch"
archive=threejs-tree-gen-2.15.0.tgz
curl -fsSLO "https://github.com/SamG-Coder/ProcThreeTree/releases/download/v2.15.0/$archive"
echo "002f7744d64b325b640491a1121af61b857002b27c2d67d88e0fe726efddbf75  $archive" | shasum -a 256 -c -
npm install --ignore-scripts --no-audit --no-fund "./$archive" three@0.187.0 sharp@0.35.6 meshoptimizer@1.3.0 \
  @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1
node bake-ptt.mjs "$out"
