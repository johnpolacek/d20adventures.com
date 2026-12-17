# Close-up Hi3D hands

Use a fresh figure id, two empty hands and a human rig. Add `"maker": "hi3d"` and `"heroHands": "quality"` to the brief. Leave out `low`, `body` and `variantOf`. This is an experiment. The usual two-view 200,000 triangle build stays the default.

[Hi3D on fal](https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d) lists $2.10 for Quality and $9.10 for Master with PBR. [The API](https://fal.ai/models/hitem3d/hi3d/v3.0/multi-view-to-3d/api) recommends 2 million and 5 million triangles respectively. The separate Hyper3D rig adds $0.20. The numbers exclude the cost of making source images. Use `"heroHands": "master"` only on a separate id with the same reviewed portraits. Compare Quality first. Do not assume a higher triangle count fixes the anatomy.

## Before a model

Supply matching portrait PNGs, at least 1536 pixels tall, named `apose-front.png`, `apose-back.png`, `apose-left.png` and `apose-right.png`. The sides are the subject's own. The regular `pnpm assets <id>` sheet step can paint missing views with the configured painter, using the front portrait to guide the others. It can call image services. With supplied portraits the following local inspection needs no service.

```sh
dir="asset-library/characters/<id>"
node --import tsx asset-library/pipeline/hero-hands.ts "$dir" views
```

Inspect the four full images and `hand-views.webp`. Match the crown, wrists, hips and soles across views. Count four fingers and a thumb on each hand. Check the visible spaces between fingers, knuckle positions, nails, cuff clearance, skin tone and the absence of shadows and held objects. Repair the source art if any fail. The checker verifies dimensions and rejects identical files. Visual alignment and anatomy still need an artist.

Only after approval for paid work, pass the printed `--views=<hash>` to the usual paid pilot command. The hash covers all four files and the mode. The build saves the raw model at `pilot/model.glb` and pauses before rigging.

## Before a rig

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

After separate rig approval, pass the printed `--mesh=<hash>` to the paid pilot command. It verifies both file hashes and sends the reviewed copy. Rebuilds check the cached rig against the same mesh hash. Once rigged, compare each finger joint with the knuckle on the model and inspect the relaxed and curled poses before using the figure. The optional post-rig `handRepair` repair stays independent.

Local tests used a cached 200,000 triangle source. The 70,000 trial preserved all 9,839 marked vertices. A second trial reduced to 119,994 and then 39,992 triangles, holding 6,023 marked vertices in the second pass. No paid high-density source or rig has been tested yet.
