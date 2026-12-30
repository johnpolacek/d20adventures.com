# Aelar Moonglimmer

## Face

His painted face is mended before it goes on the model. `src/mend-face.py` turns brown irises grey, as the story has them, and takes a studio light's white streak off his right temple and jaw. It reads `face-first.png`, the face as painted, and writes `face.png`. Both are archived.

His eyes sit 57 mm behind the tip of his nose. The paint used to fade out from 30 to 60 mm behind it, so the generator's own muddy eyes showed through. `rig.py` now starts the fade behind the eyes of any figure.

To put the face on again, for nothing:

```sh
pnpm assets:fetch aelar
P="uv run --quiet --python 3.12 --with ai-edge-litert --with opencv-python-headless --with numpy"
${=P} asset-library/characters/aelar/src/mend-face.py
${=P} asset-library/pipeline/face.py warp asset-library/characters/aelar
pnpm assets:pilot aelar --redo=face
```

`--redo=face` changes the size of the face's own texture. Measure his row in `packages/stage/src/figures/eye-whites.ts` again, then run `pnpm assets:pilot aelar` once more, which closes the holes in his eyes by it.

## Finish

His cloak's weave, silver strands and loose hairs are in `packages/stage/src/figures/finish.ts`. The cloak and his hair are nearly one grey, so the weave has a `top`, which keeps it below his hair.

## Cloak

It hangs on bones of its own (`"cloak": true`), so his legs stay inside it, and it swings back and out with them.

## Speech

`motion.face` in `figure.json` says where his mouth and eyes are, so he blinks and speaks. The skin over his eyes is all brow and shadow, so his lids take theirs from under the eye (`lid` in his row of `packages/stage/src/figures/eye-whites.ts`).
