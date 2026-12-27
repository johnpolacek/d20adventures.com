# Four-Legged Beasts

Owner decision, 2026-11-23: give the pipeline a way to make a beast that walks on four legs, borrowing from AnyMachine's quadruped (`github.com/apekshik/anymachine`, `quadruped/`, MIT). Until then every figure stood on rig.py's person skeleton, and `asset-library/README.md` (A beast) said a beast on four legs "has no way through yet".

The first is the Forest Drake of Welcome to Kordavos (owner, 2026-11-23), in The Beast Escapes on the wrecked docks: four legs, a long tail and wings. Wings wait (see Later). Its set, `kordavos-docks-wrecked`, gets a look of its own at the same time, so the drake has somewhere to stand.

## What Changed, 2026-11-23

Hyper3D's rigger on fal, which `pilot.ts` already uses, takes a `bone_template`: `human`, `quadruped`, `bird`, `dragon`, `kaiju` or `custom`. Its stock clips come by body: `lizard` has 13 (walk, run, idle, a front-leg hit, tail swipes, charge, stunned, two deaths) and `canine` 35. Tripo's rigger on fal has `quadruped`, `avian` and `serpentine` too. Meshy's on fal is for people alone.

So the drake goes through the route a person does, Hyper3D Low Poly from the pictures, then Hyper3D's rig, with a beast's skeleton and clips, and the skeleton and gait of our own below wait until a stock rig fails. What AnyMachine still gives the drake is the checks (step 6).

## What AnyMachine Shows

Its quadruped is a robot of rigid parts on 13 bones, with no skin. What carries over is the method, not the mesh work.

- Measure the legs off the generated mesh. Its `probe.py` reads hip, knee and foot from the side profile of each leg, and checks left against right: they agreed within 1 to 7 mm, so the reading is real. Then it averages the two sides into one leg.
- Pose the legs by solving where each foot goes, not by turning bones by hand. Each leg is a hip that swings out, a hip that swings forward and a knee, solved exactly in the rig's own bone conventions. What is keyed is what Blender shows, to 0.00001 degrees.
- A trot moves diagonal pairs together (front left with hind right), each foot on the ground 55% of the cycle. The body bobs 6 mm and rocks a degree or two. Every number is a parameter: stride, step height, body height, speed.
- A foot on the ground stays put. A round foot rolls, a flat pad is pinned. Its trot slips 0.014 mm a step.
- Check by machine before anyone looks: sweep every joint to its limits, play every clip, measure foot slip and the lowest point that is not a foot, then load the exported GLB and confirm the feet land where the planner said.
- Front and hind legs on one side can touch, about 6% of random poses. Joint limits cannot stop it, so the check samples poses and the stride stays short of where they meet.
- What it rebuilt: every leg, since the generator fused each one into a single blob. We cannot rebuild fur as slabs, so we weight the generated skin instead, as rig.py already does.

## The Drake

1. A brief, `asset-library/characters/forest-drake`, with `"stance": "four"`, `"rig": "quadruped"` and `"stock": "lizard"`. The sheet paints it on all four feet, wings folded tight along its back, tail out straight behind, mouth shut.
2. A second sheet of its two sides, since a beast is read side on. Hi3D takes left and right views beside the front and the back.
3. Hyper3D Low Poly's pictures to 3D (`"maker": "lowpoly"`, $0.20), from all four views at 10,000 triangles, its cap. The owner's choice on 2026-11-23, a trial: it skips Hi3D ($2.10), and the whole drake is $0.40 against $2.50 for Hi3D laid again by Low Poly. Then Hyper3D with the beast's skeleton and its stock clips, named as the game plays them: Idle, Walk, Rend (the front-leg hit), Tail, Hit, Stunned for a net, Fall.
4. The person's mends in `pilot.ts` (upright chest, shoulder plates, the face painted on, hands relaxed) left off a beast that stands on four feet.
5. Foot slip and leg-through-leg checks over its clips.
6. The wrecked docks' look, not marked `play` until Cassia, Yeva, Astrid and Petra have figures, or the owner says they may stand as cards.

## Our Own Skeleton, If a Stock Rig Fails

1. A beast skeleton in `figure.ts` and `rig.py`, beside the person's: root, hips, spine, chest, neck, head, tail in two or three bones, and four legs of upper, lower, foot. Every bone square to the world at rest, as the person's are, so written clips play on every beast. A brief says `"body": "four"`.
2. The sheet asks for the beast side on and from the front, standing square, legs apart and straight under it, mouth shut, tail out. Our sheet is a front painting. A beast is read from the side.
3. Joints from the side view: hips, knees, hocks, feet, shoulder, head and tail tip, placed by hand at first, as the owlbear's were. A port of `probe.py` checks them against the mesh and reports left against right.
4. Weights by rig.py's stand-in heat solve, as now. Fur between the legs is where it will go wrong: look at the belly and the inside of each thigh.
5. The gait in TypeScript, in `packages/stage/src/figures`, not baked in Blender. Port `gait.py`'s two-bone leg solve and its trot timing. Solved live, the walk's stride and speed follow a move beat's distance, and the feet stay planted on any ground, as the arms in Shoot are solved to points after their clip (`fight.ts`). A walk, a trot, an idle and a crouch first. Then a bite, a lunge, a fall and a howl.
6. The checks as a script: foot slip a step, no foot under the ground, the lowest point that is not a foot, and leg against leg over every clip. It fails the build past set numbers.
7. One beast through end to end, judged as other figures are (`scorecards/`), then stood in a staging with `look=play`.

