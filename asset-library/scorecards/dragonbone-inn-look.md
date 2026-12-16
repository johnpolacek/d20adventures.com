# The Dragonbone Inn, played look: scorecard

The scores below cover the earlier room. The [environment review](environment-review.md) tracks the new Astra 6.3 default with Firelight.

Date: 2026-12-11 · Target: the set's own three paintings (`room`, `hearth`, `table`), each from its painting point · Judged by: a fresh agent a round, shown the target, the live frame and nine matched crops at native pixels, and told nothing of what changed
Evidence: `~/Desktop/dragonbone-inn-dream/`: `target-*`, `dragonbone-inn-r0-*` to `dragonbone-inn-r5b-*`, and `crops/`. Frames are 2700 by 1800, empty of people on both sides, with a second set of each round's frames with the cast in (`-cast-`).

The loop is the dream loop's (`.agents/skills/stage-dream-loop/SKILL.md`), with one departure: no new target was painted. The set's approved paintings stood in, since they are the same room from the same points. The bar was 7.5 to 8. The loop spent its five rounds and stopped short of it, at 4.5 to 6.

## Scores (out of 10)

| Shot | Round 0 | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 | Round 5, mended | Still short |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `room` | 3.9 | 6.0 | 5.6 | 5.75 | 5.5 | 5.6 | **6.0** | No warm pool under the chandelier. The hearth is no brighter than the plaster beside it. The floor is matte, with a dashed seam at each board end. |
| `hearth` | 3.3 | 3.7 | 3.6 | 3.0 | 4.2 | 4.6 | **4.5** | The skull still reads as tubes and cones, with two horns where the painting has one. The flame is a pale card, blue-white at its root. The stones are pillows of one size with no mortar showing. |
| `table` | 3.0 | 5.4 | 4.9 | 5.0 | 4.9 | 5.3 | **5.9** | The settles are solid boxes with slats drawn on. The lantern throws no pool on the wall. The windows have no leading, and the large one is black with a white patch. |

- Judges differ by half a point from one to the next. Round 4 beat round 1 side by side on every shot and scored under it on two. The side-by-side reading is the steadier one.
- Round 0's `table` frame still had four figures in it and its `room` frame was taken with depth of field on. Both were put right from round 1, so round 0 is a little unfair to the stub.
- Pairwise, blind, in a shuffled order, against the best round so far:

| Round | Against | `room` | `hearth` | `table` | Preservation | Kept as best |
|---|---|---|---|---|---|---|
| 1 | round 0 | better | better | better | yes | yes |
| 2 | round 1 | worse | worse | worse | yes | no |
| 3 | round 1 | better | better | better | no, `hearth` | no |
| 4 | round 1 | better | better | better | no, `hearth` and `table` | no |
| 5 | round 1 | worse | better | better | yes | no |
| 5, mended | round 1 | better | better | better | yes | yes, shipped |

- Preservation, what answered no:
  - Round 3: a milky haze over the firebox. The fire and coal had been made brighter, and the bloom spread them.
  - Round 4: the hearth-side table top lost its stripes, the wall lantern lost its amber glass, the small windows washed out, and a pale patch came up on the floor.
  - Each was put back before the next capture.
- Critical features, eleven in all: three pass in the shipped round. They are the beamed plank ceiling in `room`, the plaster, studs and wainscot in `hearth`, and the floor running to dark corners in `table`. Round 0 had two.
- Wood and light in the shipped round, by eye on the eight lines of `.agents/skills/3d-wood-lighting-scorecard/references/rubric.md`: grain 6, key and fill 5, shadows 5, shafts 1, rays 1, tone 5, texture 6, sheen 4. None was measured: the rubric's own scorecard reads a page built for it.
- The cast in the shipped frames: faces and outlines read in all three. Two are weak: the cloaked woman at the left table sits close to the wall's colour, and the tall figure by the corner table loses his coat and legs to the black corner.

## Measured, not judged

Ultra tier, 1350 by 900 at device scale 2. The budget is 300 calls and 2.5 million triangles.

