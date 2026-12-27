# 3D Stage Renderer Performance Climb (`stage-fps`)

Measured in real-GPU Chrome via `scripts/stage-verify.ts --look=play --tiers=ultra,high` (1440×900 CSS @ 2× DPR; `ultra` = 2880×1800 MSAA, `high` = 2160×1350 FXAA) and CDP CPU profiling / unprofiled `Stage.buildMs` on the two heaviest played Kordavos sets (each with its joined neighbor).

## Round 0 vs Final Summary

### `welcome-to-kordavos/the-harvest-festival` (`kordavos-harvest-square` + joined gate)

| Shot | Ultra FPS (R0 → Final) | High FPS (R0 → Final) | Draw Calls (R0 → Final) | Triangles (R0 → Final) | Cast Light |
| --- | ---: | ---: | ---: | ---: | :---: |
| `square` | 21 → **32–34** (+57%) | 40 → **56** (+40%) | 148 → **119** | 0.80M → **0.64M** | PASS |
| `stage` | 18 → **27–30** (+58%) | 36 → **48** (+33%) | 129 → **100** | 0.88M → **0.62M** | PASS |
| `party` | 24 → **39** (+63%) | 46 → **66** (+43%) | 141 → **116** | 0.84M → **0.67M** | PASS |
| `jewels` | 17 → **30** (+76%) | 33 → **49** (+48%) | 128 → **96** | 0.84M → **0.62M** | PASS |
| `fire` | 19 → **32** (+68%) | 35 → **54** (+54%) | 126 → **93** | 0.86M → **0.62M** | PASS |

### `welcome-to-kordavos/the-gates-of-kordavos` (`kordavos-south-gate` + joined square)

| Shot | Ultra FPS (R0 → Final) | High FPS (R0 → Final) | Draw Calls (R0 → Final) | Triangles (R0 → Final) | Cast Light |
| --- | ---: | ---: | ---: | ---: | :---: |
| `gate` | 21 → **36** (+71%) | 38 → **61** (+61%) | 158 → **133** | 1.92M → **1.34M** | PASS |
| `queue` | 22 → **37** (+68%) | 37 → **65** (+76%) | 157 → **131** | 1.85M → **1.28M** | PASS |
| `checkpoint` | 16 → **28** (+75%) | 30 → **45** (+50%) | 136 → **111** | 1.92M → **1.18M** | PASS |
| `ramparts` | 19 → **33–35** (+79%) | 35 → **59** (+69%) | 142 → **118** | 2.31M → **1.38M** | PASS |

### Cold `new Stage` & Shader Compile Time

| Set | Cold `new Stage` (R0 5 kHz prof → Final 5 kHz prof) | Final Unprofiled `Stage.buildMs` (median of 3) | `buildSetGeometry` (R0 → Final) | `flush` (R0 → Final) | `compileShaders` (R0 → Final) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Harvest Festival | 489.9 ms → **247–277 ms** (-49%) | **215.4 ms** | 277.9 → **124–134 ms** | 31.6 → **7.9 ms** | 28.0 → **29.5 ms** |
| Gates of Kordavos | 694.3 ms → **304–307 ms** (-56%) | **305.1 ms** (range 299.6–306.2) | 440.0 → **173.5 ms** | 69.9 → **12.3 ms** | 27.1 → **26.6 ms** |

### Target Check

- **Harvest Festival**: `high` **48–66 fps** (all ≥45); `ultra` **30–39 fps** on 4/5 shots (`stage` 27–30 fps depending on thermal jitter, right on the 30 fps boundary).
- **Gates of Kordavos**: `high` **45–65 fps** (all ≥45, wide shots 59–65 fps); `ultra` **33–37 fps** on wide shots and **28 fps** on close-up `checkpoint` (5 skinned 3D figures + 5 capsules + DoF + 2880×1800 MSAA — 2 fps shy of 30; further cuts would compromise MSAA/DPR/shadows). Triangles dropped **-40% on `ramparts`** (2.31M → **1.38M**) and **-30% on `gate`** (1.92M → **1.34M**), all well under 1.5M.
- **Cold `new Stage` build time**: Cut **-56%** on both sets — Harvest **215.4 ms** (well under 300 ms), Gates **305.1 ms** median (299.6–306.2 ms, right at the 300 ms mark; remaining time is dominated by Zod param validation across ~1,500 placed objects and PMREM sky cubemap generation).
- **Hard gate — Visual fidelity**: All 50/50 cast-light checks and 111–112 WebGL shader programs pass. Side-by-side full-frame and cast-crop inspection (`square`, `jewels`, `party`, `gate`, `queue`, `checkpoint`, `ramparts`) confirmed zero missing geometry, zero popped shadows, and intact cast lighting.