## Open

- Answered 2026-11-24: the lizard clips play on Hyper3D's `quadruped` skeleton, which the drake's brief names.

- Whether the horn spikes, the claws and the wing edges survive Low Poly's 10,000 triangles, made straight from the pictures. No figure has been made this way yet. If they do not, the drake goes to Hi3D laid again by Low Poly (`"maker": "hi3d"` with `"low"`, $2.30 more).
- Whether Hi3D gives four separate legs. AnyMachine's generators fused them, and gave a spider six legs when it was asked for eight.
- Whether a stock rigger on fal rigs a four-legged body. Meshy's and Hyper3D's riggers are a person's, as far as we have used them. Ask fal before building our own skeleton. If one does, it may come with clips.
- Whether the free clip libraries hold a wolf, and whether one retargets onto our skeleton. A written gait needs no library.
- A beast that walks on four legs and rears on two, as a bear does. Not in this plan.

## Mesh2Motion trial, 2026-12-13

Watch [Fire_Breath and Roar on the Forest Drake](https://d1dkwd3w4hheqw.cloudfront.net/lab/stage-art/results/forest-drake.mp4). The left view shows the head and the right shows the whole drake. This head study is separate from the eight clips on the quadruped.

- All eleven [dragon clips](https://github.com/Mesh2Motion/mesh2motion-app/tree/342da14956893dab0d2a4687588c2ce09f423e01/static/assets/dragon/animations) decode on a 99-joint skeleton. [Mesh2Motion licenses its art CC0](https://github.com/Mesh2Motion/mesh2motion-app#licenses). Only Fire_Breath (3.125 s) and Roar (4.458 s) were played on the drake.
- Fire_Breath sweeps across and back. Roar lifts the head and turns further. The lab uses the human retargeter's key reader and maps `spine_3`, `spine_4` and `mouth_upper` to `Neck`, `Neck1` and `Head` on the drake's 33-joint rig. Both moves ease back to rest. Across 76 and 108 samples respectively, all 1,305 vertices below the ankles (Y < -1.15 in the rest mesh) stayed put.
- The drake's `Jaw` pulls both lips. Trying `mouth_lower` bent the entire snout. Cross sections through the muzzle show a closed surface with no gap between the jaws. Leave that track off until the mouth is split, lined and weighted. Fire_Breath supplies motion only. A flame effect would have to follow the muzzle.
- The quadruped has no wing joints. Cross sections show space between the folded wings and the ribs. See the separate rig trial below.

To repeat, put `fire-breath.glb` and `roar.glb` from the linked folder in `asset-library/moves/m2m-dragon/`. Run `pnpm exec tsx lab/stage-art/drake-motion.ts` with the drake's `lod0.glb` on disk. It writes a separate `asset-library/moves/m2m-dragon/review/forest-drake.glb`.

### Dragon rig trial, 2026-12-13

The owner approved one $0.20 Hyper3D `dragon` rig on the existing mesh. The $0.40 in the figure includes the original $0.20 mesh. The local trial `forest-drake-dragon` has 39 joints, three per wing, and no stock clips. Keep the quadruped in play.

[Watch the wing tests](https://d1dkwd3w4hheqw.cloudfront.net/lab/stage-art/results/forest-drake-wings.mp4). Fly Flap and Fly Glide drive both wings. The folded skin stretches into long points when asked to spread, even at one fifth of the turn. Some edges stretch over twenty times their length on the full flap. For flight, make a model with the wings spread and the membranes visible before rigging again.

For a small lift, the lab groups each hanging fold by connected triangles, softens the weights at the top and turns the fold as one piece about its root. Fly Flap gives the timing and elevation. This test keeps the feet still. It only tests the wings on a standing animal.

To repeat, add `fly-flap.glb` and `fly-glide.glb` to the same folder as the head clips and run `pnpm exec tsx lab/stage-art/drake-motion.ts --wings` with the trial's `lod0.glb` on disk. The review folder gets `wings.glb` with the three tests on Hyper3D's weights and `lift.glb` with the adjusted folds. The original rig stays untouched.

### Welcome to Kordavos in the Asset Library

[Open the Dragon rig on Roar](http://localhost:3000/settings/realm-of-myr/assets?id=forest-drake&v=forest-drake-dragon&lod=0&clip=Roar). Under Controls, pick a clip or press B to compare the rigs.

In [The Beast Escapes](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-beast-escapes.md) the drake roars in the hold, sweeps its Poison Breath across the quay and strikes with a foreclaw in Rend. Netted is its struggle under the cargo net. In Eye the Roofs the bloodied drake raises its head toward the warehouses. Caged Idle is the calmer animal behind the curtain in [The Speech](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-speech.md).

Roar and Poison Breath borrow Mesh2Motion's head and neck motion. The other poses, wing lifts and tail turns are written for this rig. These are motion previews only. The jaw stays shut and there is no poison cloud, net or cage.

With the two head clips and the trial's three pilot exports on disk, run `pnpm exec tsx lab/stage-art/drake-motion.ts --library`. It keeps the unanimated copies in the trial's `pilot/bare-lod*.glb`, then writes and checks all six clips at each detail level. Repeat after rebuilding the trial with the pilot. No new rig is needed.

### Forest Drake eyes, 2026-12-13

Keep the original quadruped as the Forest Drake. [Open its face in the Asset Library](http://localhost:3000/settings/realm-of-myr/assets?id=forest-drake&compare=1&view=face&lod=0&clip=Idle&at=0) or [see the side view](https://d1dkwd3w4hheqw.cloudfront.net/lab/stage-art/results/forest-drake-eyes.jpg). The original colour map has dark sockets. Two curved golden eyes with slit pupils now follow the head on both rigs at all three detail levels.

The dragon trial gets the same eyes through `--library`. Both use the same mesh coordinates. A replacement mesh would need a new fit.

### Grounding the quadruped, 2026-12-13

[Watch the four loops together](https://d1dkwd3w4hheqw.cloudfront.net/lab/stage-art/results/forest-drake-stance.mp4). The stock lizard Idle crossed the front legs and Charge left the lowest paw over 1.8 m in the air. Idle and Stunned now plant all four paws. Run moves diagonal pairs together. Charge drives off the hind legs with a shorter delay between the two paws of each pair. Walk, Rend, Tail and Fall keep their stock keys.

After rebuilding the quadruped, run `pnpm exec tsx lab/stage-art/drake-motion.ts --original`. This saves the untouched exports in `pilot/original-lod*.glb`, fits the eyes, adjusts the paw and shackle weights and bakes the four loops with their original durations. It checks each packed level for crossed paws and floor contact within 1 cm at every key and halfway between keys. The library disc grows to fit long figures.

## Later

- Flight to the roofs needs a spread wing.
- Breath: open the mouth and attach the effect before playing the sweep in a scene.
- Custom beast clips when stock libraries run out: [`patch-gg/anymove`](https://github.com/patch-gg/anymove) (Apache 2.0) turns a split-screen AI video (front + side) into 24 fps GLB clips for any skeleton (bat-like dragon wings, quadrupeds, rearing/roaring/slamming beasts) at about $3/usable move (~$17 for a 5-move creature). Keep parked until a boss monster truly needs it: training its per-creature DINOv2 joint reader requires a 12–24 GB NVIDIA CUDA GPU (cloud GPU), it builds its own Blender rig rather than dropping onto Hyper3D's, and its own benchmarks drop tail swipes, bird wings and 8-legged walks. Nine pre-made CC0 reference packs (`anymove:ogre`, `centaur`, `trex`, etc.) are downloadable free via `pnpm patch:assets info anymove:ogre`.

## Done

- 2026-11-23: the drake's brief, its two sheets (front and back, its two sides), and `pilot.ts` taught a beast on four feet. Its picks: Idle, Walk, Run, Rend, Tail, Charge, Stunned, Fall from the lizard stock. The model from Low Poly ($0.20) and the rig ($0.20) wait for the owner to run `pnpm assets:pilot forest-drake --pay`. The rig is held after that until the model is looked at and passed with `--facing=ok`.
- 2026-11-24: made and rigged, $0.40. Low Poly gave 9,452 triangles with 4K colour, four separate legs, the wings folded, the back's spikes, the claws and the shackle, all still there in the docks set. It faced +z, and its eight clips play. It stands 3.8 m to the top of its raised head, the height the staging gave its card, and towers over the party: The owner chose 2026-11-24 to keep the Green Dragon Wyrmling's numbers and make it a Large young drake: `"size": "Large"` in its NPC file gives it a 10-foot space (`sizeOf` reads an NPC's own size over its stat block's), and its three stagings stand it 2.4 m to the top of its raised head. `figure.json` counts its bones as 0, since the count looks for a person's.
- 2026-11-23: the wrecked docks' look (`looks.ts`), not played: arrival low on the quay behind the party, wide, and play. Lyra stands for Cassia and Poppen for Yeva, as at the Gates. Astrid and Petra still have no figures.
