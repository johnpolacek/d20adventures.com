# Harvest Square, Opus 5.6

Set `realm-of-myr/kordavos-harvest-square`, staging `welcome-to-kordavos/the-harvest-festival`, build `opus-5.6`.

## Critical features

Written from the paintings on 2026-12-21, before round 0. They do not change during the loop.

**jewels**
1. The awning: cream sewn canvas with folds, seams and an uneven hem, on a peeled-log rail and posts.
2. The counter: heavy planks with velvet-lined trays, each gem and setting readable on its own.
3. The nearest cobbles: rounded, worn stones with real relief, dirt and straw in the joints.
4. The house behind: dark studs, crumbling plaster over brick, lattice windows.

**party**
1. The nearest cobbles: large, varied stones with earth and straw between them, raked by the light.
2. The fronts: a grid of dark timber, shuttered leaded windows, stained and cracked plaster.
3. The gate at the street's end: a crenellated arch between two round towers, sky through it.
4. The light: low warm sun, with a hard-edged roof shadow across the cobbles.

**square**
1. The ring of half-timbered houses, mossy brown tile roofs and round towers against a blue, clouded sky.
2. The stalls: sagging sewn canvas in rust, ochre, green, cream and wine about the orange stage, with produce.
3. The cobbles, reading stone by stone across the square, with the big roof shadow lower left.
4. Crisp orange, green and cream bunting, dark lamp posts and the two heraldic banners.

## Rounds

Each round is judged from fresh frames with the cast present, 2700 by 1800, high tier, resolution fixed.

| Round | Jewels | Party | Square | Critical features passed | Pairwise | Preservation |
|---|---|---|---|---|---|---|
| 0 | 5.2 | 4.8 | 6.5 | 4 of 12 | first | first |
| 1 | 5.6 | 5.9 | 6.6 | 8 of 12 | better in all three | no: poles through awnings, a tear in the stage canopy, a gap in the jewel stall curtain, a floating beam |
| 2 | 6.5 | 6.5 | 6.3 | 7 of 12 | better in all three, the square by a little | no: loose bunting ends, empty baskets, shutters that read as strips |
| 3, kept | 6.1 | 6.3 | 6.6 | 11 of 12 | better in all three | no, then yes after repairs: missing lower windows, basket produce through the weave, overlapping pumpkins, glowing white hair, faded side curtains, pale barrels |

- Each round had a fresh judge, so totals drift between rounds. Round 3 beat round 2 in every blind pair but scored lower on jewels and party.
- The critical feature round 3 fails is the house behind the jewel stall.
- Rounds 0 and 1 were scored on still frames without smoke and fire. Rounds 2 and 3 had motion on.
- The repairs came after round 3 was scored. One bunting string was then moved off a beam, after the second preservation check.

## Final comparison

Astra 6.3 was labelled Codex 6 when these were written. Its id is still `codex-6`.

Opus 5.6 is round 3 with its repairs. All three builds were captured on 2026-12-21 from the same painted cameras with the same cast, 2700 by 1800, high tier, resolution fixed, motion on and depth blur off. The names were hidden and the letters dealt afresh for each view and each judge.

| Judge | View | Opus 5.6 | Astra 6.3 | Original |
|---|---|---|---|---|
| Claude | jewels | 7.1 | 4.5 | 2.9 |
| Claude | party | 7.2 | 4.2 | 2.5 |
| Claude | square | 7.5 | 4.5 | 3.4 |
| Codex CLI, gpt-6.3-astra | jewels | 7.8 | 5.1 | 3.7 |
| Codex CLI, gpt-6.3-astra | party | 8.3 | 5.1 | 3.6 |
| Codex CLI, gpt-6.3-astra | square | 8.3 | 5.4 | 4.2 |

Opus 5.6 ranks first in every view with both judges. It is not a clear win, which needs 8 or higher in all three.

An earlier Claude judge saw frames with depth blur on, which smeared the distance in Astra 6.3 and Original. It gave Opus 5.6 7.1, 7.6 and 7.7, Astra 6.3 4.7, 4.0 and 3.7, and Original 3.3, 2.6 and 3.0. Those frames were replaced after its verdict was read. A Codex run on them was stopped before it scored.