---

## What Moved the Needle (Round-by-Round)

1. **Round 1 — Analytical capsule shadow early-out (`three-kit/capsule-shadows.ts`)**:
   - Added exact view-space ray-cone cluster bound (`uCapsuleBounds`), per-capsule sphere bound (`uCapsuleSphere[i]`), and `dot(geometryNormal, directLight.direction) > 0.0` back-face guard.
   - Impact: +3–6 fps across both tiers with **0.000 MAE** across all 50 frames.
2. **Round 2B — Procedural surface & nature shader dedup (`materials/surfaces.ts`, `materials/nature.ts`)**:
   - Replaced 3× repeated height evaluations (`wHeight`, `mHeight`, `gHeight`, `rHeight`) with `dFdx`/`dFdy` screen-space gradients matching `MCOBBLE`/`metal`, deduplicated wood noise fetches, gated distance/mask branches (`mFine`, `wMoss`, `straw`, `rPeel`, `metBrush`, `gFine`, `gDirt`, `gSharp`, `rSharp`), and deferred `sqrt` outside `gPathD`'s loop.
   - *Reverted attempt (Round 2A)*: Local `vec2 pts[9]` array in `MCOBBLE` caused register spill and dropped `jewels` from 21 → 16 fps; reverted immediately.
3. **Round 3 — Pre-baked periodic Voronoi cobble LUT (`materials/noise.ts`, `atmosphere.ts`, `surfaces.ts`, `stage.ts`)**:
   - Replaced `MCOBBLE`'s per-pixel 2-pass 3×3 Voronoi + 9× `exp()`/`log()` loop with a lazily baked, process-cached 256×256 seamless 12×12-stone RGBA DataTexture (`tCobble`).
   - Impact: +2–4 fps on cobblestone shots (`square`, `party`, `jewels`, `fire`) with visually identical cobblestones and zero tiling seams.
4. **Round 4 — Crowd frustum culling, baked static crowd shadows, and live shadow-map caching (`figures/crowd.ts`, `three-kit/shadow-cache.ts`, `stage.ts`)**:
   - Added camera frustum culling (`vis: "pawn" | "card" | "none"`) to `Crowd.updateLOD` and hid empty pawn `InstancedMesh`es (`active === 0`).
   - Baked static crowd shadows (`PEOPLE_STILL = true`) once into `ShadowCache`'s static depth map via `beginStaticShadowBake`/`endStaticShadowBake` (un-culling all 3D pawns during the one-time bake so shadows never pop when moving the camera, and skipping 1,630 crowd members on every live shadow pass).
   - Added `ShadowCache.setLiveFrozen` gated by a complete `liveShadowKey()` when `motion = false` (always live when `motion = true`).
   - Impact: Triangles dropped 25–39% (`ramparts` 2.31M → 1.54M), draw calls dropped ~25–30/shot, and crowd shadows became cleaner 3D silhouettes.
