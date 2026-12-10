# Through the gate, into the square

In Welcome to Kordavos the festival square lies straight inside the south gate: a traveller steps through the wall and is in it. The Gates of Kordavos and The Harvest Festival stay two scenes. The gate's doors, rolled almost shut, are what keeps each from having to draw the other.

Started 2026-12-09. The Gates plays with the square behind its doors, and the square with the gate at its back. The game leaves the Gates looking at the gap and opens the square from the mouth of the passage.

## Rulings

- 2026-12-09, John: you go through the gates and you are at once in the festival square. This replaces the ruling of 2026-12-08 that the square plays alone, up the street.
- 2026-12-09, John: the walls stand high and hold the whole city. The gate is mostly closed, with a narrow opening for people and merchant wagons.
- 2026-12-09, John: the doors slide. Two great wooden leaves hang from above and roll sideways, moved by a crank. The crank is on the city side only.
- 2026-12-09, John: the portcullis hangs raised in front of the wood, on the road side: a double barrier.
- 2026-12-09, John: no buildings outside the gates. It is all makeshift merchant kiosks.
- 2026-12-09, John: no rope for the line. It is one long line of merchants and their wagons, lone travellers and groups.
- 2026-12-09, John: sand underfoot is fine, but the country is not desert. Kordavos takes after Specularum in Karameikos: green, with trees.

## The gate

Chosen from pictures painted over the game's own frames, then built.

- Two oak leaves, 24 m tall and 13.4 m wide, hang flat across the passage 8 m in from the road.
- An iron beam crosses the passage behind them. Each leaf rides it on four wheeled carriages.
- A chain runs from each leaf's top to a pulley, and down to a windlass on the passage floor: a drum, a toothed wheel with a pawl, and a crank on a pinion.
- Beam, wheels, chains and windlasses are all on the city side. The road side shows oak and iron behind the raised portcullis, 5.6 m in front.
- The gap is 4 m: one wagon. Fully open, each leaf would run into a slot in the wall, and only the slot's guides are built.
- The gatehouse builder takes `slide`, the gap in metres. Left out, the doors are hinged and swung back, as every set has them today.

## Outside the wall

Built 2026-12-09, in the set itself (`kordavos-south-gate.json`), since the line's path and the ropes are the set's and not a look's.

- The houses and the far town outside the wall are gone. Open country shows past the camp.
- The country is green. The ground is a meadow, trodden to bare earth under the camp and along the road (`worn` and `path` on the `ground` material: `worn` is new, in `materials/nature.ts`). The setts keep to the city's side of the wall (`city-paving`). A strip of `earth` lies under the road and the checkpoint so a step there sounds of earth and not of leaves.
- Oaks stand among the stalls and the outer pitches and down the road past the camp. Woods close on both ends of the wall and along the skyline, about 600 trees in all, the far ones built `low`. Hedges, scrub, and strip fields east and west: stubble with haycocks, and plough. The far hills (`land`) are green.
- Every length of wall runs into the tower at each end of it (John, 2026-12-09: no gap between wall and tower). Each was a metre or two short, or stood behind its tower. A wall grows by whole bays of 14 m, so its roundels and banners stay put and the new ones are buried in the tower. The east tower moved to `[84, -12]` and the far west tower to `[-150, -8]` to stand on their walls, and the east wall ends in a tower of its own (`east-end-tower`).
- A kiosk's casks are built `rough` (a coarser turn, two hoops), which paid for the trees: the played set holds 1.08M triangles against 1.01M before them.
- `kiosk` is a new builder (`builders/market.ts`): a lean-to, a trestle under a sagging sheet, a ridge tent, a barrow or a blanket, picked at random, in drab and faded cloth. Rows of them stand behind the roadside stalls and thin out to the east, west and south. The roadside stalls are lower and often open at the back.
- The line runs straight down the road from the sergeant's table to z 128. A queue's `spacing.abreast` stands a group of travellers side by side, so the line is lone travellers and groups (`loops/queue.ts`).
- Eight wagons and two handcarts wait nose to tail up the east side of the road, a merchant at each. They do not move: the people on foot do. A gap is left at z 78 to 94 where the `gate` shot stands.
- The crowd is out among the pitches, with a little of it on the road. Walkers keep to the roadsides. The way out of the city runs through the gap in the doors.
- Two ranks of knights stand at the gap, and the watch along the head of the line.
- The Road to Kordavos ends at the back of this line (`the-gates-ahead`): its travellers stand at z 130.

Measured the same evening, with the trees and the end tower: ramparts 142 calls and 2.31M triangles, gate 158 and 1.92M, queue 157 and 1.82M. Cast light passes on all three stagings. Frame rate on a fresh browser, before the green and after: queue 20 and 19, checkpoint 17 and 15, ramparts 20 and 20.

Open:

- The set's paintings (`painted`) were made of the old ground, with the houses and ropes. Play does not use them.
- The wagons have no horses or oxen: the kit has none.
- No wagon stands in the gap itself, and the ground inside the gate is still the Gates' own.
- The camp is thin toward its edges, and the great sails are grander than the pitches round them.
- Sheaves cost about 2,000 triangles a pair, so the fields have plain cones for haycocks.
- The square, looking back out of its gate, still shows its own cobbles outside the wall and none of this country.

## What each scene draws

Each scene draws its own set whole, and of the other only what the gap and the open arch above the leaves show.

