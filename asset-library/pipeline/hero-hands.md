# Finishing hands on Hi3D figures

Use [Thalbern’s sculpt](../characters/thalbern-hand-sculpt/README.md) as the standard for each new human hand seen up close. Keep the original skin, rig and costume. Fit the shape to the individual. The work below is local and adds no generation cost. The optional four-view experiment follows it.

1. **Before generation**, inspect the sheet at full size. Check for four fingers and a thumb, ordinary proportions, gaps between open fingers, one nail per exposed tip and room between the cuff and palm. Honor gloves and intentional closed grips. Resolve bad source art first.
2. **After rigging**, inspect the webs and compare each joint with the anatomical knuckle. On a new full-detail Hi3D human, the pilot records `repairWeb` in the rig receipt. Whenever the existing extra-finger cut runs on that rig, it also closes the cut with the rim weights and removes loose scraps. Ambiguous boundaries stop the repair. Inspect the model before proceeding. Old rigs keep their original behavior unless the brief specifies `"handRepair": "webbing"`. Use `"handRepair": false` for the old cut or `--sixth=off` to inspect the uncut mesh.
3. **Measure before sculpting.** Run `pnpm assets:review <id> --check-only`. The report tracks three sections of the resting skin into the idle clip at 0.60 s. Distances from the wrist scale with height. Read contours from the index side toward the little finger. A question mark indicates an open section. Check the mesh if there are more or fewer than four outlines. A thumb, bent tip, glove or fused web can cross a section. Compare the ring with the middle and little fingers at all three heights. Never use a single diameter as a pass mark.
4. **Fit the visible skin.** Work in a local trial. Follow [the atlas and grip pass](../characters/thalbern-hand-polish/README.md) and [the sculpt](../characters/thalbern-hand-sculpt/src/sculpt.py). Trace five centerlines per hand on the actual resting mesh, thumb first, with five points from base to tip. Orient wrist space with +Y along the hand and +Z into the palm. Use [hand_sculpt.py](hand_sculpt.py) for `finger_frame` and `finger_profile` with the actor’s own curves and radii. Round thin shafts and pads, ease each bend and pin webs and cuff seams. Inspect both backs in raking light. Aim for a shallow arch with distinct knuckles. If the tendons read as parallel ridges from the cuff, compare plain shading with the textured skin. Soften excess normal detail and painted shadows together. Check both sides of the material seam. Refit active corrective shapes in the posed grip and transfer the change back through the skin transforms. Keep the clip tracks and original weights. Use smaller changes where a low-detail triangle spans a whole joint.
5. **Finish nails once.** Check the source color and normal maps before painting. Use a padded hand atlas where the body map loses detail. Fit `thumbnail` to the last thumb segment, then `resurface_thumbs` on the fitted mesh. Use the same mask for the nail crown, color, cuticle, normal and roughness. Remove any original highlight and groove underneath. Keep the detail at LOD1. Leave gloves intact.
6. **Review before casting.** With the local site running, use `pnpm assets:review <trial> --against=<original> --move=<clip>@<seconds>`. Inspect `<id>/hands.jpg` and the individual captures in the [review folder](../README.md#close-up-review-and-polish). For finger rigs the sheet includes both backs, thumbs, ring fingers and the action at every level. Add palm, side and cuff views wherever occluded. Check relaxed poses and each distinct grip with runtime props, including the frames around contact. Run the arm, mesh, weight and clip checks. Compare stretch, area loss and new intersections at matching poses and topology. Refit any pinching, double nail, clipping or crack. Save the comparison and record outstanding limitations before approval.

The pilot and review commands automate the web repair, section measurements and pictures. For a sound hand with coarse facets and no nails, [Lyra's pass](../characters/lyra-scholar/README.md) is the shorter way: it subdivides, moves the finger joints and paints in one run. It works in the folder it is run from, so another figure on the same rig needs only a `src/run.sh` that calls Lyra's `src/build.mjs`, with its built models copied to `work/source-lod0.glb` and `source-lod1.glb`. If its cuffs are tight and sound, put `{ "cuff": "tight" }` in its `src/hands.json`, and the finish starts where the skin leaves the cuff. The sculpt, nail placement and contact fit require each figure’s own landmarks and inspection. Thalbern’s bone indices, UVs, skin color and grip offsets are specific to him.

## Optional four-view generation

Use a fresh figure id, two empty hands and a human rig. Add `"maker": "hi3d"` and `"heroHands": "quality"` to the brief. Leave out `low`, `body` and `variantOf`. This is an experiment. The usual two-view 200,000 triangle build stays the default.

[Hi3D on fal](https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d) lists $2.10 for Quality and $9.10 for Master with PBR. [The API](https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d/api) recommends 2 million and 5 million triangles respectively. The separate Hyper3D rig adds $0.20. The numbers exclude the cost of making source images. Use `"heroHands": "master"` only on a separate id with the same reviewed portraits. Compare Quality first. Do not assume a higher triangle count fixes the anatomy.

### Before a model

Supply matching portrait PNGs, at least 1536 pixels tall, named `apose-front.png`, `apose-back.png`, `apose-left.png` and `apose-right.png`. The sides are the subject's own. The regular `pnpm assets <id>` sheet step can paint missing views with the configured painter, using the front portrait to guide the others. It can call image services. With supplied portraits the following local inspection needs no service.

```sh
dir="asset-library/characters/<id>"
node --import tsx asset-library/pipeline/hero-hands.ts "$dir" views
```

Inspect the four full images and `hand-views.webp`. Match the crown, wrists, hips and soles across views. Count four fingers and a thumb on each hand. Check the visible spaces between fingers, knuckle positions, nails, cuff clearance, skin tone and the absence of shadows and held objects. Repair the source art if any fail. The checker verifies dimensions and rejects identical files. Visual alignment and anatomy still need an artist.

Only after approval for paid work, pass the printed `--views=<hash>` to the usual paid pilot command. The hash covers all four files and the mode. The build saves the raw model at `pilot/model.glb` and pauses before rigging.

### Before a rig

Mark each wrist and middle fingertip in the raw mesh's local coordinates. Enclose the head with a sphere. Record them in `hand-guide.json`. Here is the guide for the cached Thalbern source. New figures need their own coordinates.

```json
{
  "left": [0.24, 0.057, 0.020, 0.274, -0.048, 0.036],
  "right": [-0.237, 0.060, 0.022, -0.271, -0.047, 0.034],
  "head": [0, 0.442, 0.033, 0.069]
}
```

```sh
node scripts/heavy-lock.mjs hero-hands -- node --import tsx asset-library/pipeline/hero-hands.ts "$dir" mesh
```

The local reducer keeps the raw file intact. For dense inputs it first reduces the whole surface to about 600,000 triangles. It then locks the surviving vertices in both guide cylinders and the head sphere for the final reduction to about 200,000. The UVs influence both passes. Inspect `pilot/hero.glb` beside the raw model and read `pilot/hand-review.json`. Check front, palm, side, thumb gap and finger webs. A cross-section can intersect a thumb or miss a short finger. A count alone cannot certify the hand. Stop on extra fingers, fused webs, loose fragments or missing detail.

After separate rig approval, pass the printed `--mesh=<hash>` to the paid pilot command. It verifies both file hashes and sends the reviewed copy. Rebuilds check the cached rig against the same mesh hash. Once rigged, compare each finger joint with the knuckle on the model and inspect the relaxed and curled poses before using the figure. Continue with the hand finishing steps above.

Local tests used a cached 200,000 triangle source. The 70,000 trial preserved all 9,839 marked vertices. A second trial reduced to 119,994 and then 39,992 triangles, holding 6,023 marked vertices in the second pass. No paid high-density source or rig has been tested yet.
