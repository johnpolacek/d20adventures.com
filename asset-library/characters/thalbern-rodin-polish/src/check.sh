#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
here=$PWD
target=${1:-thalbern-rodin-polish}
shasum -a 256 -c src/base.sha256
cd ../../..
status=0
for check in weights arms legs clips weapons mesh; do
  log="$here/work/$target-$check.log"
  if pnpm "assets:$check" "$target" >"$log" 2>&1; then
    echo "$check finished"
    if [[ "$check" == arms || "$check" == legs ]]; then
      sed -n '/over a limit/,$p' "$log"
    fi
  else
    tail -12 "$log"
    status=1
  fi
done
for l in 1 2; do
  log="$here/work/$target-arms-lod$l.log"
  pnpm assets:arms "$target" Shoot --lod="$l" >"$log" 2>&1 || status=1
  echo "Shoot at LOD $l"
  sed -n '/over a limit/,$p' "$log"
done
exit "$status"
