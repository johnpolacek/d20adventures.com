# Geometry and texture detail, 14 December 2026

[Matched frames and live cameras](http://localhost:3000/settings/realm-of-myr/assets?compare=rendering). Press R in a live view to reload the same scene at the current position, target and lens. H hides the controls. Give the new renderer time to warm up. The browser disposes the old Stage first to avoid holding two sets of textures on an 8 GB Mac.

## Method

Baseline taken before editing the renderer. Played sets, frozen motion, Chrome on Apple M3 with 8 GB, 1440 × 900 CSS pixels, display scale 2. The verifier settles each cut for 900 ms and samples frame rate for 1.1 seconds. One run each way. Build time is Stage.buildMs once per load. The frame rate can hit the display cap and varies with dev server load, shader compilation and temperature. Treat small changes as noise.

To repeat, start the local site and one hardware Chrome with remote debugging on port 9478. Run once with each value of opt, using a fresh tab. The original capture used the same counters injected over CDP before navigation. The checked-in meter rounds compressed mip tails to whole blocks.

```sh
opt=before
STAGE_BASE=http://localhost:3000 STAGE_OUT=test-results/geom-opt-$opt \
  pnpm exec tsx scripts/stage-verify.ts --look=play --tiers=balanced,high,ultra \
  --stagings=welcome-to-kordavos/the-gates-of-kordavos,welcome-to-kordavos/the-dragonbone-inn,the-midnight-summons/broken-silence \
  --geometry --opt=$opt
```

The tables estimate live immutable WebGL texture storage from texStorage2D allocations and deletions, including cube faces, mip chains and render targets. Formats without a specific size use four bytes per pixel. Driver allocation, padding, back buffers, geometry and process memory are outside this estimate. The live HUD counts renderer textures and estimates material maps only, once per texture object. It includes loaded fallback levels. Neither number is a reading of total device VRAM.

## What changed

- The Stage flag `optimized` selects the new path at construction. The legacy path keeps whole-material merges, cloned props, original WebP or PNG maps and the old cast selection. `roomCulling` also has a separate switch.
- Outdoor solid materials use a 32 m XZ grid. Coalesce small batches below 24,000 vertices to limit extra draws. Leave transparent surfaces, mirrors and single-room interiors together. Flat typed arrays still feed the sight grid and floor, with upload buffers released where safe. Keep `static:<material>` on every piece. Tree and prop replacements traverse every match, shared shader lookups still find the material, and the stones preview now restores all matches.
- Multi-room interiors partition contained pieces by room with a 12,000 vertex cutoff. A full partition, paired door anchors and authored opening bounds establish an edge. Windows and even closed doors count as possible openings. Unknown links stay visible. Shared geometry, lights and actors remain available. The mask wraps the camera pass only. Restore visibility for shadow bakes, leave probes and mirrors outside the mask, and bypass it for overhead views, cutaways, outside cameras and uncached shadows.
- Repeated single-mesh props instance per room with the original holder, nonuniform scale and quantized child transform. Balanced uses lod1 where available. The charted globe stays separate. High and Ultra keep close prop detail.
- Balanced outdoor ensembles prefetch lod2. Switch beyond 20 m and below 8% of frame height. Return inside 16 m or above 10.5%. Keep speakers and camera subjects at the near level. Shared animated bones preserve clip time while each skin keeps its own inverse bind matrices. No model load on a cut. Posed bounds reuse the bone boxes used for picking. Morph rigs stay conservative.
- GLB color and data maps use up to 4× anisotropy. The per-renderer KTX2 loader uses the local Three.js Basis worker and WASM with at most two workers. Keep original files for legacy, unsupported hardware and failed transcodes. See [packing instructions](../README.md#gpu-texture-copies). The TypeScript step runs after the Python prop export so Blender keeps producing the fallback unchanged.

## Download cost

The Mac had no system KTX encoder. The pinned npm Basis binary produced UASTC with Zstandard and mips for color, faces, normals and packed channels. These are separate, locally generated files. Only reviewed siblings are requested. Publish the six siblings with the asset sync and the transcoder with the stage sync.

| Asset | Original bytes | KTX2 GLB bytes |
|---|---:|---:|
| Barrel lod0 | 731856 | 3270484 |
| Barrel lod1 | 187160 | 895796 |
| Branka lod1 | 1180780 | 3271864 |
| Garlan lod1 | 1197580 | 3308932 |
| Thalbern lod1 | 1568828 | 5999180 |
| Thalbern lod0 | 8669444 | 36326204 |
| Total | 13535648 | 53072460 |

Thalbern’s six High maps went from an estimated 150.8 MiB of RGBA with mips to 37.7 MiB of decoded GPU blocks, measured by summing 39,535,040 bytes of compressed mip data. High Trail storage dropped 113.1 MiB. At the first settled shot the texture upload calls took 344.6 ms before and 155.0 ms after. This excludes network time, decode time outside WebGL and GPU completion. Blocking the KTX2 request loaded the original lod0 file with 4× anisotropy and no shader errors.

## Results and limits

The largest FPS change was in the Inn on High and Ultra. High went from 50.5 to 58.7 FPS and Ultra went from 26.1 to 34.3. Inn High averaged 190k triangles, down from 233k. At the barrel the same view drew 134,412 triangles instead of 203,362. The view through the door went from 187,528 triangles to 122,842.

The Gates traded more calls for fewer triangles. Balanced drew 8.3% fewer triangles. High went from 51.7 to 50.6 FPS. The whole city fits in the aerial review shot, so triangle count there stayed at 1,455,085 while calls rose from 133 to 149. The Trail kept the same triangle count. High was already at 60 FPS. Ultra Trail build time rose by 16.8 ms. Texture storage fell in all nine combinations. Disk size and an extra load when switching live are the main costs.

## Regression checks

- 72/72 paired shot cameras matched exactly in position, quaternion and lens. Both runs passed 144/144 visible cast-light checks, minimum 66 against the floor of 45. No new hidden cast. In both runs the Gates twoshot occluded 1749307435667 on all three tiers. No shader or budget failures.
- The four extra cameras and the ranger portrait also matched in position, target and lens. Five High pairs have 2160 × 1350 originals and nearest-neighbor 2× crops of 440 × 260 pixels. All 20 lossless WebPs decoded byte-for-byte to the source RGB. The browser loaded every image and all nine table rows. At 390 px the table scrolls within the page.
- Mean absolute difference per RGB channel on a 0–255 scale was 0.0002 for the city, 0.0001 at the doorway, 0.239 for the barrel and 0.269 on the face. Across 72 shots and four extra views the largest was 0.395, the Balanced bar view with lod1 barrel staves. Balanced changes the barrel shading visibly. No missing parts, new seams, face banding or lost bevels seen in the reviewed High crops. These images compare the renderers, so texture differences are expected.
- Balanced Inn with motion off, 720 × 450. Compared WebGL pixels with the room mask enabled and bypassed at 16 yaw angles from each of two rooms. The mask hid geometry at 16 of 32 angles. All 32 pairs matched exactly. Repeated for all 12 Inn camera presets and 21 director buttons with the first two actors. All 33 pairs matched, including 27 where the mask hid batches. This samples cuts and settled views, not every frame of every possible moving take.
- Static shadow bakes held at three in the Inn and one at the Gates over 32 rotations each. No shadow pops observed. Five Gates rigs selected lod2 at the Balanced ramparts and returned to the near skin at the checkpoint. An additional High Inn room check found ten lights, three shadow spots, bounce and reflections.
- Dragged each live camera, then switched After → Before → After at the Balanced ramparts, High barrel and High face. Maximum coordinate or lens error 2.23 × 10⁻¹⁶. One canvas after each switch, previous WebGL context lost, no page or shader errors. The Inn links pin the played inn-firelight build. The library otherwise opens the dusk preview.
- The site typecheck excludes the ignored character work/repro directory, where a local symlink duplicated pipeline sources. The actual pipeline remains checked.

The raw PNGs and console logs were scratch and were deleted on 2026-12-23. The summary lives in `asset-library/comparisons/rendering/` and the pairs in the public bucket under the same path. Crop origins in source pixels are city (570, 498), common room (940, 510), doorway (877, 511), barrel (656, 398) and face (843, 425). Review camera definitions are in `asset-library/scene.ts`.

## Mean across shots

| Set | Tier | FPS | Calls | k triangles | Build ms | Texture MiB |
|---|---|---:|---:|---:|---:|---:|
| Gates | balanced | 60.1 → 60.2 | 104.7 → 112.3 | 1254 → 1150 | 804.0 → 382.2 | 166.3 → 133.8 |
| Gates | high | 51.7 → 50.6 | 119.3 → 129.0 | 1254 → 1184 | 345.9 → 343.4 | 274.6 → 244.2 |
| Gates | ultra | 30.4 → 31.2 | 118.3 → 128.0 | 1254 → 1184 | 407.0 → 341.6 | 294.8 → 264.3 |
| Inn | balanced | 60.3 → 60.0 | 63.0 → 59.9 | 233 → 184 | 397.2 → 345.9 | 737.3 → 703.8 |
| Inn | high | 50.5 → 58.7 | 79.0 → 75.9 | 233 → 190 | 277.7 → 263.6 | 749.6 → 719.1 |
| Inn | ultra | 26.1 → 34.3 | 78.0 → 74.9 | 233 → 190 | 383.5 → 326.2 | 766.9 → 736.4 |
| Trail | balanced | 59.8 → 60.3 | 18.6 → 18.6 | 1454 → 1454 | 206.8 → 188.7 | 156.8 → 137.2 |
| Trail | high | 60.0 → 60.0 | 20.6 → 20.6 | 1634 → 1634 | 127.5 → 133.3 | 389.8 → 276.7 |
| Trail | ultra | 48.5 → 51.3 | 19.6 → 19.6 | 1634 → 1634 | 126.1 → 142.9 | 407.1 → 294.0 |

## WebGL uploads

Cumulative CPU milliseconds at the first settled shot, including all textures loaded during startup and the warm-up. Each cell gives texImage2D / texSubImage2D / compressedTexSubImage2D. Chrome queues GPU work asynchronously. These are API call timings.

| Set | Tier | Before | After |
|---|---|---:|---:|
| Gates | balanced | 1.1 / 78.9 / 0.0 | 0.1 / 50.2 / 0.1 |
| Gates | high | 0.1 / 89.3 / 0.0 | 0.3 / 66.7 / 2.3 |
| Gates | ultra | 0.0 / 80.4 / 0.0 | 0.1 / 70.8 / 2.5 |
| Inn | balanced | 0.1 / 1639.9 / 0.0 | 0.1 / 969.7 / 0.5 |
| Inn | high | 0.0 / 1028.5 / 0.0 | 0.1 / 988.3 / 0.6 |
| Inn | ultra | 0.1 / 1154.5 / 0.0 | 0.0 / 1067.4 / 2.0 |
| Trail | balanced | 0.1 / 138.7 / 0.0 | 0.0 / 127.8 / 0.7 |
| Trail | high | 0.0 / 344.6 / 0.0 | 0.0 / 146.1 / 8.8 |
| Trail | ultra | 0.4 / 350.6 / 0.0 | 0.1 / 135.3 / 9.2 |

## Per-shot log

Geometries and textures are counts from renderer.info.memory. Light is the verifier’s brightest tenth threshold for each visible cast crop. A dash means no qualifying crop.

| Set | Tier | Shot | FPS | Calls | Triangles | Geometries | Textures | MiB | Cast light |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| Gates | balanced | gate | 59.9 → 60.6 | 120 → 131 | 1339439 → 1261102 | 123 → 137 | 74 → 69 | 166.1 → 102.7 | – |
| Gates | balanced | queue | 60.7 → 59.8 | 118 → 126 | 1281241 → 1170772 | 123 → 137 | 74 → 69 | 166.1 → 102.7 | – |
| Gates | balanced | checkpoint | 59.9 → 60.6 | 97 → 106 | 1175339 → 1062571 | 123 → 147 | 75 → 90 | 166.3 → 146.2 | garlan 183→184<br>branka 194→194<br>1749159962941 177→177<br>1749307435667 173→173<br>milos 186→186 |
| Gates | balanced | ramparts | 59.9 → 59.8 | 105 → 112 | 1377267 → 1217006 | 123 → 147 | 78 → 93 | 166.3 → 146.2 | – |
| Gates | balanced | party | 59.9 → 60.8 | 94 → 101 | 1110437 → 1088284 | 123 → 147 | 78 → 93 | 166.3 → 146.2 | branka 178→178<br>1749159962941 162→162<br>1749307435667 162→162<br>milos 158→158 |
| Gates | balanced | twoshot | 60.5 → 59.8 | 95 → 101 | 1255069 → 1112191 | 123 → 147 | 78 → 93 | 166.3 → 146.2 | branka 158→158 |
| Gates | balanced | close | 59.9 → 59.8 | 104 → 109 | 1242023 → 1137921 | 123 → 147 | 78 → 93 | 166.3 → 146.2 | garlan 159→159 |
| Gates | high | gate | 59.9 → 59.8 | 134 → 150 | 1339453 → 1339453 | 123 → 142 | 87 → 87 | 274.5 → 244.0 | – |
| Gates | high | queue | 60.8 → 59.9 | 132 → 145 | 1281255 → 1249123 | 123 → 142 | 87 → 87 | 274.5 → 244.0 | – |
| Gates | high | checkpoint | 45.3 → 46.2 | 112 → 121 | 1175354 → 1062586 | 123 → 142 | 88 → 88 | 274.6 → 244.2 | garlan 185→185<br>branka 197→197<br>1749159962941 181→181<br>1749307435667 174→174<br>milos 189→189 |
| Gates | high | ramparts | 59.9 → 59.8 | 119 → 131 | 1377281 → 1286949 | 123 → 142 | 91 → 91 | 274.7 → 244.2 | – |
| Gates | high | party | 47.2 → 42.6 | 109 → 116 | 1110452 → 1088299 | 123 → 142 | 91 → 91 | 274.7 → 244.2 | branka 179→179<br>1749159962941 162→162<br>1749307435667 162→162<br>milos 158→158 |
| Gates | high | twoshot | 45.4 → 43.5 | 110 → 116 | 1255084 → 1112206 | 123 → 142 | 91 → 91 | 274.7 → 244.2 | branka 157→158 |
| Gates | high | close | 43.6 → 42.4 | 119 → 124 | 1242038 → 1146344 | 123 → 142 | 91 → 91 | 274.7 → 244.2 | garlan 162→162 |
| Gates | ultra | gate | 35.4 → 36.3 | 133 → 149 | 1339452 → 1339452 | 123 → 142 | 85 → 85 | 272.0 → 241.5 | – |
| Gates | ultra | queue | 38.0 → 38.1 | 131 → 144 | 1281254 → 1249122 | 123 → 142 | 85 → 85 | 272.0 → 241.5 | – |
| Gates | ultra | checkpoint | 27.2 → 28.0 | 111 → 120 | 1175353 → 1062585 | 123 → 142 | 88 → 88 | 291.9 → 261.5 | garlan 186→186<br>branka 197→197<br>1749159962941 181→181<br>1749307435667 174→174<br>milos 189→189 |
| Gates | ultra | ramparts | 35.4 → 35.3 | 118 → 130 | 1377280 → 1286948 | 123 → 142 | 91 → 91 | 292.0 → 261.5 | – |
| Gates | ultra | party | 26.3 → 27.2 | 108 → 115 | 1110451 → 1088298 | 123 → 142 | 93 → 93 | 311.8 → 281.3 | branka 179→179<br>1749159962941 162→162<br>1749307435667 162→162<br>milos 158→158 |
| Gates | ultra | twoshot | 26.3 → 27.2 | 109 → 115 | 1255083 → 1112205 | 123 → 142 | 93 → 93 | 311.8 → 281.3 | branka 157→158 |
| Gates | ultra | close | 24.5 → 26.3 | 118 → 123 | 1242037 → 1146343 | 123 → 142 | 93 → 93 | 311.8 → 281.3 | garlan 163→163 |
| Inn | balanced | room | 60.6 → 59.8 | 93 → 88 | 333838 → 280634 | 101 → 98 | 120 → 110 | 736.2 → 684.7 | bard 123→123<br>patron-merchant 118→118<br>patron-farmer 108→108<br>patron-sailor 80→80<br>patron-traveller 82→82<br>patron-hooded 89→89<br>patron-hooded-b 117→117<br>beric 106→106 |
| Inn | balanced | hearth | 60.7 → 59.9 | 73 → 67 | 289132 → 208722 | 101 → 98 | 127 → 117 | 736.9 → 685.4 | patron-hooded 134→134 |
| Inn | balanced | skull | 60.8 → 59.8 | 57 → 50 | 274364 → 193242 | 101 → 98 | 129 → 119 | 737.2 → 685.7 | – |
| Inn | balanced | bar | 60.7 → 60.5 | 65 → 59 | 196522 → 119164 | 101 → 98 | 129 → 119 | 737.2 → 685.7 | patron-hooded-b 87→87 |
| Inn | balanced | table | 59.9 → 59.8 | 57 → 60 | 195992 → 202420 | 106 → 109 | 129 → 129 | 737.2 → 712.7 | branka-stoneveil 96→96<br>1749159962941 91→91<br>1749307435667 119→119<br>milos-radan 99→99<br>bram 123→123 |
| Inn | balanced | door | 59.9 → 59.8 | 64 → 66 | 205606 → 204405 | 106 → 109 | 130 → 130 | 737.4 → 712.9 | branka-stoneveil 119→119<br>1749159962941 92→92<br>1749307435667 128→128<br>patron-farmer 108→108<br>patron-sailor 100→100 |
| Inn | balanced | stairs | 60.7 → 59.8 | 66 → 64 | 223324 → 189171 | 106 → 109 | 130 → 130 | 737.4 → 712.9 | milos-radan 160→160<br>bram 152→152<br>beric 77→77<br>eamon 94→94 |
| Inn | balanced | backroom | 60.7 → 60.6 | 46 → 42 | 146988 → 71792 | 106 → 109 | 131 → 131 | 737.6 → 713.1 | – |
| Inn | balanced | darkCorner | 60.7 → 59.8 | 55 → 49 | 242274 → 161864 | 106 → 109 | 131 → 131 | 737.6 → 713.1 | patron-hooded 78→78<br>patron-hooded-b 104→104 |
| Inn | balanced | bram | 59.4 → 59.8 | 64 → 61 | 223320 → 184636 | 106 → 109 | 131 → 131 | 737.6 → 713.1 | beric 111→111<br>eamon 138→138 |
| Inn | balanced | party | 59.9 → 59.8 | 55 → 58 | 195594 → 202022 | 106 → 109 | 131 → 131 | 737.6 → 713.1 | branka-stoneveil 109→109<br>1749159962941 107→107<br>1749307435667 132→132<br>milos-radan 102→102<br>bram 84→84 |
| Inn | balanced | bardShot | 59.9 → 60.7 | 61 → 55 | 270288 → 189878 | 106 → 109 | 131 → 131 | 737.6 → 713.1 | bard 82→82 |
| Inn | high | room | 52.6 → 59.8 | 109 → 104 | 333854 → 289058 | 101 → 98 | 134 → 124 | 748.6 → 700.1 | bard 122→122<br>patron-merchant 118→118<br>patron-farmer 105→105<br>patron-sailor 79→79<br>patron-traveller 80→80<br>patron-hooded 89→89<br>patron-hooded-b 119→119<br>beric 103→103 |
| Inn | high | hearth | 49.9 → 61.6 | 89 → 83 | 289148 → 208738 | 101 → 98 | 141 → 131 | 749.2 → 700.8 | patron-hooded 134→134 |
| Inn | high | skull | 47.2 → 58.9 | 73 → 66 | 274380 → 193258 | 101 → 98 | 143 → 133 | 749.5 → 701.1 | – |
| Inn | high | bar | 43.6 → 60.6 | 81 → 75 | 196538 → 127588 | 101 → 98 | 143 → 133 | 749.5 → 701.1 | patron-hooded-b 84→84 |
| Inn | high | table | 47.2 → 55.2 | 73 → 76 | 196008 → 210844 | 106 → 109 | 143 → 143 | 749.5 → 728.1 | branka-stoneveil 95→95<br>1749159962941 88→88<br>1749307435667 119→118<br>milos-radan 98→98<br>bram 124→124 |
| Inn | high | door | 54.4 → 59.8 | 80 → 82 | 205622 → 212829 | 106 → 109 | 144 → 144 | 749.7 → 728.3 | branka-stoneveil 119→119<br>1749159962941 91→91<br>1749307435667 128→128<br>patron-farmer 110→110<br>patron-sailor 100→100 |
| Inn | high | stairs | 50.8 → 59.8 | 82 → 80 | 223340 → 199697 | 106 → 109 | 144 → 144 | 749.7 → 728.3 | milos-radan 161→161<br>bram 153→153<br>beric 75→75<br>eamon 94→94 |
| Inn | high | backroom | 56.2 → 60.7 | 62 → 58 | 147004 → 82318 | 106 → 109 | 145 → 145 | 749.9 → 728.4 | – |
| Inn | high | darkCorner | 59.8 → 59.8 | 71 → 65 | 242290 → 161880 | 106 → 109 | 145 → 145 | 749.9 → 728.4 | patron-hooded 76→76<br>patron-hooded-b 102→102 |
| Inn | high | bram | 46.2 → 56.2 | 80 → 77 | 223336 → 195162 | 106 → 109 | 145 → 145 | 749.9 → 728.4 | beric 110→110<br>eamon 142→142 |
| Inn | high | party | 42.6 → 50.8 | 71 → 74 | 195610 → 210446 | 106 → 109 | 145 → 145 | 749.9 → 728.4 | branka-stoneveil 108→108<br>1749159962941 106→106<br>1749307435667 131→131<br>milos-radan 101→101<br>bram 83→83 |
| Inn | high | bardShot | 56.0 → 61.5 | 77 → 71 | 270304 → 189894 | 106 → 109 | 145 → 145 | 749.9 → 728.4 | bard 81→81 |
| Inn | ultra | room | 31.7 → 36.3 | 108 → 103 | 333853 → 289057 | 101 → 98 | 134 → 124 | 765.9 → 717.4 | bard 123→123<br>patron-merchant 120→120<br>patron-farmer 109→109<br>patron-sailor 79→79<br>patron-traveller 82→82<br>patron-hooded 90→90<br>patron-hooded-b 120→120<br>beric 103→103 |
| Inn | ultra | hearth | 21.8 → 34.4 | 88 → 82 | 289147 → 208737 | 101 → 98 | 141 → 131 | 766.5 → 718.1 | patron-hooded 135→135 |
| Inn | ultra | skull | 24.5 → 31.4 | 72 → 65 | 274379 → 193257 | 101 → 98 | 143 → 133 | 766.9 → 718.4 | – |
| Inn | ultra | bar | 21.8 → 32.6 | 80 → 74 | 196537 → 127587 | 101 → 98 | 143 → 133 | 766.9 → 718.4 | patron-hooded-b 85→85 |
| Inn | ultra | table | 19.9 → 29.9 | 72 → 75 | 196007 → 210843 | 106 → 109 | 143 → 143 | 766.9 → 745.4 | branka-stoneveil 97→97<br>1749159962941 90→90<br>1749307435667 120→120<br>milos-radan 99→99<br>bram 124→124 |
| Inn | ultra | door | 26.3 → 35.4 | 79 → 81 | 205621 → 212828 | 106 → 109 | 144 → 144 | 767.1 → 745.6 | branka-stoneveil 121→121<br>1749159962941 94→94<br>1749307435667 130→130<br>patron-farmer 110→110<br>patron-sailor 101→101 |
| Inn | ultra | stairs | 26.3 → 33.5 | 81 → 79 | 223339 → 199696 | 106 → 109 | 144 → 144 | 767.1 → 745.6 | milos-radan 161→161<br>bram 154→154<br>beric 75→75<br>eamon 94→94 |
| Inn | ultra | backroom | 31.8 → 41.7 | 61 → 57 | 147003 → 82317 | 106 → 109 | 145 → 145 | 767.2 → 745.7 | – |
| Inn | ultra | darkCorner | 32.6 → 41.7 | 70 → 64 | 242289 → 161879 | 106 → 109 | 145 → 145 | 767.2 → 745.7 | patron-hooded 77→77<br>patron-hooded-b 103→103 |
| Inn | ultra | bram | 21.7 → 29.9 | 79 → 76 | 223335 → 195161 | 106 → 109 | 145 → 145 | 767.2 → 745.7 | beric 111→111<br>eamon 143→143 |
| Inn | ultra | party | 23.6 → 28.1 | 70 → 73 | 195609 → 210445 | 106 → 109 | 145 → 145 | 767.2 → 745.7 | branka-stoneveil 109→109<br>1749159962941 108→107<br>1749307435667 132→132<br>milos-radan 102→102<br>bram 84→84 |
| Inn | ultra | bardShot | 31.7 → 37.1 | 76 → 70 | 270303 → 189893 | 106 → 109 | 145 → 145 | 767.2 → 745.7 | bard 80→80 |
| Trail | balanced | trail | 59.8 → 59.8 | 19 → 19 | 1454216 → 1454216 | 32 → 36 | 47 → 47 | 156.8 → 137.2 | thalbern 67→67 |
| Trail | balanced | clearing | 59.9 → 60.6 | 18 → 18 | 1454214 → 1454214 | 32 → 36 | 47 → 47 | 156.8 → 137.2 | – |
| Trail | balanced | oak | 59.8 → 59.8 | 18 → 18 | 1454214 → 1454214 | 32 → 36 | 47 → 47 | 156.8 → 137.2 | – |
| Trail | balanced | ranger | 59.8 → 60.6 | 19 → 19 | 1454216 → 1454216 | 32 → 36 | 47 → 47 | 156.8 → 137.2 | thalbern 70→70 |
| Trail | balanced | walking | 59.8 → 60.7 | 19 → 19 | 1454216 → 1454216 | 32 → 36 | 47 → 47 | 156.8 → 137.2 | thalbern 75→76 |
| Trail | high | trail | 59.8 → 59.8 | 21 → 21 | 1633970 → 1633970 | 32 → 36 | 49 → 49 | 389.8 → 276.7 | thalbern 66→66 |
| Trail | high | clearing | 59.8 → 59.8 | 20 → 20 | 1633968 → 1633968 | 32 → 36 | 49 → 49 | 389.8 → 276.7 | – |
| Trail | high | oak | 59.8 → 59.8 | 20 → 20 | 1633968 → 1633968 | 32 → 36 | 49 → 49 | 389.8 → 276.7 | – |
| Trail | high | ranger | 60.7 → 60.7 | 21 → 21 | 1633970 → 1633970 | 32 → 36 | 49 → 49 | 389.8 → 276.7 | thalbern 71→71 |
| Trail | high | walking | 59.8 → 59.8 | 21 → 21 | 1633970 → 1633970 | 32 → 36 | 49 → 49 | 389.8 → 276.7 | thalbern 75→75 |
| Trail | ultra | trail | 48.0 → 48.0 | 20 → 20 | 1633969 → 1633969 | 32 → 36 | 49 → 49 | 407.1 → 294.0 | thalbern 70→70 |
| Trail | ultra | clearing | 50.7 → 52.6 | 19 → 19 | 1633967 → 1633967 | 32 → 36 | 49 → 49 | 407.1 → 294.0 | – |
| Trail | ultra | oak | 54.3 → 54.5 | 19 → 19 | 1633967 → 1633967 | 32 → 36 | 49 → 49 | 407.1 → 294.0 | – |
| Trail | ultra | ranger | 44.4 → 50.7 | 20 → 20 | 1633969 → 1633969 | 32 → 36 | 49 → 49 | 407.1 → 294.0 | thalbern 72→72 |
| Trail | ultra | walking | 45.3 → 50.8 | 20 → 20 | 1633969 → 1633969 | 32 → 36 | 49 → 49 | 407.1 → 294.0 | thalbern 76→76 |

## Repository checks

| Command | Result |
|---|---|
| `pnpm --filter @d20/stage test` | 136 passed |
| `pnpm --filter @d20/stage check` | Passed |
| `pnpm exec tsx --test asset-library/*.test.ts` | 25 passed |
| `pnpm stage:plans:check` | 41 sets, 69 encounters up to date |
| `pnpm stage:check` | 41 sets, 68 stagings, 4,857 views, 4,038 moved, 0 hidden |
| `pnpm stage:director` | 17 passed |
| `pnpm packages:check` | All four adventures gathered |
| `pnpm typecheck` | Passed, including 87 drawn and 13 handmade icons and the Vercel guard |

Four existing material warnings remain. The Inn floor is outside the varnished wood ranges for roughness, clearcoat and clearcoat roughness. The morning ceiling is outside the unfinished wood roughness range. The CLI also warns about Three.js CommonJS imports.