- The crowds differ. The played look joins the South Gate and its people, 737 in all. Opus 5.6 keeps the set's own 454.
- The played look also shows the South Gate's plank doors in the party view and a dome in the square view, which the paintings do not. Both judges marked Astra 6.3 and Original down for the doors, and Claude for the dome too.

## After scoring: the South Gate restored

John asked for the real gate back on 2026-12-21. The paintings are older than the rulings of 2026-12-09 in `plans/kordavos-gate-to-square.md`, which put the South Gate and its rolling doors at the square's back. The build scored above had a painted arch and a street there, so its party score rewards a gate the game does not want, and Astra 6.3 and Original lost points for the right one.

- The build now joins the South Gate as the played look does, with its people. The doors, beam, wheels, chains, windlasses and portcullis are the gate's own shapes, in this build's oak and iron.
- The painted arch, its street and the hills past it are gone. The ground plan matches the played square's, all 152 solids.
- The sun stands higher, so the gatehouse does not shade the party. The square loses the roof shadow at its lower left.
- This version has not been judged.

| High tier, gate restored | FPS | Draw calls | Triangles |
|---|---|---|---|
| jewels | 28.7 | 138 | 0.88M |
| party | 28.9 | 193 | 1.04M |
| square | 27.7 | 195 | 1.35M |

The stage shot ran at 16.3 fps in one pass and 28.0 in the next. Every other shot ran at 27 or more.

### The church and the darker doors

John asked for the dome back if it stands for a real building, and for darker wood in the doors.

- It is the Church of Valkara. `content/settings/realm-of-myr/maps/kordavos.json` puts it in the Old Quarter, up the city from the square. It stands where the played look has its dome, at the end of the north street.
- `fairTemple` in `packages/stage/src/builders/fair.ts` draws it for this build alone: stone drum, buttresses, saints' windows in dark coloured glass, tiled dome on stone ribs, and the Church's compass star.
- The doors' oak is darker, and the haze starts 22 m from the eye so it no longer greys them. In the party view they now measure within 7 levels of the Astra 6.3 doors in each colour channel.
- The paintings show neither the church nor the rolling doors. This version has not been judged either.

| High tier, with the church | FPS | Draw calls | Triangles |
|---|---|---|---|
| jewels | 39.9 | 138 | 0.90M |
| party | 48.0 | 193 | 1.04M |
| square | 44.5 | 196 | 1.38M |

Slowest shot: the fire-eater at 39.5 fps. This pass had half the memory free, so do not read it as faster than the one above.

## Cost, as scored

`scripts/stage-verify.ts` at the game's cameras with motion on, one fresh browser for each build. Frame rate moves by several frames between runs.

| High tier | Opus 5.6 | Astra 6.3 | Original |
|---|---|---|---|
| jewels | 25.2 fps, 125 calls, 0.80M | 45.2 fps, 139 calls, 0.62M | 44.1 fps, 118 calls, 0.43M |
| party | 30.5 fps, 126 calls, 0.77M | 51.2 fps, 171 calls, 0.85M | 47.2 fps, 152 calls, 0.66M |
| square | 32.5 fps, 178 calls, 1.29M | 43.5 fps, 182 calls, 0.92M | 37.1 fps, 150 calls, 0.59M |
| slowest shot | fire, 22.4 fps | stage, 31.3 fps | arrival, 36.0 fps |

On balanced, Opus 5.6 runs at 46 to 59 fps. Two earlier passes with little memory free were slower: 14 to 25 fps on high, and one balanced shot at 11.8, under the floor of 12.

## Remaining flaws

- Cobbles are too pale and mixed in colour, with hard black edges and too much even straw.
- Damp streaks on blank walls are thin and evenly spaced, and read as drawn on.
- The jewel stall's awning hangs as one tall front sheet and hides its sunlit top.
- The jewel view is darker and less hazy than the painting. Barrel hoops are flat black bars.
- The square's awnings are too clean and smooth. Roof tiles run in very regular rows.
- Gate and tower stone is too even and clean. Brazier smoke reads as a flat pale blob.
- In the overview, the street behind the stage fades to a grey smear.