| Round | Calls, empty | Calls, with cast | Most triangles | Frames a second, empty | With cast | Lowest cast light |
|---|---|---|---|---|---|---|
| 0 | 69 to 91 | 107 to 133 | 0.34M | 17 to 23 | 16 to 22 | Beric 46 |
| 1 | 44 to 66 | 87 to 113 | 0.26M | 10 to 11 | 8 to 9 | the sailor 48 |
| 2 | 43 to 65 | 86 to 112 | not kept | 16 to 19 | 13 | Beric 46 |
| 3 | 43 to 65 | 86 to 112 | not kept | 17 to 20 | 13 | the bard 50 |
| 4 | 43 to 69 | 86 to 116 | 0.36M | 17 to 20 | 13 to 14 | Beric 54 |
| 5 | 44 to 74 | 87 to 121 | not kept | 17 to 19 | 14 | the bard 48 |
| 5, mended | 44 to 75 | 87 to 122 | 0.36M | 15 to 18 | 12 to 13 | the traveller 55 |

- Cast light is `scripts/stage-verify.ts --look=play --staging=welcome-to-kordavos/the-dragonbone-inn`, where a figure passes at 45. Every member of the cast passed in every round. The shipped round: 47 checks pass, none fail, and its slowest shot runs at 11 frames a second.
- Round 1 halved the frame rate with fifteen live lights. Round 2 cut them and the rate came back. The common room now has ten: its own seven and three lamps in the look.
- The frame rate with the cast in is 12 to 14, under round 0's 16 to 22.
- Checks on the shipped round: `stage:plans` (nothing written), `stage:plans:check`, `stage:director` (17), `stage-check.ts`, `@d20/stage` `check` and `test` (103), `packages:check`, `vercel:guard` and the root `tsc`. `icons:check` fails on icon sets in `/ui` that this work did not touch, so `pnpm typecheck` stops there.

## Rounds

| Round | Changed |
|---|---|
| 0 | The three-line stub, captured before any edit. |
| 1 | The whole room kept (`isowhole`). A dark room lit from within, with a cool dusk at the windows and four blue shafts. `arrival` and the named shots. |
| 2 | Lights cut. Shafts out, since the set's beam is a cone with a hard edge. A night sky and deep blue panes. Materials retinted. It came back with flat orange plaster, a table too dark and striped wood, and lost on every shot. |
| 3 | Real surfaces from Poly Haven: stained lime plaster on the walls, wide dark boards on tables, settles and wainscot. Beams darkened. |
| 4 | The one large change the loop asks for when it stalls: a hearth and a skull of the inn's own, in `packages/stage/src/builders/dragonbone.ts`. Fieldstones, one charred beam, a cauldron on a crane, logs on andirons, embers on ash, worn flags, and a skull with sockets, a hinged jaw and a riveted shield, set a little lower. |
| 5 | Round 4's losses put back. The room relit, the floor's nail dots off, settles in oak veneer, the shield made solid planks, the firebox sooted. |
| 5, mended | The room shot had lost to round 1: a new ceiling texture read as a pale flat lid, and the wall left of the hearth fell to black. The ceiling went back to round 1's planks, darker, one warm lamp lit that wall, and the chandelier wheels went dark. Not a sixth round: nothing else moved. |

## Where it stops

Five rounds short of the bar, so the loop stopped and shipped its best, as the skill says. Much of what holds it under 7.5 is out of this loop's reach:

- The chandelier is one builder for 13 sets. The last judge asks for chains and dripping candles. It was left alone.
- The settles come from the shared bench builder, and the window glass from the shared wall builder. Both `table` features that fail are theirs.
- The flame is drawn in `packages/stage/src/materials/surfaces.ts`, which this work was told not to edit. The hearth around it is new, and the flame is still a pale card.
- The judge reads the light as an even wash, with no edge to a pool and no fire raking the stones. Tuning lights did not cure it in five rounds. Whether it wants lights that cast shadows was not tried.
- The skull is rebuilt from lofted shapes and still reads as shapes close up. The judge asks for a sculpted skull, which is a hero prop from the makers and costs money. None was made.
- The brief asked for window shafts and the look has none. The set's beam cannot draw a soft one, the paintings show none, and the last pairwise reader marked round 1's shafts as a fault.

## What the next loop should know

