# WebGL2 passes and memory, 15 December 2026

[Matched frames and live cameras](http://localhost:3000/settings/realm-of-myr/assets?compare=rendering#webgl2). R rebuilds the other renderer at the current camera. H hides or shows controls and counters. The links pin resolution and open the played look with motion on.

## Before → After

Apple M3, 8 GB, Chrome 159 on Metal. Frozen played looks at 1440 × 900 CSS pixels on a 2× display. Balanced, High and Ultra ran at DPR 1, 1.5 and 2. The Inn shows the common room, the Gates the party, the Trail the ranger and the pier the crate.

| View | Tier | FPS | Sky ms | Scene ms | Post ms | Maps MiB | Targets MiB | RGB MAE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Inn | balanced | 59.9 → 60.6 | 5.67 → 0.61 | 12.06 → 7.99 | 3.10 → 2.78 | 580.9 → 528.6 | 45.1 → 35.0 | 0.0043 |
| Inn | high | 57.2 → 51.8 | 3.22 → 0.70 | 14.01 → 9.74 | 9.71 → 11.06 | 580.9 → 531.6 | 150.3 → 116.1 | 0.0006 |
| Inn | ultra | 28.1 → 28.1 | 9.54 → 8.44 | 21.49 → 26.50 | 11.16 → 9.98 | 580.9 → 531.6 | 429.3 → 347.7 | 0.0007 |
| Gates | balanced | 59.9 → 59.8 | 1.95 → 1.39 | 8.95 → 9.52 | 3.49 → 3.47 | 127.7 → 79.8 | 45.7 → 35.6 | 0.1697 |
| Gates | high | 42.6 → 41.6 | 2.10 → 1.13 | 14.93 → 14.35 | 13.37 → 13.15 | 127.7 → 69.4 | 150.3 → 116.1 | 0.1232 |
| Gates | ultra | 21.8 → 19.0 | 7.86 → 7.87 | 31.38 → 30.04 | 10.16 → 10.37 | 127.7 → 69.4 | 389.7 → 347.7 | 0.1057 |
| Trail | balanced | 59.9 → 59.9 | 2.21 → 0.59 | 6.71 → 6.92 | 4.63 → 5.57 | 44.1 → 24.6 | 45.1 → 35.2 | 0.0595 |
| Trail | high | 60.7 → 59.9 | 2.21 → 0.78 | 6.37 → 5.88 | 11.00 → 11.68 | 168.8 → 55.7 | 147.4 → 114.0 | 0.0665 |
| Trail | ultra | 34.4 → 33.5 | 8.17 → 7.45 | 13.68 → 14.47 | 13.15 → 11.18 | 168.8 → 55.7 | 420.2 → 341.1 | 0.0599 |
| Pier | balanced | 26.3 → 27.2 | 0.41 → 0.51 | 29.33 → 30.66 | 2.77 → 2.96 | 263.7 → 198.3 | 35.8 → 35.6 | 0.2528 |
| Pier | high | 12.7 → 13.6 | 0.81 → 0.55 | 60.51 → 60.99 | 9.22 → 8.73 | 263.7 → 201.3 | 128.0 → 116.1 | 0.1858 |

Material and target memory fell in every pair. High saved 33.4 to 34.2 MiB of targets in the three main shots. The Inn room had the biggest High sky saving, 2.52 ms. FPS was mixed. High gained 2.7 FPS at both the gate and checkpoint but lost 5.4 FPS in the common room. The largest drop was the Inn party on Ultra, 26.3 to 19.9 FPS. A single pass through the shots cannot establish a sustained FPS gain.

## GPU milliseconds

| View | Tier | Shadow | Mirror | Soft VFX | Focus | GTAO | Bloom | Output | AA | Paint | Impact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Inn | balanced | 0.00 → 0.00 | · | 0.27 → 0.27 | · | · | 0.63 → 0.57 | 0.44 → 0.44 | 1.24 → 1.22 | 0.80 → 0.56 | · |
| Inn | high | 0.00 → 0.00 | · | 0.81 → 0.91 | 1.17 → 1.52 | 1.86 → 1.87 | 1.23 → 1.13 | 1.11 → 1.53 | 3.01 → 3.71 | 1.33 → 1.29 | · |
| Inn | ultra | 0.00 → 0.00 | · | 4.13 → 3.99 | 1.40 → 1.71 | 3.87 → 2.36 | 1.62 → 1.82 | · | · | 4.27 → 4.09 | · |
| Gates | balanced | 0.00 → 0.00 | · | 0.43 → 0.42 | · | 0.19 → 0.19 | 0.52 → 0.51 | 0.81 → 0.83 | 1.05 → 1.25 | 0.91 → 0.69 | · |
| Gates | high | 0.00 → 0.00 | · | 0.61 → 0.76 | 3.38 → 3.42 | 3.12 → 3.15 | 1.04 → 1.09 | 1.51 → 1.48 | 2.91 → 2.66 | 1.41 → 1.35 | · |
| Gates | ultra | 0.00 → 0.00 | · | 4.04 → 4.01 | 1.91 → 2.05 | 3.10 → 3.13 | 1.37 → 1.40 | · | · | 3.79 → 3.79 | · |
| Trail | balanced | 0.00 → 0.00 | · | 0.92 → 0.74 | 1.31 → 2.08 | 0.26 → 0.28 | · | 0.91 → 0.83 | 1.33 → 1.42 | 0.82 → 0.95 | · |
| Trail | high | 0.00 → 0.00 | · | 1.47 → 1.77 | 2.32 → 1.93 | 3.08 → 3.34 | · | 1.23 → 1.47 | 2.81 → 3.18 | 1.56 → 1.76 | · |
| Trail | ultra | 0.00 → 0.00 | · | 5.95 → 6.18 | 3.73 → 4.97 | 5.97 → 3.72 | · | · | · | 3.45 → 2.49 | · |
| Pier | balanced | 0.00 → 0.00 | 3.27 → 3.12 | · | · | 0.04 → 0.11 | 0.35 → 0.42 | 0.52 → 0.56 | 1.29 → 1.32 | 0.57 → 0.56 | · |
| Pier | high | 0.00 → 0.00 | 6.30 → 7.02 | · | 0.80 → 0.88 | 1.01 → 1.00 | 0.77 → 0.65 | 1.54 → 1.60 | 3.71 → 3.04 | 1.38 → 1.56 | · |

A dot marks an inactive pass. Frozen shadows reused the live cache. The pier mirror value measures one reflection draw. Balanced normally throttles reflections. Post adds the individual medians from focus through impact. The scene replay excludes sky, mirror and soft effects. It keeps the frozen shadow cache. The sky runs against clear depth Before and the set depth After. The shader branches on sky direction, so the cost depends on the camera. The separate Ultra draws also resolve MSAA.

Chrome exposed `EXT_disjoint_timer_query_webgl2`. The live meter groups main-pass segments around the sky and shadows. It averages 15 detailed frames and samples the combined post chain separately every fourth frame. Metal intervals overlap. Adding the live readings can greatly exceed frame time. For these tables, `--passes` pauses the stage and submits one pass at a time on the settled camera. Each cell is a median of three elapsed queries, except the frozen shadow reading from the live timer. Waiting between submissions changes scheduling and can affect clock speed, buffer loads and resolves. The isolated figures cannot predict FPS.

## Other matched shots

| Set | Tier | Shot | FPS | Maps MiB | Targets MiB | RGB MAE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inn | balanced | party | 59.8 → 59.9 | 581.0 → 528.6 | 35.2 → 35.0 | 0.0819 |
| Inn | high | party | 48.1 → 44.4 | 581.0 → 531.6 | 128.0 → 116.1 | 0.0520 |
| Inn | ultra | party | 26.3 → 19.9 | 581.0 → 531.6 | 389.7 → 347.7 | 0.0389 |
| Gates | balanced | gate | 60.6 → 60.6 | 127.7 → 79.8 | 45.7 → 35.6 | 0.0002 |
| Gates | balanced | checkpoint | 59.9 → 59.9 | 127.7 → 79.8 | 45.7 → 35.6 | 0.1087 |
| Gates | high | gate | 52.6 → 55.3 | 127.7 → 69.4 | 150.3 → 116.1 | 0.0002 |
| Gates | high | checkpoint | 41.7 → 44.4 | 127.7 → 69.4 | 150.3 → 116.1 | 0.0824 |
| Gates | ultra | gate | 28.1 → 28.1 | 127.7 → 69.4 | 389.7 → 318.1 | 0.0001 |
| Gates | ultra | checkpoint | 20.9 → 20.9 | 127.7 → 69.4 | 389.7 → 347.7 | 0.0633 |
| Trail | balanced | trail | 60.8 → 59.9 | 44.1 → 24.6 | 45.1 → 35.2 | 0.0087 |
| Trail | high | trail | 59.9 → 59.9 | 168.8 → 55.7 | 147.4 → 114.0 | 0.0081 |
| Trail | ultra | trail | 33.6 → 35.3 | 168.8 → 55.7 | 420.2 → 341.1 | 0.0071 |
| Pier | balanced | river | 29.9 → 29.9 | 263.7 → 198.3 | 35.8 → 35.6 | 0.0075 |
| Pier | high | river | 15.4 → 15.4 | 263.7 → 201.3 | 128.0 → 116.1 | 0.0052 |

One sweep per mode. The verifier profiled during a 1.4 s settle, disabled queries, counted frames for 1.1 s and captured the canvas directly. FPS varied with load and the display cap. Before also switches off the earlier room culling, batching, model LOD and texture work. The frame numbers cannot isolate any one change.

All 25 cameras matched in position, quaternion and field of view. Mean absolute RGB difference averaged 0.0597 levels out of 255 across the 25 pairs. Both runs passed 92/92 visible cast checks. Minimum light was 52 against a floor of 45. All shader programs ran. The 2160 × 1350 High frames and 440 × 260 crops doubled with nearest-neighbour sampling are lossless WebPs. Crop origins were (630,472), (725,271), (835,238) and (820,468) in table order.

In the Asset Library, all 16 images decoded at their stated sizes at 390 and 1440 CSS pixels. All eight live cameras loaded without console errors. H hid and restored the HUD. R kept position, target and field of view on all four main shots. Changing just sky order with the camera and grain frozen changed zero pixels at the Inn, Gates, Trail, crate, river and painted Trail. The pier checks refreshed the planar reflection. The transparent dome and backdrops still follow the opaque queue. The PMREM scene has its own sky mesh and no set geometry.

## Storage and lifetimes

Material maps count each scene texture object once, including loaded fallback levels. The estimate uses compressed mip byte lengths or RGBA pixels and mip levels. Target MiB counts allocated pipeline framebuffers with their colour and depth attachments, including the resolve and requested samples. It excludes external shadow maps, mirrors, probes, the browser back buffer, padding and driver overhead. The verifier’s older `bytes` field tracks immutable WebGL storage and overlaps these estimates.

- The scene retains its own depth. A frame starts with the same composer writer and frees unused buffers. The first writer can hold soft depth until post starts. Without a writer, soft depth uses R16F.
- Bloom extracts into the first vertical target before the first horizontal blur reads it. The vertical blur overwrites it afterward. GTAO needs separate blur storage while sampling the source. The SMAA edge pass needs only RG.
- Kuwahara reuses the horizontal tensor scratch after the vertical blur. The tensor and filtered colour survive through the final paint draw. Both mask attachments use R8.

## Texture review

The Inn and Gates use lod1 for the ensemble. The Trail already had both Thalbern copies. The Balanced pier close-up showed bands in the wood at lod1. Keeping lod0 brought RGB MAE from 2.4315 down to 0.2528. Mobile keeps its smaller original lod1. [Packing instructions](../README.md#gpu-texture-copies). All four new siblings remain local until the asset sync. The fallback GLBs are unchanged.

| Asset | Original bytes | UASTC GLB bytes |
| --- | ---: | ---: |
| Lyra lod1 | 729244 | 2319944 |
| Milos lod1 | 1068812 | 2743740 |
| Poppen lod1 | 941352 | 3131516 |
| Strongbox lod0 | 883976 | 3635764 |

The GPU replay checked sRGB albedo and untagged normal, metalness, roughness and AO channels on compressed materials. The three characters have 1K maps plus smaller face textures. The strongbox uses three 1K maps at lod0. The larger files trade download size for lower texture memory.

## Repeat

Start the site and one hardware Chrome on debugging port 9478 as described in `scripts/stage-verify.ts`. Repeat with `opt=after`. Run the same commands with `--passes` added for the isolated timings. The isolated run skips image and light capture.

```sh
export STAGE_BASE=http://localhost:3000
opt=before
STAGE_OUT=test-results/webgl/$opt pnpm exec node scripts/heavy-lock.mjs stage-verify -- tsx scripts/stage-verify.ts \
  --opt=$opt --look=play --geometry --tiers=balanced,high,ultra \
  --stagings=welcome-to-kordavos/the-dragonbone-inn,welcome-to-kordavos/the-gates-of-kordavos,the-midnight-summons/broken-silence \
  --shots=room,party,gate,checkpoint,trail,ranger
STAGE_OUT=test-results/webgl/pier-$opt pnpm exec node scripts/heavy-lock.mjs stage-verify -- tsx scripts/stage-verify.ts \
  --opt=$opt --look=play --geometry --tiers=balanced,high --staging=covert-cargo/the-transaction --shots=crate,river
```
