#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs thalbern-mpfb -- bash src/run.sh "$@"
fi
mkdir -p work/base
game() { node --import tsx ../thalbern-skintokens/src/game.mjs "$@"; }
blender() {
  HOME="$PWD/work/home" BLENDER_USER_RESOURCES="$PWD/work/home" BLENDER_USER_EXTENSIONS="$PWD/work/home/extensions" \
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -t 2 --python-exit-code 1 -P "src/$1.py"
}
case "${1:-build}" in
  build)
    (cd ../thalbern-skintokens && shasum -a 256 -c src/final.sha256)
    cp ../thalbern-skintokens/lod{0,1,2}.glb work/base/
    rev=0bf1118c5918b60c6f86c7ad7f05fa3cf1012613
    # Keep the extension source outside the character archive.
    cache="${TMPDIR:-/tmp}/d20-mpfb-$rev"
    if [[ ! -d "$cache/src/mpfb" ]]; then
      git init -q "$cache"
      git -C "$cache" fetch --depth=1 https://github.com/makehumancommunity/mpfb2.git "$rev"
      git -C "$cache" switch --detach FETCH_HEAD
    fi
    test "$(git -C "$cache" rev-parse HEAD)" = "$rev"
    if [[ ! -f work/face.zip ]]; then
      curl -fLsS --retry 2 https://files.makehumancommunity.org/functional/faceunits01.zip -o work/face.zip
    fi
    echo 'd113107bd7eb59f3af4df6fc0ec29bfcc593f496d0b336aec14f086a80ce7146  work/face.zip' | shasum -a 256 -c -
    unzip -qo work/face.zip 'targets/faceunits/*.target' -d work
    mkdir -p work/home/extensions/user_default
    ln -sfn "$cache/src/mpfb" work/home/extensions/user_default/mpfb
    blender donor
    game extract
    uv run --no-project --python 3.12 --with numpy==2.5.5 --with scipy==1.18.1 python src/fit.py
    game patch mpfb
    node src/register.mjs
    shasum -a 256 -c src/final.sha256
    ;;
  check)
    blender check
    diff -u results.json work/check.json
    ;;
  browser) node src/view.mjs && node src/plates.mjs ;;
  *) echo "Expected build, check or browser" >&2; exit 2 ;;
esac
