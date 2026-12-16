# Thalbern, SkinTokens

**The [in-game figure](../thalbern-scabbard/README.md) builds on this seed 17 version.** It was selected for the shoulders. Polished remains the previous version. The knee surface shrinks less with the trial, but the silhouette changes little. The left thigh attachment bends, the raised shoulder pinches and the right sleeve collapses in Shoot. Three of the six takes pulled a long spike out of the left thigh in Sprint. None improved all four joints.

[Compare in the local Asset Library](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-skintokens&compare=1&lod=0&clip=Sprint&at=0.5). Press B for Polished at the same frame. Inspect Sprint at 0.50 s, Dodge at 0.27 s and 0.73 s, and Shoot at 1.10 s.

[Polished versus trial](results/polished.webp) · [52-bone source versus the same take](results/original.webp) · [All shoulders](results/shoulders.webp) · [All knees](results/knees.webp)

## Results

Each cell shows Polished followed by the library trial, seed 17. For each joint Blender sampled both sides at their own maximum bends. Means combine the two sides. Counts sum them.

| Joint | Surface shrinkage | P99 edge stretch | Hull retained | New intersecting triangle pairs |
| --- | --- | --- | --- | --- |
| Shoulder | 15.0% to 23.5% | 2.14x to 2.81x | 105.7% to 90.3% | 833 to 398 |
| Elbow | 18.3% to 19.5% | 1.90x to 2.86x | 66.6% to 63.3% | 597 to 1,450 |
| Hip | 30.3% to 15.7% | 3.17x to 2.66x | 58.0% to 57.7% | 2,101 to 2,628 |
| Knee | 15.1% to 10.2% | 2.32x to 2.34x | 60.1% to 60.7% | 792 to 796 |

The left shoulder in Dodge lost outline despite fewer intersections. The right elbow in Shoot accounts for most of the elbow regression, from 239 to 1,095 new pairs. The project's arm check reported 28 advisories against six on Polished. The trial's right elbow collapsed to 0.36 at 1.10 s. Both passed the leg check.

The [raw 52-bone runs](source-results.json) and [polished transfers](game-results.json) use different clips and meshes. Compare each with its own control. For example, the raw seed 17 knees retained 64.0% of the local hull against 60.6% originally, with 546 new pairs against 681. The much smaller benefit in the library is what players would see.

## Method

