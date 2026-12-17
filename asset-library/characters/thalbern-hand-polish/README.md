# Thalbern, hand polish trial

[Compare in the local Asset Library](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hand-polish&compare=1&lod=0&clip=Shoot&at=1.4). B switches to the current Hand sculpt. Select Rigid gear in version history for the original comparison. [Grip and draw](hands.webp) · [Cuff and Swing](hands-detail.webp) · [Distance levels](hands-lods.webp).

This local trial builds on `thalbern-scabbard` and supplies the meshes for the [Hand sculpt release](../thalbern-hand-sculpt/README.md). It has an empty cast and stays out of public sync. The earlier MPFB graft lost the wrist join and bent around the wrong knuckles.

The original plates label Rigid gear as Current (Hi3D). The biggest visible improvement is the nails in the left grip. The cuff still joins smoothly. The back of the curled hand changes little. The small meshes still have angular fingertips and a thin sliver at the little finger in LOD2.

## What changed

- The build reads the three checksum-pinned exports directly. It preserves the original 61 joints, weights, rest triangles, all tracks in 21 clips, four morph slots, vertex tints, gear and sockets. Only the two curl shapes receive new positions and normals. The correction also plays in Bow Idle. Open.R and Elbow.R are unchanged.
- In the posed mesh at 1.40 s, short and stretched edges share the correction with their neighbors. The wrist and a tight spot between the right index and middle finger stay fixed. The left fingers are fitted to the Stage grip profile in wrist space. At full detail 67 sampled vertices were inside the profile before fitting, zero after fitting. This measures vertices against the rotational profile before packing, not triangle clearance at every frame. At LOD1 and LOD2 the original contact band stays pinned. Projecting those sparse facets outward caused additional self-intersections. Seven and five vertices respectively remain inside the profile.
- The inverse skin transform takes the changes back into each original morph. The hand primitive uses sparse float deltas. The exporter reloads them and compares each copied attribute to the corrected source. The original body streams stay in place, with hand triangles removed from the index. UV splits duplicate vertices, and the shared edge retains the same positions, weights, tints, normals and corrective deltas.
- The hand map starts 43 mm beyond the wrist. The first 11 mm retain the source skin finish. The original color, tangent normals and material maps are sampled through the old UVs. The normal vectors are rotated to the new UV basis. The detail follows the original wrist-space finger curves. Nail beds, cuticles, knuckle warmth and grain fade out toward the wrist. The normal and color maps are 1024 square and roughness is 512 square, halved at LOD2. The split adds one material and one draw per visible pass. Uncompressed RGBA textures with mipmaps add about 12 MiB at each close level and 3 MiB at LOD2. The local WebP GLBs grow from 8.63 to 9.23, 1.58 to 1.92 and 0.95 to 1.09 MiB. No KTX2 siblings were created.

## Measurements

Blender 5.3 with armature and shape tracks active, Shoot at 1.40 s. Each cell gives the Rigid gear value followed by the trial. Stretch is the 99th percentile of each triangle’s most stretched edge. Shrinkage sums lost area relative to the rest patch. Pairs count nonadjacent intersections involving the hand over the rest mesh. They can include other body parts.

| Level | Hand | Stretch | Shrinkage | Pairs |
| --- | --- | --- | --- | --- |
| 0 | Left | 3.324 to 2.621 | 22.77% to 22.64% | 347 to 343 |
| 0 | Right | 2.787 to 2.115 | 29.98% to 29.34% | 432 to 426 |
| 1 | Left | 1.948 to 1.766 | 14.84% to 15.22% | 156 to 147 |
| 1 | Right | 2.441 to 1.517 | 28.84% to 29.04% | 174 to 172 |
| 2 | Left | 1.998 to 1.639 | 14.21% to 14.49% | 112 to 106 |
| 2 | Right | 1.746 to 1.400 | 28.98% to 29.27% | 108 to 104 |

[All 42 comparisons](measurements.json) cover both hands at Shoot samples 26, 28, 42, 46, 47 and 48 at 30 Hz and Bow Idle sample 0. Blender starts at frame 1. No increase in stretch or intersection counts. Shrinkage rises by up to 0.38 percentage points on reduced meshes.

The arm report measures unique indexed edges throughout Shoot. LOD0 still warns on both hands at 2.1× and 2.2×. The upper arm, shoulder, forearm and elbow warnings also occur on Rigid gear. The sampled mesh gate fails on both models. The new UV splits change its stride. The full rest triangle sets match at every level, including the original folds. The clip and weight checks pass.

## Rebuild

Run from this folder on the development Mac with the three original GLBs present. The setup puts Python dependencies in the system temporary directory. The scripts share the repo memory lock. No service keys are needed.

```sh
bash src/run.sh setup
bash src/run.sh build
bash src/run.sh verify
bash src/run.sh check
# With the local website on port 3000
bash src/run.sh proof
# With cached Hi3D rigs for Thalbern, Branka and Lyra
bash src/run.sh web
```

The check writes work/check.json. The proof toggles B in Chromium, checks clip, time and camera, and captures eight paired views. A third capture substitutes the geometry-only build to isolate texture changes in proof/texture.webp. For a shuffled review open proof/blind.webp before proof/answers.json. These files and the GLBs stay local. Run the following from the repo root.

```sh
pnpm assets:review thalbern-hand-polish --check-only
pnpm assets:arms thalbern-hand-polish Shoot
pnpm assets:arms thalbern-hand-polish Shoot --lod=1
pnpm assets:arms thalbern-hand-polish Shoot --lod=2
```

## New figures

Before rigging, mark the wrist and middle fingertip on a raw open hand in mesh coordinates. Run the free section check once per hand. For Thalbern these commands both show five substantial branches at 70% of the way down the hand. Inspect a suspicious count visually. A thumb, fused fingers, short fingertips or an inaccurate guide can change the count. The script never modifies a model or submits a rig.

```sh
node --import tsx ../../pipeline/handcheck.ts ../thalbern-hi3d/pilot/model.glb 0.24 0.057 0.020 0.274 -0.048 0.036
node --import tsx ../../pipeline/handcheck.ts ../thalbern-hi3d/pilot/model.glb -0.237 0.060 0.022 -0.271 -0.047 0.034
```

The double-sided web fans first appear when the old post-rig extra-finger repair closes the cuts. The optional `"handRepair": "webbing"` brief field replaces that closure with a single triangulated patch. It preserves the original choice of digit. The cached Thalbern test removes 12 and 20 loose points, with 57 and 54 replacement triangles. It leaves no duplicate faces on Thalbern or Lyra. Branka's indices stay unchanged. Test other figures in motion before making this the default.

Keep a pre-rig graft experimental. Only try a CC0 MPFB donor if the original hand is beyond repair. Save a separate fitted model beside the immutable raw file, inspect the wrist, count fingers and check UVs. Any later approved rigging run must submit that fitted file and key the cached rig to its hash. Measure all knuckle pivots against marked anatomy before retargeting. A new hand does not ensure accurate joint placement.

The trial inherits the [original figure](../thalbern-scabbard/README.md) and [polish sources and licenses](../thalbern-hi3d-polish/README.md#sources-and-licenses). The new unwrap uses xatlas. No third-party hand mesh or image was added.