- A light worktree cannot serve `/dev/stage`: it has no Clerk keys and no Convex address. The server was started with those three values read into its own process from the main checkout, with the owner's leave, and no env file was copied.
- A light worktree also lacks the figure and prop models git ignores (`asset-library/characters/*/lod1.glb`, `asset-library/props/*/lod0.glb`). Without them the cast stands as standees and the light check measures cards. Six were copied in by hand.
- On `/dev/stage`, `capture.ts --camera` throws, since it reads the lab page's `window.__lab`, and `cast=off` is not read. The cast was hidden from the `--do` expression, models and capsule shadows too, and depth of field turned off with `&dof=off`.
- `scripts/stage-textures.ts` paints with a paid image call. The textures here were downloaded from Poly Haven as they are, which is free.
- Under bloom, a fire at 2.5 with coal emissive at 3 put a haze over the whole firebox. The shipped set has the plain fire and coal at 1.5.
- Retinting a striped wood did not cure the stripes. An `image` material from a real photograph did.
- `scripts/stage-sets/dragonbone-inn.ts` was already out of step with the set's JSON. The JSON was edited by hand, so do not run the generator over it without merging first.
- `dragonbone-inn-morning` uses the new hearth and skull too. Its look is still to be made.
- Nine new files under `public/stage/textures` need `pnpm stage:sync` before a push: `plaster-lime`, `wood-dark-planks`, `stone-field` and `wood-hewn`, each with its `-normal`, and `veneer-oak`.

## Firelight, 2026-12-13

