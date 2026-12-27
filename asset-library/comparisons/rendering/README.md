# River pier and strongbox, 14 December 2026

Open [Before & after](http://localhost:3000/settings/realm-of-myr/assets?compare=rendering) in the local Asset Library. The lossless WebPs are in the public bucket, not in git, and the library fetches them. They show the trials, including the rejected ones. The Stage images came from the same paused scene in Chromium on an 8 GB M3 MacBook Air.

## Stage

Open `/dev/stage?staging=covert-cargo/the-transaction&look=play&tier=high&dpr=1&motion=0&panel=0&ao=on&contacts=on` at 1280 × 720. Use the river shot, then a 47° camera at (1, 1.25, 8.1) looking at (2.85, 0.78, 5.6). Both views had mist density 0.055 and contacts 1 at 320 × 180. The two crops start at (810, 303) and (475, 451), sized 340 × 150 and 300 × 160 before doubling.

Tested in the live shader source with the scene clock held still. The noise was `fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))` throughout. No extra steps or reads. Repeating the unmodified views gave identical crop pixels.

- Mist used `ta + seg * noise` for all six intervals. The integration lengths and height integrals stayed unchanged. A second trial rotated the fraction by `i * 0.61803399` modulo one. Both put grain on the bank.
- Contacts offset the starting ray by `sunStep * (noise - 0.5) * 0.44` after the ground probes. The last axis has no subsequent blur. Moving contacts to the first axis and filtering them with the existing vertical taps softened detail without improving stability.
- For motion, translate the camera right 9 mm per frame for nine frames. In the crops, the change in the trial-minus-original residual between frames had RMS 0.88 levels for fog, 0.75 for rotated fog, 0.60 for contacts and 0.70 for filtered contacts, in 8-bit RGB. This measures changed pixels in motion, not perceptual shimmer.
- For throughput, render three warmup frames then 42 moving frames at 6 mm per frame, with a one-pixel readback at the boundaries. Medians of three runs were 40.0 to 40.0 fps for mist and 43.2 to 43.4 for contacts. These measure renderer throughput with the simulation paused.

## Picking

Seven posed figures, no hotspots. After 120 warmups, time 1,500 calls to `stage.pickTarget` per view with `performance.now()`. Use fractional parts of `(i+120) * (0.61803399, 0.41421356)` as viewport coordinates. On even picks map them into the central 24% of width and 60% of height. Results in milliseconds.

| View | Hits | Mean before / after | p95 before / after | Max before / after |
| --- | ---: | ---: | ---: | ---: |
| River | 47 | 16.22 / 0.12 | 24.8 / 0.4 | 41.7 / 1.5 |
| Gangway | 474 | 24.40 / 0.43 | 40.6 / 1.1 | 51.0 / 1.8 |
| Handover | 749 | 28.55 / 0.61 | 35.3 / 1.1 | 45.1 / 1.7 |

A separate paired test matched 270 fixed and 336 animated picks by target ID. Preparing 48-triangle runs took 32 ms once for the cast. Three-mesh-bvh 0.10.1 with indirect SkinnedMeshBVH took 115 ms to build and 0.07 ms per static pick, but refitting the cast took 83 ms per pose. Kept the runs.

## Cycles

Blender 5.3.0, headless. The Stage browser and server were stopped. Timed one full `pnpm props:build strongbox` per setting, including Meshopt. Used `/usr/bin/time -l` on the Blender child for maximum resident size. Times include startup and vary with machine load.

| CPU run | Seconds | Peak RSS, MiB |
| --- | ---: | ---: |
| Original strongbox | 57.75 | 573 |
| OIDN on AO and studio, accurate prefilter | 63.41 | 1,041 |
| Studio only, no prefilter, kept | 60.11 | 806 |
| Original swatches | 9.55 | 297 |
| Swatches, accurate prefilter | 10.54 | 1,000 |
| Swatches, no prefilter | 9.99 | 654 |
| Swatches, fast prefilter, kept | 10.12 | 577 |

The floor patch at (1050, 423), 138 × 64 on the studio sheet, went from 5.30 to 0.50 levels RMS against its four direct neighbours. The floor is cleaner and the lid looks slightly softer. The baked texture guides needed no prefilter. The procedural swatches still showed specks on the top of the wood without a prefilter.

The AO images compare the original with OIDN enabled only during the AO emission bake and studio render. Just 26 red texels differed by at most 4 levels. Rebuilding with bake denoising off gave the **same** pixels as the trial across every map. The differences from the first run were build variation. The gutters and crevices showed no new seams. UV overlap and out-of-bounds area stayed at zero. The original assembly and glTF sampler warnings remained.

The M3 was detected, but the first Metal build was stopped after 170 s waiting for kernel compilation. Blender plus compiler processes reached at least 2.5 GiB resident. A retry with kernel optimization off reached the same memory cutoff in 6 s. Neither yielded a completed GPU bake or a warm timing. Kept CPU rendering.
