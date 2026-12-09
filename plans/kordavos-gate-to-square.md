# Through the gate, into the square

In Welcome to Kordavos the festival square lies straight inside the south gate: a traveller steps through the wall and is in it. The Gates of Kordavos and The Harvest Festival stay two scenes. The gate's doors, rolled almost shut, are what keeps each from having to draw the other.

Started 2026-12-09. Until this is built, the game plays each set alone: the Gates sees a painted gate 120 m up a street, and the square sees a painted gate 112 m behind it.

## Rulings

- 2026-12-09, John: you go through the gates and you are at once in the festival square. This replaces the ruling of 2026-12-08 that the square plays alone, up the street.
- 2026-12-09, John: the walls stand high and hold the whole city. The gate is mostly closed, with a narrow opening for people and merchant wagons.
- 2026-12-09, John: the doors slide. Two great wooden leaves hang from above and roll sideways, moved by a crank. The crank is on the city side only.
- 2026-12-09, John: the portcullis hangs raised in front of the wood, on the road side: a double barrier.

## The gate

Chosen from pictures painted over the game's own frames, then built.

- Two oak leaves, 24 m tall and 13.4 m wide, hang flat across the passage 8 m in from the road.
- An iron beam crosses the passage behind them. Each leaf rides it on four wheeled carriages.
- A chain runs from each leaf's top to a pulley, and down to a windlass on the passage floor: a drum, a toothed wheel with a pawl, and a crank on a pinion.
- Beam, wheels, chains and windlasses are all on the city side. The road side shows oak and iron behind the raised portcullis, 5.6 m in front.
- The gap is 4 m: one wagon. Fully open, each leaf would run into a slot in the wall, and only the slot's guides are built.
- The gatehouse builder takes `slide`, the gap in metres. Left out, the doors are hinged and swung back, as every set has them today.

## What each scene draws

Each scene draws its own set whole, and of the other only what the gap and the open arch above the leaves show.

- From the queue, 40 m out, a 4 m gap shows a strip of the square about 8 m wide, and sky above the leaves.
- From the square, the gap shows a strip of the queue. Over the south roofs stand the gatehouse, its towers and the walls.
- So a join needs a `keep` box: the part of the joined set that is built, parts and scattered crowd alike.

## Steps

- [x] Sliding doors in the gatehouse builder (`slide`), checked in the game's stage from the queue and from the city side.
- [ ] The game builds a look's `join` and `edit`. Today `builtPlay` (`asset-library/play.ts`) skips both when a look has a join, and only the library's `scene.ts` builds them. Move the joining into one place both call, and give a join its `keep` box.
- [ ] Measure the Gates with the square's slice joined at the gate: draw calls, triangles and frame rate, against 300 calls and 2.5M triangles. If it is over, narrow `keep` before anything else.
- [ ] The Gates' look: `slide: 4` on `great-gate`, the portcullis left raised, the square joined at the gate's inner face in place of `[0, -112]`, and `inner-gate` left out. Its `festival` and `city` shots move with the square.
- [ ] Clear the Gates' crowd from the doors' line and from the two windlasses. Stand a wagon in the gap and guards of the watch at it and at each windlass.
- [ ] The square's look: leave out `city-gate` and the `street-south-*` rows, and join the Gates' gatehouse, towers and walls behind the south houses, the queue's strip with them.
- [ ] The square's `arrival` shot, taken from under the gate's arch looking in. The party's spots stay unless the gate crowds them: they stand about 20 m inside the south houses.
- [ ] The camera's sight lines and the floor plans know the shut leaves (`src/spec/sight.ts`, `pnpm stage:plans`). Then `pnpm stage:check`, `pnpm stage:plans:check` and `pnpm stage:director`.
- [ ] The square's three kept shots answer yes to the dream loop's preservation check, and its cast light passes `scripts/stage-verify.ts --look=play`.
- [ ] The crossing is a cut: the Gates' last beat frames the gap, and the square opens on `arrival`.
- [ ] `asset-library/README.md`: a join in play, and `keep`.

## Later

- A walk through the passage in place of the cut.
- The gate rolling shut, for a scene that wants it: each leaf's place is one number.
- The gate behind the square's other variants: the clan conflict, dawn and the funeral.

## To measure, not assume

- Where the square's origin lands. Its south houses stand 34 m south of its middle and the passage ends 28 m inside the gate's face, so about `[0, -66]` from the Gates, less whatever apron reads best.
- Whether 24 m leaves or shorter ones read better from the square. The pictures drew them at about half the arch.
- What the south street's 18 m mouth shows of the gate, which is 26 m wide.