[Round 5m](http://localhost:3000/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=2026-12-12) and [Firelight](http://localhost:3000/settings/realm-of-myr/assets?env=dragonbone-inn&view=iso&scene=welcome-to-kordavos/the-dragonbone-inn&look=inn-firelight) are playable in the Asset Library. The dated look restores the old lights. The two links loaded `inn-5m` and `inn-firelight` respectively, with the same opening camera, 14 cast members and no shader errors. Both links use today's renderer. The original screenshots below predate the renderer changes.

The old JSON had eight common room points and the look added three. The evening room now uses six small fills, three spots and one probe. The hearth grazes the stone through a soft procedural map. The chandelier lights the centre table and the lantern lights the wall. Their shadow maps are capped at 1024, 1024 and 512. No added beams. The camera fill, sun and hemisphere are off. One cubemap with 64 by 64 faces supplies the room's indirect light and the reflections on figures and props. Bright pixels take less contact shading. The morning set is untouched.

### What the judges saw

The first attempt left the firebox and far table dark. In the second, Eamon scored 26 on the stairs. Moving the light brought him to 91. In the third, only the hearth won blind. The bar shelves were too dark and the light on the table spread too far. Moving the fill from the camera to the bar and narrowing the pool won all three in the fourth. A separate motion check found a farmer at the edge of the visitors' shot at 44 on High. Attempt 5 raised and moved the chandelier light. The farmer reached 54 but two of three blind readers preferred 5m's room, citing the dark ceiling and disk of shadow under the table. All three preferred the new hearth and table. The preservation judge found no other changes.

The final fix restored the previous aim and power. It softened the shadow to account for the spread of candles on the wheel and raised the look's exposure gain from 1.6 to 1.69. The farmer now measures 48 on High.

| Attempt against 5m | Room | Hearth | Table | Other details preserved |
|---|---|---|---|---|
| 3 | Worse | Better | Worse | Yes |
| 4 | Better | Better | Better | Yes |
| 5 | Worse, 1 of 3 | Better, 3 of 3 | Better, 3 of 3 | Yes |
| 5, mended | Tie, 3 of 6 | Better, 6 of 6 | Better, 5 of 6 | Yes |

The final six readers chose Firelight in 14 of 18 comparisons against the paintings. The initial shuffle put Firelight second in eight of nine pairs and all three readers picked B each time. Three fresh readers saw the same pairs in reverse order. Each build appeared first three times per shot. In room, hearth, table order, Firelight was ABB, BBB, BBB, BAA, AAA and AAA. The choices were BBB, BBB, BBB, BAA, BAB and BAA.

- **Room tied.** The new light reveals the left wall, stonework and bar shelves. The readers who favored 5m preferred its ceiling beams and light on the foreground mugs.
- **Hearth won.** The fire draws the eye instead of a bright spot on the slab. The skull and chimney stones stand out in amber light.
- **Table won.** The lamp warms the benches and reflects in the window. One reader preferred the old lantern frame, jug and table supports.
- A separate preservation check passed all six pairs. Framing, furniture, costumes, poses and props held with the cast present and absent.

Separate judges scored each view against its painting with three matched 900 by 600 crop pairs per shot. Attempt 4 scored 5.25, 4.65 and 5.85. Attempt 5 scored 5.8, 5.2 and 6.1. The final version gains on the hearth and table but falls 0.2 short of the historical room score. It still falls short of the painting target.

| Shot | 5m total | Shape | Materials | Light | Detail | Close up | Firelight total |
|---|---:|---:|---:|---:|---:|---:|---:|
| Room | 6.0 | 1.5 | 1.0 | 1.0 | 1.3 | 1.0 | 5.8 |
| Hearth | 4.5 | 1.1 | 1.1 | 1.0 | 1.2 | 1.0 | 5.4 |
| Table | 5.9 | 1.6 | 1.1 | 1.2 | 1.4 | 1.1 | 6.4 |

One of eleven features passed outright, down from three in 5m. A mixed feature counts as a miss.

- **Room.** The hearth stands out against the plaster. The ceiling loses beam faces to black. The chandelier loses its ironwork and casts little light above the candles. Plank seams are deep and the grain stretches.
- **Hearth.** The skull still reads as rods and cones. Flames form a pale row above solid peach coals. The firebox lacks masonry. Plaster and studs read well but the wainscot has horizontal panels in place of vertical boards.
- **Table.** The settles show slats and fasteners but the tabletop edges go black. The lamp throws a pool yet glare hides its base. Blue panes lack variation. The floor darkens toward the corners, but the grain streaks and the table needs a contact shadow.

### Measurements

These are the original 5m and final Firelight captures, in that order, on Ultra at 1350 by 900 and device scale 2. The camera used the position, orientation and field of view of each first painting. Motion and depth of field were off. The empty pass hid models, standees, crowds and capsule shadows. Each FPS sample counts frames over three seconds after settling. Calls and triangles were identical in the two builds. These are steady frame counts, excluding initial probe capture.

| Shot | Cast | Calls each | Triangles each | 5m FPS | Firelight FPS |
|---|---|---:|---:|---:|---:|
| Room | Empty | 78 | 253,824 | 21.24 | 38.86 |
| Hearth | Empty | 65 | 209,144 | 19.51 | 35.06 |
| Table | Empty | 46 | 115,612 | 21.89 | 40.87 |
| Room | With cast | 106 | 333,846 | 18.84 | 35.47 |
| Hearth | With cast | 87 | 289,142 | 19.55 | 35.26 |
| Table | With cast | 70 | 195,610 | 14.63 | 33.49 |

An earlier room capture varied with load, so we also timed 5m and attempt 4 in alternating order, twice per shot without saving frames. Both shared the new GTAO shader. Every shot was faster in both runs with the new rig. A room, backroom, room round trip held at 102 programs without depth of field and three static bakes. Only cast shadows kept updating. The probe and all three spot intensities went to zero in the backroom, then came back with the common room reflections.

Local evidence lives in `~/Desktop/dragonbone-inn-dream/lighting/`. Open `index.html` for the full frames or `mend-comparison.jpg` for the contact sheet. The originals are `target-{room,hearth,table}.png`, `inn-before-{empty,cast}-{room,hearth,table}.png` and `inn-mend-{empty,cast}-{room,hearth,table}.png`. The nine crop pairs are in `mend-score/`. The blind pairs are in `mend-pairs/` and `blind2/` through `blind6/` with the matching keys beside them. See `before.log`, `mend.log` and `paired-*.log` for the timing samples, `cameras.jpg` and `verify.log` for the gameplay run, and `speakers.jpg` for the speaker and glide review before the last shadow and exposure adjustment.

### Gameplay checks

The unmodified play route for `welcome-to-kordavos/the-dragonbone-inn` rendered `inn-firelight`. At 1440 by 900, device scale 2, Ultra with depth of field, `scripts/stage-verify.ts` passed 48 checks across 12 shots. All 103 programs ran. The slowest was table at 22.4 FPS. The peak was 107 calls and 0.33 million triangles in room. The lowest cast light was 73 on the hooded patron in the dark corner, up from the recorded minimum of 55 in 5m. The cutoff is 45.

Both evening encounters also passed the Balanced and High light checks, 144 with motion and 144 without. The lowest reading in each run was 48 in `an-unsolicited-opportunity`. The two logs are `inn-fixed-motion.log` and `inn-fixed-plain.log`.

Plans regenerated with no changes. The plan, stage, director, Stage package and adventure package checks passed, as did 118 Stage tests and 22 Asset Library tests. Root `pnpm typecheck` passed icons and the Vercel guard, then reported 32 TypeScript errors under `asset-library/characters/thalbern-rodin-polish/work/repro`. That scratch directory links to the pipeline under a different path. The root TypeScript check passed with just that directory excluded.
