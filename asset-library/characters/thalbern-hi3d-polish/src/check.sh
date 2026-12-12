#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
here=$PWD
target=${1:-thalbern-hi3d-polish}
node --import tsx src/verify.mjs
shasum -a 256 -c art/original.sha256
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
exit "$status"
