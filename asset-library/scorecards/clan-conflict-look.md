# The square of the clan conflict, played look: scorecard

Date: 2026-12-11 · Target: the set's own three paintings (`standoff`, `sides`, `heroes`), each from its painting point · Judged by: a fresh agent, shown the target, the live frame and nine matched crops at native pixels, and told nothing of what changed
Evidence: `~/Desktop/clan-conflict-look/`: `target-*`, `conflict-r0-*` to `conflict-r2-*`, `conflict-r1b-*` and `crops/`. Frames are 2700 by 1800, empty of people, with a second set of each round's frames with the cast and crowd in (`-cast-`).

This is a variant, not a loop of its own. The square is the festival square under another name, so the look shares the festival's dressing whole and adds only what a standoff needs. It was given a round 0, a round 1 and one mend. The mend lost, and round 1 shipped. It scores where the festival look does (`harvest-square-look.md`, 4.0 to 5.0), for the festival's reasons.

## What is shared and what is its own

- Shared, as `SQUARE_DRESS` in `asset-library/looks.ts`: the festival's `materials`, `atmosphere`, `edit` and `join`. Both entries spread the one object. The festival entry reads byte for byte as it did before.
- Its own: the festival's three lamps and one soft warm fill over the standoff, the party's four rings, three `empty` boxes that clear the standoff ground and the walk across it, three banks of watchers (26, 26 and 10, turned to the standoff), `open: "standoff"`, and the shots `standoff`, `sides`, `heroes` and `play`.
- The `join` came across with the rest: the edit takes out the painted gate and the south streets, and without the Gates joined there the square has a hole at its back.

## Scores (out of 10)

| Shot | Round 1 | Still short |
|---|---:|---|
| `standoff` | **4.3** | Cobbles are pink cells floating in smooth mortar. Plaster is streaked like hanging cloth. Shutters are flat slabs over plain panes. The left house front is in dull shade. |
| `sides` | **3.7** | The tall row on the right is in shade where the painting lights it hard. The same cobbles and plaster. No bunting across the row. |
| `heroes` | **5.3** | Cobbles fill most of the frame. Awnings ridge like corrugated sheet. The far plaster's peel reads as speckle. |

- Round 0 was not judged. With no look, the page plays the set's paintings, so round 0 is the target itself with the cast as cards.
- Round 2 was not scored. Blind and side by side against round 1 it lost all three shots, empty and with the cast in.
- Preservation, round 2 against round 1: no on `standoff` and `sides`, yes on `heroes`. Where the new low sun grazed the plaster, its cracks turned to jagged dark dashes.
- Critical features, ten in all: six pass in round 1. They are the harvest dressing in `standoff`, the stall and its brazier in `sides`, and all four in `heroes`: the stage, the stalls, the bunting and lamps, and the ring of houses. The four that fail are houses and cobbles, twice each.
- The cast in round 1: the four in front read clearly in all three, and the two sides read as two groups. Figures are brown and orange on brown ground, so separation is weak. The crowd on Larya's side stands in a fairly even back line.

## Measured, not judged

Ultra tier, 1350 by 900 at device scale 2. The budget is 300 calls and 2.5 million triangles.

| Round | Calls, empty | Calls, with cast | Most triangles | Frames a second, empty | With cast | Lowest cast light |
|---|---|---|---|---|---|---|
| 0 | 61 to 78 | 103 to 127 | 0.20M | 32 to 34 | 30 to 32 | not measured |
| 1 | 92 to 94 | 152 to 157 | 0.88M | 26 to 27 | 21 to 22 | Larya's retainer 83 |
| 2 | 92 to 94 | 152 to 157 | 0.89M | 25 to 27 | 21 to 22 | Larya's kinswoman 53, three of ten shots |

- Cast light is `scripts/stage-verify.ts --look=play --staging=welcome-to-kordavos/clan-conflict`, where a figure passes at 45. Round 1: 58 checks pass, none fail, at 141 to 167 calls and 0.81 to 0.87 million triangles over its ten shots.
- Round 2's light check was stopped after three shots, when free memory on the machine fell under its floor. Round 2 did not ship, so it was not run again.
- Round 1 was put back by hand after round 2 and recaptured. Its three empty frames differ from the first round 1 frames by a mean of 0.000.
- Checks on the shipped round: `stage:plans:check`, `stage:check` (110), `stage:director` (17), and `@d20/stage` `check` and `test` (103). The conflict set's plan is built from its played look, so it was written again once (`pnpm stage:plans`) and now carries the joined gate.

## Rounds

| Round | Changed |
|---|---|
| 0 | No look. The page plays the paintings. |
| 1 | The look, as above. |
| 2 | One mend: a sun of its own, low in the north-west, exposure up a little, and the banks of watchers broken into knots. Lost, and put back. |

## Where it stops

- The cobbles, the plaster and the windows are the festival dressing's, and each judge asks for them to be rebuilt, not tuned. That is the festival look's next loop, and this look takes whatever it gains.
- The paintings show a far arch at the end of a long street. The game stands the Gates' own gatehouse there, close, with its great doors. A third of `standoff` and `sides` is dark wood and brick for it. That is by design and costs both shots their depth.
- The sun. The paintings light house fronts that face north and keep most of the ground lit, which one sun cannot do. Round 2 chose the fronts and lost the ground. Round 1 keeps the ground.
- Fine pale dust floats in every frame. It is the set's `life.dust`, 900 motes, and no field of a look reaches `life`.
- The paintings string bunting across the south-east row. The set's bunting parts have no ids, so `edit` cannot reach them.
- Eleven of the fifteen cast stand as cards: the six of the two clans, not yet made, and the five merchants, who have no model either.

## What the next loop should know

- A card standee throws a cross-shaped sun shadow on the ground in front of it (`figures/standees.ts`). It goes when the figure is made.
- A pale disc with a hard rim shows under the dwarf and the halfling in `heroes`. It is the capsule shadow (`three-kit/capsule-shadows.ts`): with capsule shadows off it is gone. It shows in play, in the inn too, and is not a look's to mend.
- `empty` drops a walker only when a point of its path falls inside a box, so the walk across the square needed a small box on its west end.
- The look's shots were captured by setting each painting's camera by hand on `/dev/stage`. They were not each opened in `/dev/stage-lab`, and rings show only there.
