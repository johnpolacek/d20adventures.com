# Thalbern, MPFB weight trial

[Compare Shoot at 1.40 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-mpfb&compare=1&lod=0&clip=Shoot&at=1.4). Press **B** to switch between MPFB and the current SkinTokens figure. The camera and time stay fixed. Also check [Dodge at 0.27 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-mpfb&compare=1&lod=0&clip=Dodge&at=0.266667) and [Fall at 2.43 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-mpfb&compare=1&lod=0&clip=Fall&at=2.433333).

Keep SkinTokens in play. The right hand stretches a little less, but the left hand barely changes. The pointed fold on the left ring finger remains. Raising the left shoulder in Dodge produces more intersecting triangles. This is a local trial on the existing game model. No adventure or public index changes.

[Hands side by side](hands.webp) · [Shoulders side by side](shoulders.webp)

## What changed

The donor comes from [MPFB 2.0.18](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613). The [license](https://github.com/makehumancommunity/mpfb2/blob/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/LICENSE.md) separates the GPL code and CC0 assets. The original Thalbern model, materials and clips retain their existing terms. The trial uses no MPFB mesh in the game.

1. Run MPFB as a Blender extension in an isolated profile. Create a neutral human and its Mixamo rig. Read the 13,380 body points and normalize the relative bone weights.
2. Match all 52 named joints to Thalbern's rest pose from the inverse bind matrices. Fit the donor with a thin plate spline. Depth landmarks around the chest and arms keep the donor from flattening. They reduced the median distance to the coat from about 45 mm to 19 mm. The median distance on the hands was about 7 mm.
3. Interpolate nearby donor weights separately on each hand and shoulder. Fade at the cuffs, collar, back and edges of each region. Limit the influence of adjacent fingers across the gaps. Blend up to 60% donor on hands and 55% on shoulders. Stronger hand transfers increased intersections in the grip. Keep the four strongest influences and normalize to an exact 16-bit sum.
4. Replace only the body joint indices and weights in copies of the three SkinTokens GLBs. The export checks all 1,238 other accessors per file, textures and hierarchy. All 59 bones, facial geometry, corrective shapes and 20 clips stay in place.

## Measurements

The arm check follows the same edges through all 20 clips at 30 fps using the current model for part labels. Advisories fell from 28 to 26. In Shoot the worst frame's 99th percentile hand stretch changed from 2.3× to 2.2× on the right and held at 2.7× on the left. The existing right elbow collapse at 1.10 s is outside the transfer.

Blender 5.3.0 evaluated both full-detail models at the same poses with corrective shapes active. Each cell shows current followed by trial. [All seven samples](results.json) include the original hand stretch peaks and release.

| Pose | Triangle stretch, p99 | Surface shrinkage | New intersecting pairs |
| --- | --- | --- | --- |
| Shoot 1.40 s, left hand | 3.30× to 3.30× | 22.04% to 21.74% | 96 to 103 |
| Shoot 1.40 s, right hand | 2.74× to 2.68× | 29.31% to 28.94% | 432 to 427 |
| Dodge 0.27 s, left shoulder | 2.74× to 2.54× | 27.57% to 27.80% | 384 to 505 |
| Fall 2.43 s, right shoulder | 2.87× to 2.74× | 19.38% to 18.17% | 14 to 1 |

Blender measures each triangle's most stretched edge in fixed rest regions. The arm check counts individual edges by dominant bone. Shrinkage sums lost triangle area as a percentage of rest area. Intersections count nonadjacent triangle pairs absent at rest, including clothing. They do not measure depth or visibility. The shoulder patches extend 140 mm from the joint. Hand patches start 8 mm past the wrist and extend to 225 mm.

## Face study

[Idle at 1.70 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-mpfb&compare=1&lod=0&view=face&clip=Idle&at=1.7) shows the existing blink. The game animates three lid bones in Idle, Sword Idle, Hit, Fall, Shoot and Cast.

Both blinks and all five brow shapes from Mika Suominen's [Faceunits 01](https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html) loaded on the donor in Blender. MakeHuman lists the [functional packs as CC0](https://static.makehumancommunity.org/assets/assetpacks.html). Each blink moved 718 donor points by more than 0.01 mm, with up to 12.6 mm travel. Peak brow travel ranged from 5.2 to 7.0 mm. The donor and the game face have different vertex layouts. Moving skin weights alone cannot add these expressions.

[Face study](face-study.webp) shows two temporary poses on the current Thalbern at full detail. The capture script aligns the donor and game faces at the eyes, interpolates the brow displacements onto nearby forehead points, then restores the face for the existing Idle blink. The brow study changes only a browser copy. The raised pose moved 268 vertices and the lowered pose moved 319. The brow moves visibly, but the painted crease between the eyes stays pronounced and the lowered brow thins near the lid. The study leaves the eyes, lid controls, texture and normals alone. A playable version would need fitted shapes at each detail level, shading checks and animation cues.

## Rebuild

Run from this folder with the three local SkinTokens GLBs, project dependencies, Blender 5.3 in Applications and uv. The first run downloads the pinned MPFB source, face pack and Python packages. No upload or paid service is involved.

```sh
bash src/run.sh build
bash src/run.sh check
# With the dev site running
bash src/run.sh browser
```

The large GLBs and scratch files stay local. The build uses the [SkinTokens export and verification script](../thalbern-skintokens/src/game.mjs) from this folder. It checks the input and output file hashes. Run the matching arm checks from the repo root.

```sh
pnpm assets:arms thalbern-skintokens
pnpm assets:arms thalbern-mpfb --parts=asset-library/characters/thalbern-skintokens/lod0.glb
```
