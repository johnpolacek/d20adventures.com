# Thalbern, rigid gear and bow

[Compare Sprint in the local Asset Library](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-scabbard&compare=1&lod=0&clip=Sprint&at=0.5). Turn to either hip and press **B** to switch between this version and SkinTokens at the same frame. Also check [Dodge at 0.80 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-scabbard&compare=1&lod=0&clip=Dodge&at=0.8). The adventures use this version.

[Bow Idle](bow-idle.webp) · [Bow on the back and in hand](bow.webp) · [Belt knife and quiver before and after](belt-and-quiver.webp) · [Scabbard before and after](comparison.webp)

Turn to his back in [Shoot at 1.40 s](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&v=thalbern-scabbard&compare=1&lod=0&clip=Shoot&at=1.4). The quiver and arrows follow the upper back. Both knives stay rigid. The rear one follows the belt. A high step swings the front one outward on its own pivot.

The stage and Asset Library move the same bow between the BowStow socket and his left hand. An action with `ready: "bow"` brings up [Bow Idle](http://localhost:3000/settings/realm-of-myr/assets?id=thalbern&clip=Bow%20Idle). He breathes with an arrow nocked at chest height. A shot plays once and he returns to the stance until he changes weapons or puts the bow away. Switching to another move returns it to his back with the string at rest. The handoff is instantaneous. A standalone GLB viewer shows the socket without the stage prop. During Dodge and Fall the bow turns flat and the body rises slightly to rest on the gear.

The original skin joins the long scabbard to the left thigh. The build separates the two surfaces below the belt, closes both with leather from the same texture, and binds the grip, guard and scabbard to one new joint under Hips. Dodge and Fall rotate that joint to clear the floor. The other clips carry it with the belt. It remains part of the costume. It cannot be drawn or swapped.

The cut adds 52, 8 and 6 triangles at the three detail levels. The runtime mesh has 20,240 triangles. The close view has 200,036. All the fixed gear uses the existing materials. The bow uses the existing Shoot prop. In a deep crouch the leg can hide the guard, and the leather at the belt stretches during the roll.

## Rebuild

Run here with the three packed SkinTokens GLBs and their two KTX2 copies on disk. The build verifies their hashes because the cut follows specific triangle and vertex indices. The GLBs stay out of git. Sync this figure before releasing the game.

```sh
node --import tsx build.mjs
node --import tsx check.mjs
```

The check matches edges by position and weights across the repair. It measures distances within each of the four rigid pieces at 60 Hz in all 21 clips, including shape keys. At each detail level the largest change across 1,973 samples was below 0.003 mm. It also checks ground clearance for the same points and every visible vertex of the stowed bow. It then loads the three rigs and both compressed copies into Stage, checking the nocked arrow through a full idle cycle, the shot and the switch back to his belt gear.

The repository’s legs, clips and weights checks pass. The mesh check reports the same two folded points as SkinTokens at the same coordinates. Checking every vertex gave 25, 191 and 119 folded points, compared with 25, 191 and 120 on SkinTokens.