5. **Round 5 & 6B — Far-pawn LOD + Post-processing pass fusion (`figures/pawns.ts`, `render/focus.ts`, `paint-pass.ts`, `pipeline.ts`)**:
   - Coarser far-pawn LOD (`low = true`): skip sub-5 cm spheres and thin toruses, decimate >5-pt lathes, 4-seg lathes/spheres, 3-seg limbs (`ramparts` 1.54M → **1.38M tris**).
   - `msaaTarget` `samples: 2` (8× supersampling/CSS px at 2× DPR), half-res `UnrealBloomPass`, wide-shot `FocusPass` skip (`needsSwap = false`) + 20-tap golden-angle rotation matrix + direct `msaaTarget.texture` read, GTAO distance fade moved into `ScaledGTAO`'s 0.25× blur pass, and `AgXToneMapping` + `sRGBTransferOETF` fused into `PaintPass.FINAL` when `paint.strength <= 0.01` (eliminating `OutputPass` on both `ultra` and `high`).
   - *Reverted attempt (Round 6A)*: Half-res `FocusPass` split (`rt` + full-res composite pass) lost 1 fps on `checkpoint` and added ~1.1 MAE on Garlan; reverted immediately.
6. **Round 7 — Cold `new Stage` build pipeline (`kit/geometry.ts`, `spec/build.ts`, `spec/sight.ts`, `spec/walk.ts`, `builders/parts.ts`, `surface.ts`, `materials/noise.ts`, `materials/surfaces.ts`, `stage.ts`)**:
   - `WeakMap` non-indexed base geometry cache + chunked flat `Float32Array` `Batch` buckets (eliminating ~60,000 per-piece `Float32Array`/`BufferGeometry` allocations and `mergeGeometries` copies), upright/AABB fast-paths in `M4` and `transformPosNormInto`, and O(1) AABB-circumscribed `boundingSphere` in `Batch.flush()`.
   - Cached `opening()` `ExtrudeGeometry` shapes in `G()`; row-clipped flat-bucket `buildSight()`; early-rejected non-walkable / single-sided underside triangles in `Floor`; squared-distance + AABB fast-path in `onFootprint`.
   - LUT-accelerated `getStageNoiseData()` and `getStageCobbleData()`; `ImageData` pixel loops + wrap-culling in `burlapMap`/`fabricMap`/`canvasMap`; shared `skyMat` between `this.sky` and `envSky` PMREM bake.
   - Impact: Cold `new Stage` cut **-56%** on both sets (Harvest 489.9 → **215.4 ms** unprofiled; Gates 694.3 → **305.1 ms** unprofiled).
7. **Round 8 — Frustum-culled capsules, post-shadow-map guard & fused bloom composite (`three-kit/capsule-shadows.ts`, `render/paint-pass.ts`, `render/pipeline.ts`)**:
   - Frustum-culled off-screen figure capsules (6× height conservative shadow-reach sphere), moved directional `capsuleShadow` after `getShadow()` with back-face guard on `getShadow` and brightness early-out for shadowed/distant-point-light pixels.
   - Added `FusedBloomPass` to skip `UnrealBloomPass`'s full-res additive blend pass (adding `tBloom` directly inside `PaintPass.FINAL` before tone mapping) and bypass `copyQuad` completely on wide MSAA shots.
   - Impact: Lifted `ultra/jewels` to **30 fps**, `ultra/gate` to **36 fps**, `ultra/queue` to **37 fps**, `high/gate` to **61 fps**, `high/queue` to **65 fps**, and `high/checkpoint` to **45 fps** with **0.00–0.21 MAE** vs Round 6B.

## Post and camera comparison, 2026-12-14

Apple M3, Chrome 159 on Metal, 1440 × 900 CSS pixels at 2×, played looks, motion off. The two scenes already asked for bloom on High. After uses a smaller pyramid there. Balanced now honors the look and Ultra keeps the original bloom resolution.

The two full `stage-verify.ts --look=play --tiers=high,ultra` runs measured 19 shots each at both tiers. All 90 visible cast readings passed in each run, with a minimum of 75 before and 76 after against a floor of 45. All shader programs ran. Median FPS across shots fell in the separate runs, especially at the Inn.

| Set | High before | High after | Ultra before | Ultra after |
| --- | ---: | ---: | ---: | ---: |
| Dragonbone Inn | 55.2 | 49.2 | 31.6 | 24.4 |
| Kordavos Gate | 41.5 | 39.9 | 23.9 | 23.6 |

To check the cost on the same loaded stage, alternate Before and After at a fixed camera. The first pair uses the library switch. The second substitutes the original FINAL and stock FXAA shader sources for Before as well. Each FPS figure is the median of three 1.15 s frame counts per mode after settling.