1. Work in `work/` on copies of the 52-bone Hi3D pilot and the current 59-bone game figure. Check [source hashes](src/base.sha256). The game rig adds seven helpers for arm deformation and lids.
2. The authorized [hosted demo](https://huggingface.co/spaces/VAST-AI/SkinTokens/blob/main/demo.py) rejected its own 450-second GPU request. No hosted GLB came back. Run the [VAST-AI checkpoint](https://huggingface.co/VAST-AI/SkinTokens/tree/79736cad0fd84de384d5eede659b4ebd24effe33) locally with a small MLX implementation of the [SkinTokens inference code](https://github.com/VAST-AI-Research/SkinTokens/tree/273b691d35989d71cd17ff2895fdc735097b92d1). The upstream code and weights are MIT licensed. See [NOTICE](src/NOTICE). The figure and animations retain their existing project terms.
3. Supply the complete existing skeleton with `--use_skeleton`. Sample 54,000 area-weighted surface points, condition the transformer on the 52 joint locations and hierarchy, and predict four codes per joint. Use three beams for seeds 17, 41, 83 and ten for 107, 151, 211. Decode the embedded VAE in pairs of joints. Use the upstream eight-neighbor inverse-distance transfer and normalize the strongest eight influences into the existing two sets. No voxel postprocessing. Peak MLX allocation was 1,828 MiB. Total system usage is higher.
4. Check every byte outside the original joint-index and weight arrays on each 52-bone GLB. Preserve the entire JSON, bone names, inverse binds, rest pose, geometry, UVs, maps and animations. The [recorded codes](samples.json) include the resulting file hashes. The original GLB uses 599,946 split vertices at 99,978 distinct positions.
5. Test the game figure separately. Fit a uniform scale and translation between inverse binds, matching all 52 named joints to within 0.000001 source units. Interpolate each take from the four nearest source positions by inverse squared distance. Apply it around the four joint regions, fading over 85 mm beyond the measurement radii. Protect the portrait and wrists. Preserve the existing rig, animations, face primitives and corrective shapes. Use the four strongest weights per point. Only the two packed influence streams of the body change. The export checks all 1,238 other accessors per LOD, image bytes, hierarchy, materials, metadata except packing offsets and lengths, and exact weight sums.
6. In local Blender 5.3 sample the original nine clips over 1,005 integer frames and all 20 game clips over 918 frames at 30 fps. Measure shoulder elevation and thigh angle relative to the downwards spine, elbow and knee flexion between consecutive limb segments. Replay the eight selected frames for each take. Assert matching pose matrices, rest vertices and triangle order. Render the evaluated surfaces with the same view and clay shading per pair. Hide distant geometry for the crops. Run contact checks on the full figure.
7. Score fixed rest-space patches within 140 mm of each shoulder, 115 mm of the elbow, 155 mm of the hip and 135 mm of the knee. Weld coincident vertices for measurement only. Shrinkage sums positive triangle area losses divided by total rest area. Stretch is the 99th percentile of the largest edge length ratio per triangle. Local convex hull volume includes gaps and can grow with outliers. It only approximates volume. Blender BVH overlaps count nonadjacent triangle pairs absent at rest, including clothing and gear. They cannot identify bare skin or measure penetration depth.
8. Rank each set by average ranks for stretch, shrinkage, triangles involved in new contacts and absolute log hull change. Give shoulders and knees double weight. Review both sides visually. Seed 41 ranked first on the raw set but doubled its left knee hull. Seed 17 ranked first on the game set. It is the one trial on the shelf.

All six raw takes underweighted the head. An extra order probe, seed 305, submitted the legs before the spine and the arms before the neck. It recovered the head but lost the left foot. It was excluded from the matched runs. This port uses different sampling and numerical kernels from the Space. There is no hosted output for a parity check. Treat these results as evidence about this local workflow on Thalbern.

## Rebuild

Run in this directory with the project dependencies installed. The quick build needs only the original local `../thalbern-hi3d-polish` files. It applies the three compressed seed 17 weight differences to scratch copies and checks all final hashes. Model binaries, the Blender file and full capture sheets stay local.

```sh
bash src/run.sh build
bash src/run.sh blend
bash src/run.sh verify
# With the local web server running
bash src/run.sh browser
```

Open `Thalbern-SkinTokens.blend` for two editable rigs with packed maps. Both start on Dodge. The timeline marks frames 9, 23 and 26. The raw weighted GLBs are in `work/runs/seed*.glb`. The local Blender comparison sheets are in `proof/`, and the live viewer captures in `proof/library/`.

The full experiment needs Apple Silicon, uv, Python 3.12, Blender 5.3 in Applications, and `../thalbern-hi3d/pilot/rigged-all.glb`. The script pins MLX, SciPy, NumPy and Pillow and downloads the 1.13 GB GRPO checkpoint once. Its SHA-256 is checked before reading. There is no upload or paid call in the rebuild.

```sh
# Decode the six recorded samples and repeat Blender measurement
bash src/run.sh replay
bash src/run.sh plates
# Or resample from the fixed skeleton, then render
bash src/run.sh sample
bash src/run.sh plates
```

The scripts write fresh measurements under `work/` and keep the reviewed snapshots here. For another character reuse the fixed-pose comparison, byte checks and surface measures. Refit the bone mapping, masks, mesh selection, source accessor layout and export packing. The code in this folder targets this figure's exact geometry and rig. [New humanoids](../../pipeline/skintokens/README.md) have a separate automatic shoulder pass.
