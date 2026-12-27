# Thalbern, Oak and Iron

[Open in the local library](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern-new&lod=0&clip=Idle). In **Controls**, the detail buttons go from highest to lowest. Drag to turn, scroll to zoom, Q and E to move vertically. Under Thalbern’s version history, select **Oak and Iron** in **Trials**. The tile starts at middle detail. Choose **211,408** for the close view. The empty cast list keeps this study out of adventures.

## Art and source

Thalbern's worn oak decoration, stag clasp, moss cowl, scars, ageing beard and mismatched belts carry the design. Both hands are empty in the model. Both blades remain sheathed. Stowed kit is part of the costume. The library adds temporary hand props during actions.

- The original identity cards remain at `public/stage/fixtures/the-midnight-summons/thalbern-{front,back}.webp`. The revised cards here are local to this figure. [Image prompts and inputs](art/prompts.md) accompany the eight source PNGs, which the public bucket keeps and git does not.
- `Thalbern.blend` contains the editable, textured bind pose and armature. The objects remain separate, with UVs and vertex groups. The GLBs get the final color adjustments, merged materials and animation tracks after Blender. Import a GLB to inspect those tracks.
- The library keeps heavy output locally. The blend, GLBs, intermediate maps in `work/` and browser captures in `proof/` can be rebuilt. Keep a copy of any hand-edited blend before regenerating.
- The local build uses Blender 5.3.0, Python 3.12.16, Node 24.14.1 and the repo's pnpm lockfile. Run `pnpm install` at the repo root if needed. It uses the existing free motion files under `asset-library/moves/`, listed below. No key or remote model service is involved.

## Rebuild

Run from this directory. The first line fetches the source PNGs. The full build replaces the local blend, cards, figure metadata and GLBs.

```sh
curl -fsS --create-dirs -o "art/#1.png" "https://d1dkwd3w4hheqw.cloudfront.net/asset-library/characters/thalbern-new/art/{back,card,coat,face,panels,rear,side,trim}.png"
mkdir -p work proof
uv venv work/env --python 3.12
uv pip install --python work/env/bin/python numpy==2.5.5 scipy==1.18.1
node ../../../scripts/heavy-lock.mjs thalbern -- bash src/run.sh
node --import tsx src/verify.mjs
```

Use `--cloth` after the first run to reuse the head atlas when its geometry and projections haven't changed. For direct sculpt edits, open the blend, preserve object prefixes, bone names and materials, then export the skinned bind pose to `work/bind.glb` with Y up and animations off. Run `node --import tsx src/export.mjs` and verify again.

With the local web server running, use the repo's Playwright Chromium installation. Set `BASE` for a different host or port. The capture script sets the time, orbit and camera target in the actual library and reads its canvas. The sheets script only crops and arranges those images.

```sh
node ../../../scripts/heavy-lock.mjs playwright -- node src/inspect.mjs proof portrait figure clips lod blink
node ../../../scripts/heavy-lock.mjs playwright -- node src/inspect.mjs proof controls
node src/sheets.mjs
(cd ../../.. && for check in weights arms legs clips weapons mesh; do pnpm "assets:$check" thalbern-new; done)
```

## Making the next character

1. Start a sibling directory. Change the brief, paths, manifest, inspection URL and checks. Give the character a unique id. Keep `cast` empty while comparing.
2. Make matched, evenly lit front, profile and rear portraits. Align the pupils, ears, nostrils, hairline and jaw. Refit the cross sections, eye margins and local offsets in `src/head.py`. Reuse the spline interpolation, view blending, hair guides and tapering. The current measurements and pixel coordinates are Thalbern's.
3. Refit `src/rig.py` to the body in millimetres, Y up, Z forward. Keep the names used by the game's retargeter. Reuse the grid, curve and surface functions in `src/mesh.py`. Cut and weight new clothing, hands and equipment in `wardrobe.py`, `arms.py` and `gear.py`. Check bends with the costume on.
4. Update chart offsets in `maps.mjs` and `blender.py` together. The head chart blends three views. The kit atlas supplies cloth, skin details and metalwork. The detail normals derive from local contrast. Roughness and metallic values come from region masks and luminance. Inspect highlights from the side in the library.
5. Keep the Blender conversion, skin export, retargeting, twist distribution, ground sampling and compression steps. Tune `pose.mjs`, `expression.mjs`, simplification ratios and tints for the new face, proportions and motions. Compare close and distant views, including frames between the extremes. Keep a review build separate from the game.

## Review on 12 December 2026

| Detail | Triangles | File size | Largest chart |
| --- | ---: | ---: | ---: |
| LOD0 | 211,408 | 17.79 MB | 4096 px |
| LOD1 | 45,026 | 3.45 MB | 2048 px |
| LOD2 | 9,994 | 0.64 MB | 768 px |

All three share the same 67 joints and measure 1.820 m in the bind pose. [Export checks](proof/validation.json) cover every primitive, including the eyelids. The library played Idle, Walk, Shoot, Swing, Run, Hit, Dodge and Fall at each level. The browser also exercised the card, detail and action buttons, pause, stepping, drag, wheel zoom and a narrow viewport. See the local captures in `proof/`, including `face.webp`, `turnaround.webp`, `expressions.webp`, `levels.webp` and `motion.webp`.

The repo checks for weights, arms, legs, clips and weapons passed. Measured slip per planted step was 2.4 cm walking and 1.2 cm running. The held-prop check covered Swing. The library captures cover Shoot visually.

**The repo mesh check fails.** It reports 1,267 of 3,831 samples folded on LOD0. Its inside test assumes a closed volume. This single exported mesh includes open hair strips, overlapping garments and inset trim. To investigate, `src/islands.py` used Blender's triangle overlap test on the 47 editable objects. It found crossings near the crown and at seams. After fixes there are zero nonadjacent crossing pairs within each connected surface in the bind pose. [The report](proof/islands.json) still counts intersections between separate surfaces in each object, predominantly hair. This test excludes crossings across objects and animated poses. It cannot certify the entire export free of clipping.

The blink, brow and mouth motion are keyed. Gaze is fixed. Some light is baked into the source paintings. The fingers, hair seen in profile, overlapping armor and rigid skirt need more work at cinematic distance. The stowed bow remains visible during Shoot. This is a library comparison, with no change to shared equipment behavior.

## Sources and licenses

The geometry, UV layouts, skeleton, weights and expression keys were authored for this study. Source paintings and texture references were generated with the built-in image tool using the project's character and original cards. No downloaded mesh, scan, pretrained weights or third-party rig is included.

- [Quaternius Universal Animation Library](https://quaternius.itch.io/universal-animation-library), CC0. Use the Standard pack's `Unreal-Godot/UAL1_Standard.glb` as `asset-library/moves/ual1.glb`. The exact takes are in `character.json`.
- [Mesh2Motion animation assets](https://github.com/Mesh2Motion/mesh2motion-app), CC0. Use `bow-pull.glb`, `bow-release.glb` and `dodge-left.glb` under `asset-library/moves/m2m/`. The game's shared pipeline retargets both sources.
- Local tools include Blender (GPL), Python (PSF), NumPy and SciPy (BSD), Node (MIT), glTF Transform 4.5.1, meshoptimizer 1.3.0 and tsx 4.23.15 (MIT), sharp 0.35.5 and Playwright 1.65.1 (Apache 2.0). No tool binaries are bundled.
