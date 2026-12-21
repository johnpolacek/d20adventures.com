# Owlbear, The Midnight Summons

[Compare the face](http://localhost:3000/settings/realm-of-myr/assets?id=owlbear&lod=0&clip=Idle%20Heavy&at=0.6&compare=1&view=face) or [hold Claw at contact](http://localhost:3000/settings/realm-of-myr/assets?id=owlbear&lod=0&clip=Claw&at=0.6&compare=1). Press B to switch versions, K to play and H to hide the panels. The Face view uses one camera setup for both versions.

The encounter uses this 3.3 m figure. Its original Hi3D model, Hyper3D skeleton and nine clips come from [the previous version](../owlbear-hi3d). The source cost is inherited. This pass used no paid rig, model or cloud render. To revert the cast, set the owlbear entry in the adventure's figures.json to `owlbear-hi3d`.

## Creature fit

- The portrait in art was generated from the original front pose. The brief called for a front orthographic wildlife close-up under diffuse light, a silver facial disc, barred slate crown, healed salmon scars, fierce V brows and a worn graphite beak. The bake follows the brow and hooked bill, fades into the side feathers and transfers fine neck feather detail to the coat. The horn and claws have a smoother finish than the plumage.
- The full model curves the original eye beds and assigns them their own material. The lighter models recess the sockets and seat separate curved caps. All three use the same radial iris pattern and dark pupil. Only the eyes emit light. There is no animated eyelid, gaze or jaw rig.
- The fit uses Thalbern's local fold and pose fitting approach in the bear's bind space. It samples the heavy gait, both swipes, roar, fall, hit and walk. The four strongest influences are normalized. The shoulder, paw and knee weights are fitted against changes in edge length. UV duplicates move together during crease repair.
- The right paw clears its forward swing. Both arms splay outward in Walk Heavy (+15° left, +24° right) and Walk (+22° left, +20° right) around the upper chest's forward axis, with the shoulder half-bones updated to match, so the forearms and claws stay clear of the thighs across the full stride. The measured Walk Heavy speed is 0.85 m/s. The legs brace through Roar. The wrists and right knee bend less at the extremes. The lightest mesh supplies ground offsets at 60 Hz, shared across levels. Claw still lands at 0.6 seconds.
- In Idle Heavy the chest points down. Rotate the arms around forward axes tilted up on the left and down on the right to keep the claws clear through each breath. Idle Heavy opens 26° left and 18° right. Idle opens 18° left and 17° right around model forward. Apply both after fitting the skin so the other clips keep their weights.
- The arm check reports 24 warnings, down from 55 before the pose fit. Neither idle has a warning. Inspect the back of the raised arm for shoulder stretch in Claw at 0.67 seconds and Claw Hook at 0.30 seconds. Walk Heavy still has about 11 cm of measured slip.

## Rebuild locally

Run from this directory with the three original GLBs on disk, the workspace dependencies and uv installed.

```sh
bash src/run.sh
node --import tsx src/verify.mjs
# With the local site running on port 3000
node ../../../scripts/heavy-lock.mjs owlbear-proof -- node src/proof.mjs
```

The build verifies the original hashes, sets up Python under work, makes the GLBs and figure.json, then reads back the exports. The browser check captures the library thumbnail and saves comparison frames under work. The library stores generated GLBs outside Git.

From the repo root, run `pnpm assets:review owlbear-hi3d-polish --against=owlbear-hi3d --move=Claw@0.6` for the matched sheets. Run the weights, legs, arms, clips and mesh checks separately for numeric review.
