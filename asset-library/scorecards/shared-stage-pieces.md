# Shared stage pieces (chandelier, settle, flame, leaded glass): scorecard

Date: 2026-12-11 · Test bed: The Dragonbone Inn's played look, against its own three paintings (`room`, `hearth`, `table`) · Judged by: a fresh agent a round, shown the target, the live frame and nine matched crops at native pixels, and told nothing of what changed
Evidence: `~/Desktop/shared-stage-pieces/`: `target-*`, `pieces-r0-*` to `pieces-r2c-*`, and `crops/`. Frames are 2700 by 1800, empty of people, with a second set of each round's frames with the cast in (`-cast-`).

The inn's own loop stopped at 4.5 to 6 with four shared pieces named as what held it there (`dragonbone-inn-look.md`). This work rebuilt those four, each behind an option, so a set that does not ask builds as it did. It moved the inn a little and did not reach its 7.5.

## What was built

Every form is opt-in. The default of each option draws the old piece.

| Piece | Where | Ask for it with | What it draws |
|---|---|---|---|
| Chandelier | `chandelier` in `packages/stage/src/builders/tavern.ts` | `style: "forged"`, with `halo: true` and `tier: <n>` if wanted | A wheel on a forged chain, candles in iron cups with wax over the lip and teardrop flames. `halo` lays a soft glow about each flame. `tier` hangs a small ring of that many candles under the hub. |
| Settle | `bench`, same file | `style: "slatted"`, on a bench with `back` set | Boards with eased edges meeting at hairline gaps, a nailed rail, arms and a slatted front under the seat. Roles `gap` and `nail`. |
| Leaded window | `wall`, same file | `glazing: "leaded"` | A stout frame, timber mullions and lead cames about small panes. Role `quarry` for the panes. |
| Lamp flame | new builder `flame`, same file | `type: "flame"`, with `size` and `glow` | A teardrop flame and three crossed glow cards, to set inside a lamp built of primitives. |
| Fire | `fire` materials, `packages/stage/src/materials/surfaces.ts` | `form: "tongues"` or `form: "halo"` | `tongues` draws separate licking tongues over a hot bed. `halo` is the soft round glow about a candle. The default, `cards`, is untouched. |
| Glass | `glass` materials, same file | `form: "seeded"` | Each pane its own tone, with rain specks and less of the sky's reflection. |

Both inn sets ask for all of them. The night set also has `halo` on its chandeliers and seeded glass.

Proof that nothing else moved: a scratch script built all 41 sets before and after and hashed each one's geometry, footprints and anchors. Only `realm-of-myr/dragonbone-inn` and `realm-of-myr/dragonbone-inn-morning` changed. The script was not kept in the repo.

## Scores (out of 10)

| Shot | Round 0 | Round 1 | Round 2 | Round 2b | Still short |
|---|---:|---:|---:|---:|---|
| `room` | 6.0 | 6.0 | 6.0 | **6.0** | The floor is clean satin with a rope-like seam and no sheen pooling. The skull is dark against the stone where the painting's is the brightest thing in the room. |
| `hearth` | 4.5 | 4.8 | 4.5 | **4.6** | The skull is still shapes, with two horns for the painting's one. The flames are flat cards, the embers do not glow, and no orange light rakes the stones. |
| `table` | 5.9 | 6.2 | 5.8 | **6.2** | The judge still reads the glass as one flat blue and the lantern as throwing no pool. The settle wood looks new. |

- Round 0 is the inn as it shipped. Round 2c, the round that shipped here, is round 2b with one material changed, the cauldron, and was not scored whole.
- Judges differ by half a point from one to the next, so the side-by-side reading is the steadier one:

| Round | Against | `room` | `hearth` | `table` | Preservation | Kept as best |
|---|---|---|---|---|---|---|
| 1 | round 0 | better | better | better | yes | yes |
| 2 | round 1 | better, narrowly | worse | better | no, `table` | no |
| 2b | round 1 | better, slightly | worse, slightly | better | yes | no |
| 2c | round 1 | split, see below | better, narrowly | better | as 2b | yes, shipped |