- From the queue, 40 m out, a 4 m gap shows a strip of the square about 8 m wide, and sky above the leaves.
- From the square, the gap shows a strip of the queue. Over the south roofs stand the gatehouse, its towers and the walls.
- A join's `keep` box is the part of the joined set that is built, parts and scattered crowd alike. The Gates keeps the whole square, which fits the budget: see Measured.

## Steps

- [x] Sliding doors in the gatehouse builder (`slide`), checked in the game's stage from the queue and from the city side.
- [x] The game builds a look's `join` and `edit`: `joinLook` in `asset-library/play.ts`, which the game and the library's place both call. A join has its `keep` box, a look its `empty` ground, and a joined set comes dressed as its own played look dresses it.
- [x] Measure the Gates with the square joined at the gate: draw calls, triangles and frame rate, against 300 calls and 2.5M triangles.
- [x] The Gates' look: `slide: 4` on `great-gate`, the portcullis left raised, the square joined at `[0, -67]`, and `inner-gate` and the street of festival stalls left out. Its `festival` and `city` shots moved with the square.
- [x] The Gates' own crowd keeps south of the doors (`empty`).
- [ ] Stand a wagon in the gap and guards of the watch at each windlass. Two ranks of knights stand at the gap, outside the doors.
- [ ] Inside the gate the ground is still the Gates' packed earth: the square's cobbles are on its ground disc, which a join leaves out.
- [x] The square's look: `city-gate` and the `street-south-*` rows left out, and the Gates joined at `[0, 67]` in two boxes, the gatehouse, towers and walls behind the south houses and the strip of queue seen through the gap. The far town keeps north of z 40. Nine walkers come and go through the gap (`people`, which adds crowd groups to a look).
- [x] The square's `arrival` shot, from the mouth of the passage looking in. The shot it opened on before is kept as `square`, with `gate` looking back at the doors. The party's spots stay.
- [x] The camera's sight lines and the floor plans know the shut leaves. The game's sight grid is made from the set as built, so it had them already. The leaves and windlasses are solid to walk round. `stage:plans` and `stage:check` now build each set as played (`scripts/stage-played.ts`), which also put the forest trail's moved trees on its plan and found the Gates' lantern hanging from a hidden awning: it stands on a post now. `stage:check`, `stage:plans:check`, `stage:director` and `packages:check` pass.
- [x] The square's cast light passes `scripts/stage-verify.ts --look=play`. The gatehouse's shadow falls on the south-east corner and leaves the party lit.
- [ ] The square's kept shots (`square`, `wide`, `play`) answer yes to the dream loop's preservation check. `wide` now sits in front of the gate, closer and wider.
- [x] The crossing is a cut. The Front of the Line's way out is the `gateArch` mark, and the view the game takes of it looks up the passage at the gap, with the square through it. The square's set has an `arrival` shot from the mouth of the passage, its staging opens on it, and the scene's `where` says the party came straight through the gate. Not watched in a played game yet: the establishing take glides from there to behind the party.
- [x] `asset-library/README.md`: a join in play, `keep` and `empty`.

## Measured

2026-12-09, `scripts/stage-verify.ts --look=play` on the Gates, ultra tier, dev build, with the doors shut both times.

| Shot | Doors alone | With the square |
| --- | --- | --- |
| gate | 132 calls, 1.09M, 22 fps | 148 calls, 1.56M, 22 fps |
| queue | 130 calls, 0.84M, 26 fps | 147 calls, 1.31M, 23 fps |
| checkpoint | 122 calls, 0.90M, 19 fps | 130 calls, 1.33M, 19 fps |
| ramparts | 130 calls, 1.58M, 21 fps | 132 calls, 2.03M, 21 fps |
| party | 124 calls, 0.94M, 17 fps | 126 calls, 1.36M, 19 fps |
| twoshot | 124 calls, 0.94M, 15 fps | 126 calls, 1.35M, 17 fps |
| close | 116 calls, 0.93M, 18 fps | 138 calls, 1.36M, 15 fps |

The square adds about 0.45M triangles, up to 22 draw calls and 382 people. Frame rate moves by less than it does from one run to the next. Every cast member's light passes.

The same evening, on the square, with the machine busier, so its frame rates read against each other and not against the table above.

| Shot | Square alone | With the gate |
| --- | --- | --- |
| square | 130 calls, 0.46M, 13 fps | 143 calls, 0.82M, 10 to 13 fps |
| stage | 107 calls, 0.43M, 9 fps | 125 calls, 0.92M, 8 to 10 fps |
| overview | 134 calls, 0.46M, 11 fps | 143 calls, 0.85M, 11 fps |
| party | 103 calls, 0.42M, 14 fps | 132 calls, 0.83M, 12 to 13 fps |
| jewels | 105 calls, 0.43M, 9 fps | 124 calls, 0.87M, 9 fps |
| spices | 101 calls, 0.42M, 9 fps | 123 calls, 0.87M, 8 to 12 fps |
| fortune | 103 calls, 0.43M, 10 fps | 122 calls, 0.91M, 10 fps |
| fire | 101 calls, 0.42M, 11 fps | 122 calls, 0.92M, 8 to 11 fps |

The gate adds about 0.4M triangles, up to 29 draw calls and 419 people of the queue, most of them out of sight. Frame rate holds within what two runs differ by.

## Later

- A walk through the passage in place of the cut.
- The gate rolling shut, for a scene that wants it: each leaf's place is one number.
- The gate behind the square's other variants: the clan conflict, dawn and the funeral.

## To measure, not assume

- Whether 24 m leaves or shorter ones read better from the square. The pictures drew them at about half the arch.
- What the south street's 18 m mouth shows of the gate, which is 26 m wide.
