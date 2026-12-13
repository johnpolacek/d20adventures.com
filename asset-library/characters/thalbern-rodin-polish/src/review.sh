#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
dest=$PWD/proof
(
  cd ../../..
  # Keep the two unmodified figures in a separate capture session. The
  # shared review checks every loaded GLB against its on-disk checksum.
  pnpm assets:review thalbern-hi3d-polish --against=thalbern-rodin --move=Shoot@1.4 --out="$dest/baseline"
  pnpm assets:review thalbern-rodin-polish --move=Shoot@1.4 --out="$dest/matched"
)
node src/view.mjs studio --test
node src/stage.mjs
node src/sheets.mjs