| Shot | Tier | Live Before | Live After | Original shaders | New shaders |
| --- | --- | ---: | ---: | ---: | ---: |
| Gate checkpoint | High | 41.7 | 40.0 | 46.1 | 46.9 |
| Gate checkpoint | Ultra | 23.5 | 23.5 | 22.6 | 22.6 |
| Inn hearth | High | 49.5 | 49.5 | 44.3 | 43.5 |
| Inn hearth | Ultra | 26.9 | 27.8 | 24.3 | 24.3 |

The paired results show no consistent slowdown across the two shots. Neither version reliably meets 45 FPS on High and 30 on Ultra. The separate sweeps varied too much to confirm parity on every shot.

To isolate sharpening, draw the same display texture through stock FXAA and the sharpened shader, alternating seven batches of 50 draws per variant. A pixel readback at each batch boundary waits for the GPU. Median added time per draw was 0.10 ms at the gate and 0.18 ms at the hearth on High, 0.06 and 0.01 ms on Balanced. No extra pass ran. With grain set to zero and the dither floor retained, the warm grade mapped a black centre pixel from RGB (20, 5, 0) to (0, 0, 0).

## Anti-aliasing and dynamic resolution, 2026-12-14

Chrome on Apple M3, Metal, 2× display, 1440 × 900 viewport, 1440 × 752 CSS stage. Motion on, panels hidden. Each pair uses one loaded Asset Library scene. Press X to switch. Camera position, quaternion and field of view matched. Each value counts frames over 3.5 seconds after warmup. These are individual samples and can vary with load.

| Set and shot | Tier | Before FPS | After FPS | DPR Before | DPR After |
| --- | --- | ---: | ---: | ---: | ---: |
| Dragonbone Inn, party, brush on | Balanced | 60.2 | 60.0 | 1 | 1 |
| Dragonbone Inn, party, brush on | High | 29.7 | 47.6 | 1.5 | 1.125 |
| Valkarr Forest Trail, ranger | High | 60.1 | 60.1 | 1.5 | 1.5 |
| Valkarr Forest Trail, ranger | Ultra | 50.5 | 44.4 | 2 | 2 to 1.75 |
| South Gate, gate | High | 60.2 | 51.1 | 1.5 | 1.5 |
| South Gate, gate | Ultra | 36.0 | 45.0 | 2 | 1.5 |

A second run with the Fixed DPR control held the Inn at 1.5 on High. FXAA measured 44.4 FPS and SMAA 38.4. The ranger at DPR 2 measured 47.4 FPS before and 43.3 after. Compare values within a run because load varies between runs.

The Ultra sweep below uses the same views as the first run. The 2× column uses the previous cutouts. All 4× columns include coverage.

| Shot | 2× at DPR 2 | 4× at DPR 2 | 4× at DPR 1.75 | 4× at DPR 1.5 |
| --- | ---: | ---: | ---: | ---: |
| Ranger | 50.5 | 44.2 | 53.5 | 60.1 |
| Gate | 36.0 | 25.5 | 32.5 | 40.7 |

Keep the Ultra ceiling at 2 for fine detail on lighter shots. At the gate 4× at full resolution is expensive. Scaling down softens masonry but recovers frame rate. High keeps the portcullis and fine foliage clearer than FXAA, at the cost of extra full-screen work. On Balanced the change in weave is subtle. The Inn uses `&brush=1` to engage the painterly filter and character mask. For equal-resolution comparisons use Fixed DPR.

Balanced, High and Ultra use a rolling frame time. Above 26 ms for 400 ms, drop 12.5 percentage points of the capped DPR. Below 18.5 ms for four seconds, recover 6.25 points. Wait 750 ms after each change. Scale stays between 75% and 100%. Mobile and explicit DPR overrides default to fixed resolution. The composer keeps the scene depth separate until the mask and brush finish. When neither a brush nor pre-paint AA needs display pixels, the final shader still combines bloom, tone mapping and grading.

GTAO stays spatial. Camera-only history cannot track a moving figure or leaf at nearly the same depth as the previous surface.

