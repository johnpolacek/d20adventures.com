# Thalbern hand sculpt

[Open Idle at 0.60 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hand-sculpt&compare=1&lod=0&clip=Idle&at=0.6) or [Shoot at 1.40 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-hand-sculpt&compare=1&lod=0&clip=Shoot&at=1.4). B switches between the current Hand sculpt and the previous Rigid gear release. Choose Hand polish in version history to inspect the earlier trial.

[Backs before and after](hands-back.webp) · [Thumbs and ring fingers](hands-nails.webp) · [Relaxed hands and palm](hands.webp) · [Grip and draw](hands-grip.webp) · [Cuff and Swing](hands-detail.webp) · [LOD1 and LOD2](hands-lods.webp)

The first plate compares this sculpt before and after softening the backs of both hands. The other plates compare the previous hand polish on the left with this sculpt on the right. The biggest difference is in the relaxed ring fingers. The grip silhouette changes little because the existing contact points constrain it. Some fingertips still curl sharply. The small meshes still show angular tips and the little finger sliver at LOD2. The four adventures that cast Thalbern and the stock human ranger use this sculpt.

## Anatomy

The hand uses Thalbern’s skin, UV islands and rig. The CC0 MakeHuman base in MPFB provided proportions only. The middle segments of its middle and ring fingers measured 16.6 and 15.3 mm. The new profile brings those fingers closer in width, narrows the little fingers and rounds the pads. The sculpt softens the dorsal ridges and finger webs. Each finger relaxes by a different amount at the two outer joints. The ring fingers are back to the first sculpt’s widths. The backs use a broader shading surface across the metacarpals. This softens the parallel ridges while retaining the knuckles and the original contact points. The pass reduces contrast in the hand maps and lifts two baked shadows in the left wrist tint. Some shading remains near that cuff. The right thumb had a second nail highlight beside the painted nail. Both thumbs now use one fitted nail bed. Nearby skin replaces the old detail under the new color, normal and roughness maps. The same profile sets the crown and cuticle relief. Three palm creases and a shorter branch affect color and normal relief.

Maximum cross-section diameters in mm at 140 mm along the wrist-to-middle-knuckle axis. The same skin points are tracked into Idle.

| Hand and pose | Index | Middle | Ring | Little |
| --- | --- | --- | --- | --- |
| Left rest, polish | 24.2 | 25.5 | 16.1 | 19.8 |
| Left rest, sculpt | 22.1 | 23.4 | 21.2 | 16.5 |
| Left Idle, polish | 24.2 | 25.4 | 15.4 | 20.4 |
| Left Idle, sculpt | 22.2 | 23.2 | 21.1 | 17.0 |
| Right rest, polish | 24.6 | 26.3 | 18.4 | 21.7 |
| Right rest, sculpt | 21.7 | 23.3 | 21.5 | 18.8 |
| Right Idle, polish | 24.5 | 28.0 | 17.5 | 21.5 |
| Right Idle, sculpt | 21.3 | 25.0 | 21.6 | 18.2 |

## Deformation and cost

The export preserves all 61 joints, 21 clips, four shape slots, original weights and non-hand geometry. The relaxed pose change lives in the rest mesh. The right hand moves slightly away from the coat. Each new LOD0 midpoint receives up to four interpolated weights summing to 255. The two curl shapes and right open shape compensate for the new rest positions. Midpoints are fitted after skinning and transformed back through the blended joint matrices. The highest detail left grip seats against the Stage profile. Reduced levels keep the original contact band, including existing clipping.

The build holds positions, weights and morphs at all 323 rim vertices. It checks that the new normals and tints match across the material boundary and preserves the two existing LOD2 tint splits on the right wrist. Only the shading of the skin beyond the cuff changes in the body material. Its texture is unchanged. The additional surface increases LOD0 from 200,036 to 216,976 triangles and from 9.23 to 10.00 MiB. The other levels retain their 20,240 and 6,379 triangles. There are no additional materials or draw calls over Hand polish.

[Blender 5.3 results](measurements.json) cover 54 hand samples at 30 Hz, with the armature and active shapes evaluated. Stretch is the 99th percentile of the longest edge ratio per triangle. Shrinkage is the percentage of rest area lost. Pairs count nonadjacent triangle intersections involving the region, including contact with the body and clothing. The JSON includes the actual sculpt and a matched copy using the original triangle indices. Compare pair counts on the matched copy. Subdivision increases raw counts even when two surfaces stay in the same place.

| Shoot 1.40 s | Stretch, polish to sculpt | Shrinkage, polish to sculpt | Pairs, polish to matched |
| --- | --- | --- | --- |
| LOD0 left | 2.621 to 2.399 | 22.64% to 22.67% | 343 to 343 |
| LOD0 right | 2.115 to 2.002 | 29.34% to 28.37% | 426 to 426 |
| LOD1 left | 1.766 to 1.640 | 15.22% to 15.21% | 147 to 147 |
| LOD1 right | 1.517 to 1.489 | 29.04% to 28.17% | 172 to 172 |
| LOD2 left | 1.639 to 1.547 | 14.49% to 14.33% | 106 to 106 |
| LOD2 right | 1.400 to 1.329 | 29.27% to 28.35% | 104 to 104 |

On the matched LOD0 topology, Idle at 0.60 s drops from 6 to 0 pairs on the left and 188 to 184 on the right. The full sculpt has zero hand-region intersections at rest. The right hand still catches clothing. At LOD1 the right hand has four more pairs in Idle and two more in Swing. LOD0 Idle stretch increases slightly on the subdivided hands. At 1.40 s in Shoot the full meshes count 672 left and 632 right pairs. Stretch improves on both hands at every level at that sample. The general arm report still warns on the left hand, shoulders, arms and elbow. The sampled whole-figure mesh check fails on both Hand polish and Hand sculpt. Both flagged vertices on this sculpt are outside the hand primitive. The clip and weight checks pass.

## Rebuild

From this directory with the [Hand polish GLBs](../thalbern-hand-polish/README.md) on disk. Use setup once if the earlier Python environment is missing. The optional proportions command reads the local MPFB2 checkout at commit 0bf1118c5918b60c6f86c7ad7f05fa3cf1012613. No donor mesh or texture ships with this figure.

```sh
bash src/run.sh setup
bash src/run.sh build
bash src/run.sh verify
bash src/run.sh check
node --import tsx src/sections.mjs
"${TMPDIR:-/tmp}/d20-hand-env/bin/python" src/proportions.py
# With the local website listening on 3000
bash src/run.sh proof
```

Verify writes the matched meshes for the Blender check. Check writes work/check.json. Proof captures 15 views in Chromium at the same camera, time and lighting across all three versions. It moves the near plane past the thigh for the palm inspection. The shuffled close-ups in proof/blind.webp have a separate answer key. After rebuilding, regenerate the [GPU texture copies](../../README.md#gpu-texture-copies) for LOD0 and LOD1. The intermediate files stay local.

Then put his sword cut and sidestep back and cut his left elbow free of the scabbard it was modelled against, from the repo root: `pnpm exec tsx asset-library/pipeline/reclip.ts Swing cut thalbern-hand-sculpt`, `pnpm exec tsx asset-library/pipeline/reclip.ts Sidestep dodge thalbern-hand-sculpt` and `pnpm exec tsx asset-library/pipeline/unfuse.ts thalbern-hand-sculpt`.

Last, give him the vault and the climb over a sill again with the three commands at the top of [crossings.ts](../../pipeline/crossings.ts).

See [the shared hand process](../../pipeline/hero-hands.md) for four-view references and detail preservation before rigging new figures.
