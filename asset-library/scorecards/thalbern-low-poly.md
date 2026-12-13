# Thalbern at 10,000 triangles

13 December 2026. **Keep the $0.20 Hyper3D Low Poly step where we use it.** None of these three trials kept Thalbern's face and ears as well. QuadWild came closest overall. Keep the dense figure for close shots.

[Open the close-ups](thalbern-low-poly.jpg) or [compare the shapes with all maps off](thalbern-low-poly-shape.jpg). Look along the nose, lips and chin in profile. The bake can draw a fold inside a sleeve, but it cannot change the outline.

![Thalbern's face, profile, sleeve and scarf in matched views](thalbern-low-poly.jpg)

| Mesh | Triangles | What held up and what changed |
| --- | ---: | --- |
| Hi3D source | 200,000 | Rounded ear rims, separate locks over the forehead, distinct lips and ridges down the sleeve. |
| Hyper3D Low Poly | 9,938 | Best separation of nose, mouth and chin. The ears come to points, the crown loses volume and a dark gap opens inside the scarf. |
| QuadriFlow | 9,608 | Sleeve folds read well. The brow projects over a shallow eye socket. The ears nearly disappear from the front. |
| QuadWild plus final reduction | 10,000 | Good hairline and sleeve folds. Cleaner scarf than Hyper3D. The ears narrow, the nose tip steps out and the lips flatten into the chin. |
| CurioMesh | 10,824 | Hair strands and folds survive in the maps. The outer eye pinches, the nose comes to a sharp point and one ear has a spike. |

## How far the surface moved

These are 95th percentile distances in millimetres at 1.82 m tall. Smaller is closer. The sleeve and hair measurements favour the free options. The face and ears favour Hyper3D.

| Mesh | Whole figure | Face | Ears | Hair | Sleeves | Scarf |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hyper3D | 9.2 | 5.7 | 6.7 | 9.1 | 7.8 | 9.0 |
| QuadriFlow | 11.9 | 6.5 | 16.4 | 6.0 | 6.0 | 8.6 |
| QuadWild plus final reduction | 7.1 | 6.5 | 9.4 | 6.3 | 5.0 | 6.0 |
| CurioMesh | 15.9 | 6.2 | 7.4 | 5.4 | 6.9 | 6.7 |

Sampled 200,000 points by area on the source, seed 27. Matched height and fitted translation only, then measured each point to the nearest triangle on each exported mesh. Regions are boxes on the original, including 1,268 samples around the face and 428 around the ears. This one-way distance can miss spikes and says nothing about UV seams or rigging. The pictures decide.

## Trial conditions

Compared `characters/thalbern-hi3d/pilot/model.glb` with `characters/thalbern-hi3d-low/pilot/low.glb` before rigging and later face painting. The paid result kept its original 4K maps. Each free mesh got fresh xatlas UVs and a common 4096 × 4096 bake from the full source. Rays went both ways along the low mesh normals, with nearest-surface fallback for misses or hits past 1.2% of figure height. Transferred base colour and metallic/roughness, and baked the dense surface normals into tangent space. Three.js rendered the same orthographic views and lights with and without texture maps.

- **QuadriFlow** in Blender 5.2.0. Welded coincident vertices, separated disconnected face fans and recalculated normals. Scaled up 100 times to get past the short-edge check and scaled back after remeshing. Requested 5,800 quads with symmetry off after 5,000 produced only 8,606 triangles. The exported mesh had two tiny degenerate triangles.
- **[QuadWild BiMDF v0.0.2](https://github.com/cgg-bern/quadwild-bimdf/releases/tag/v0.0.2)** on Mac arm64. The solver rejected a two-sided patch on a 65,000-triangle input. Used a 0.002-unit voxel remesh, kept the largest component and reduced it to 25,000 triangles before QuadWild. Ran the organic preset and `quad_from_patches` with `flow.txt`. The smoothed output had 23,955 quads. Triangulated it and used quadric error decimation to reach 10,000 triangles. Two coarser solver settings also overshot and gave worse overall surface distances after reduction. This tests a combined workflow.
- **[CurioMesh 1.0.0](https://extensions.blender.org/add-ons/curiomesh/)** from Blender Extensions. Ran Auto Segments headlessly with normal effort, detail 6, baking enabled for remeshing and a 5,000-face target. Redirected its job folder to writable scratch space. It reported 28 self-intersections and 49 overlapping faces after repair. Its separate 1K bake attempt timed out during UV flattening at 220 seconds. The common bake above succeeded. No LOD chain or animation was tested.

One static character. No production assets or defaults changed. Patch Cloud Blender cost 8 credits ($0.08) for the trial. No paid model or rig calls.