- Round 2's losses: the new flames read pale and see-through, a glare patch burned out on one window sash, white specks stood on the panes, and moving a room light to the lantern left the frame a quarter darker.
- Round 2b put the fire and both room lights back to round 1's. It lost `hearth` on one thing, a cauldron that shone like polished copper.
- Round 2c's `room`: one reader chose round 1 for its bigger candle glows and third ring. A second fresh reader, and round 2b's reader on a frame that differs only in the far pot, chose the two rings and crisp flames, counting two rings in the painting. Two of three, so it shipped.
- Critical features, eleven in all: six pass in round 2b, against three in the inn as it shipped. New passes are the chandelier, the chimney breast and mantel, and the table and settles. The windows and lantern still fail for the judge, though both pairwise readers saw the lit lantern and the darker glass.
- Wood and light in round 2b, by eye on the eight lines of `.agents/skills/3d-wood-lighting-scorecard/references/rubric.md`: grain 5, key and fill 4, shadows 6, shafts 2, rays 1, tone 5, texture 6, sheen 4. None was measured.
- The cast in round 2b's frames: most read. The figures by the hearth take the wall's orange, the armoured figure at the bar is dark against dark shelves, and the tall figure by the corner table still loses his legs to the black corner.

## Measured, not judged

Ultra tier, 1350 by 900 at device scale 2. The budget is 300 calls and 2.5 million triangles.

| Round | Calls, empty | Calls, with cast | Most triangles | Frames a second, empty | With cast | Lowest cast light |
|---|---|---|---|---|---|---|
| 0 | 44 to 75 | 87 to 122 | 0.36M | 15 to 17 | 12 to 13 | not kept |
| 1 | 46 to 79 | 89 to 126 | 0.39M | 13 to 16 | 8 to 11 | the traveller 55 |
| 2 | 49 to 82 | 92 to 129 | 0.41M | 14 to 15 | 9 to 10 | the traveller 54 |
| 2b and 2c | 49 to 81 | 92 to 128 | 0.41M | 14 to 15 | 11 to 12 | the traveller 55 |

- Round 1's frame rate with the cast was read with the machine's load at 14, so it is not to be trusted. The rate moves by two or three frames with load alone.
- Cast light is `scripts/stage-verify.ts --look=play --staging=welcome-to-kordavos/the-dragonbone-inn`, where a figure passes at 45. Each round: 47 checks pass, none fail.
- Checks on the shipped round: `stage:plans:check`, `stage:director` (17), `stage:check` (110), `@d20/stage` `check` and `test` (103), `packages:check`, `vercel:guard` and the root `tsc`. `icons:check` fails on icon sets in `/ui` that this work did not touch, so `pnpm typecheck` stops there.

## Rounds

| Round | Changed |
|---|---|
| 0 | The inn as it shipped, captured before any edit. |
| 1 | The four pieces built and asked for by both inn sets. Chandeliers forged, with halos and a third small ring. Settles of boards. Leaded lights in three walls. The fire in tongues. |
| 2 | The third ring off. Warm wax and flames. Settle boards solid with nails. Seeded glass. A lit wall lantern. A firebox glow, new flame layout and two room lights moved, which lost `hearth` and broke `table`. |
| 2b | Fire, firebox and both room lights back to round 1's. One small warm light at the lantern. Glass evened out, with no specks and darker lead. Settle wood warmer, grain along the seat. |
| 2c | The cauldron made dull black iron. Nothing else. |

## Where it stops

- The skull is the largest fault left in two shots. It wants a sculpted model from the makers, which costs money. None was made.
- The flame is still cards. AgX tone mapping pales anything bright, and drawing fire outside tone mapping lives in `packages/stage/src/render`, which this work was told not to edit.
- The floor, the ceiling planks, the plaster and the wainscot were out of scope here and are named by every judge.
- The judge wants pools of light with an edge and a fire that rakes the stones. That is lights that cast shadows, not tuning, and was not tried.

## What the next loop should know

- `dragonbone-inn-morning` asks for the new pieces too and was never captured. Its look is still to be made.
- `scripts/stage-hazards.ts` knew `hearth` and not `innHearth`, so both inn plans read as stale on `main` and lost the hearth's hazard. It is put right here.
- A pot beside a strong light will not go dark as a plain material. A non-metal keeps a 4% reflection whatever its colour, and the belly stayed orange at pure black. Full metalness with a dark tint cured it, through the `image` type, since the `metal` type adds hammered noise that reads as blotches.
- Moving a room light to sit at a lamp darkened the whole frame. A lamp wants its own small short-range light, and the room's lights left where they are.
- Seeded glass with a wide pane-to-pane range reads as broken panes. It ships at 0.9 to 1.1.
- The flame edits sit in and beside `fire` in `surfaces.ts`, which the `stage-fps` branch does not touch. The rest of that file is rewritten there, so expect to merge by hand.
- With the lid shut the Mac sleeps and a capture stops until it wakes.