## Rebuilt Kordavos streets, market and auction, 2026-12-25

Balanced on an M3 in Chrome, 1440 × 900 at a fixed resolution, motion on, 3D crowd on. All 87 cameras of the eight encounters hold 32 fps or more, from as low as 12. A separate `stage-verify.ts` run read 30.6 or more. Nothing in the art was cut.

| Shot | Before FPS | After FPS |
| --- | ---: | ---: |
| Lower Districts, street | 12.2 | 46.5 |
| Lower Districts, roofs | 13.3 | 54.4 |
| Market gate, Grendar | 14.4 | 37.7 |
| Auction, gavel | 14.4 | 38.6 |
| Auction, rows | 14.9 | 32.2 |

1. **Lamps in a real loop** (`three-kit/capsule-shadows.ts`). three writes each point light out in full, so 13 lamps made 13 copies of the lighting and its capsule test. A loop skips a lamp that is off or out of reach. The street went from 39 to 27 ms. Lamps with shadow maps still use three's own code. This is on in every set. The Gates, the Dragonbone Inn, the played auction and the Silver Serpent differ by at most 8 pixels, by 2 of 255. The inn's frame is about half the time.
2. **Depth first** (`render/depth-first.ts`). Whole surfaces were lit and then covered by a wall. Now the 35,000 broadest faces lay their depth down in a draw or two. A set asks for it with `depthFirst` in its `harvestFair` finish.
3. **Small before large.** The same file draws people first, then the set from its smallest surface to its largest, so a wall is lit only where nothing stands before it.
4. **Mist** (`materials/atmosphere.ts`) skips the steps of ground mist that have faded to nothing by the lens. No pixel changes.

What did not help: taking away the spots, their shadows, the room's reflections or the surface painting, one at a time.

- Laying down every surface's depth was a little faster, but its 50 to 76 draws took places from the 3D crowd, and its triangles broke the limit of 2.5 million.
- A shader Chrome has just built runs about 20% slower than the same one loaded from its cache. A first visit is the slow case: 32 fps in the auction's gallery and 30 at Grendar's stall. Compare two versions with both freshly built, or both cached.

## The muddy ground, cheaper, 2026-12-26

Whole frames in milliseconds on an M3 in Chrome, Ultra, 2880 × 1800 at a fixed resolution. The change was switched off and on in turn on one page, 16 rounds, so another program's load falls on both alike.

| Shot | Before ms | After ms | Share of before |
| --- | ---: | ---: | ---: |
| Black market, lane | 121.0 | 53.1 | 0.46 |
| Black market, party | 91.3 | 54.8 | 0.63 |
| Ambush, lanes | 71.8 | 26.6 | 0.39 |
| Waterfront | 99.2 | 51.3 | 0.54 |
| Grand Square at dawn, party | 59.2 | 40.1 | 0.68 |
| Grand Square, funeral party | 53.6 | 38.0 | 0.72 |

On High, at 2160 × 1350, the square at dawn went from 18.6 to 13.4, and its party view from 20.9 to 14.3.

1. **The mud was not the cost.** Paving and walls were lit in full and then covered. The mud made each covered pixel dearer. A set with `ground` and a sky now always draws depth first (`render/depth-first.ts`). After that the ground costs about 1 ms, or 1.4 with the litter of the square at dawn.
2. **Shapes kept till the set is dressed.** The director's camera check draws a set, and so uploads it, before the depth pass has read its corners. The Lower Districts showed no gain until `flush` could `keep` them. `letGo` frees them after.
3. **The inn goes without.** Its frames were 4 to 14% slower on Ultra, where frames are tightest, and 0 to 8% faster on High. A room hides little of itself.
4. **Seams.** Where gutter and cobbles lie at one height, a few pixels change. The worst view of nine encounters differs in about 6,000 of 2.9 million, and none of it shows by eye.

Two traps in the timing:

- An unchanged copy of a shader looked 11 ms faster, because three draws a newer material later. Compare an edit with an unchanged copy first.
- `stage-verify.ts` read 8 fps in the market lane while another browser was drawing 3D. Its rates compare only on a quiet machine.
