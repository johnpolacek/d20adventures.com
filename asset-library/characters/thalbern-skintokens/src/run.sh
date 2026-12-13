#!/bin/bash
# Local only. Run from the trial folder. Never modify the cached inputs.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${D20_HEAVY_LOCK_HELD:-}" ]]; then
  exec node ../../../scripts/heavy-lock.mjs thalbern-skintokens -- bash src/run.sh "$@"
fi
blender=/Applications/Blender.app/Contents/MacOS/Blender
py=work/env/bin/python
seeds=(17 41 83 107 151 211)
run_blender() {
  local script="$1"
  shift
  "$blender" --background --factory-startup -t 3 --python-exit-code 1 --python "src/$script.py" -- "$@"
}
game() { node --import tsx src/game.mjs "$@"; }
prepare_game() {
  tail -n +2 src/base.sha256 | shasum -a 256 -c -
  cp ../thalbern-hi3d-polish/{character.json,figure.json,lod0.glb,lod1.glb,lod2.glb} work/base/
}
prepare_test() {
  shasum -a 256 -c src/base.sha256
  prepare_game
  cp ../thalbern-hi3d/pilot/rigged-all.glb work/base/Thalbern.glb
  if [[ ! -x "$py" ]]; then uv venv --python 3.12 work/env; fi
  uv pip install --python "$py" mlx==0.32.5 numpy==2.5.5 scipy==1.18.1 pillow==13.0.0
  if [[ ! -f work/models/grpo_1400.ckpt ]]; then
    curl -fLsS --retry 2 https://huggingface.co/VAST-AI/SkinTokens/resolve/79736cad0fd84de384d5eede659b4ebd24effe33/experiments/articulation_xl_quantization_256_token_4/grpo_1400.ckpt -o work/models/download
    mv work/models/download work/models/grpo_1400.ckpt
  fi
}
mkdir -p work/{base,runs,models} proof
case "${1:-}" in
  build)
    prepare_game
    game restore
    game patch 17
    shasum -a 256 -c src/final.sha256
    node --import tsx src/register.mjs
    ;;
  blend)
    prepare_game
    game extract
    game restore
    game test 17
    run_blender pair
    ;;
  sample|replay)
    prepare_test
    if [[ "$1" == sample ]]; then
      "$py" src/infer.py --use_skeleton --tokens 17 41 83
      "$py" src/infer.py --use_skeleton --tokens --wide 107 151 211
      "$py" src/decode.py "${seeds[@]}"
    else
      "$py" src/decode.py --saved "${seeds[@]}"
    fi
    "$py" src/copies.py "${seeds[@]}"
    game extract
    for tag in "${seeds[@]}"; do
      "$py" src/transfer.py "$tag"
      game test "$tag"
    done
    for subset in source game; do
      run_blender play "$subset" base "${seeds[@]}"
      run_blender contacts "$subset" base "${seeds[@]}"
      "$py" src/measure.py "$subset"
    done
    ;;
  plates)
    for subset in source game; do
      run_blender render "$subset" base "${seeds[@]}" --studio
      "$py" src/sheet.py "$subset" base "${seeds[@]}"
      for site in shoulder elbow hip knee comparison; do
        mv "proof/$subset-$site.png" "proof/$subset-all-$site.png"
      done
      "$py" src/sheet.py "$subset" base 17
    done
    ;;
  verify)
    shasum -a 256 -c src/base.sha256
    shasum -a 256 -c src/final.sha256
    python3 ../../../.agents/skills/build-rigged-game-assets/scripts/validate_asset_manifest.py manifest.json --root ../../..
    cd ../../..
    for check in weights arms legs clips mesh; do pnpm "assets:$check" thalbern-skintokens; done
    node --import tsx --test --test-concurrency=1 asset-library/{versions,share}.test.ts asset-library/pipeline/{review,meshcheck,clipcheck}.test.ts
    ;;
  browser) node src/view.mjs ;;
  *) echo "Expected build, blend, sample, replay, plates, verify or browser" >&2; exit 2 ;;
esac
