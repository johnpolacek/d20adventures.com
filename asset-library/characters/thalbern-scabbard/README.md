# Thalbern, rigid scabbard

[Compare Sprint in the local Asset Library](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-scabbard&compare=1&lod=0&clip=Sprint&at=0.5). Turn to Thalbern’s left and press **B** to switch between this trial and SkinTokens at the same frame. Also check [Dodge at 0.80 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-scabbard&compare=1&lod=0&clip=Dodge&at=0.8). The adventures still use SkinTokens.

[Before and after](comparison.webp), rendered directly from both LOD0 files at 0.50 s in Sprint.

The original skin joins the long scabbard to the left thigh. The build separates the two surfaces below the belt, closes both with leather from the same texture, and binds the grip, guard and scabbard to one new joint under Hips. Dodge and Fall rotate that joint to clear the floor. The other clips carry it with the belt. It remains part of the costume. It cannot be drawn or swapped.

The cut adds 52, 8 and 6 triangles at the three detail levels. The runtime mesh has 20,240 triangles. The close view has 200,036. The repair uses the existing materials and adds no draw call. In a deep crouch the leg can hide the guard, and the leather at the belt stretches during the roll.

## Rebuild

Run here with the three packed SkinTokens GLBs on disk. The build verifies their hashes because the cut follows specific triangle and vertex indices. The models stay local.

```sh
node --import tsx build.mjs
node --import tsx check.mjs
```

The check matches edges by position and weights across the repair. It measures all distances between six points from pommel to tip at 60 Hz in all 20 clips, including shape keys. At each detail level the largest change across 1,822 samples was below 0.001 mm.

The repository’s legs, clips and weights checks pass. The mesh check reports the same two folded points as SkinTokens at the same coordinates. Checking every vertex gave 25, 191 and 119 folded points, compared with 25, 191 and 120 on SkinTokens.
