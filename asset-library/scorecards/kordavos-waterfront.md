# The Silver Serpent and Kordavos docks

15 December 2026. Both Codex 6 builds are the game defaults. Press B in the Asset Library for the originals. All four views remain below the [8/10 target](environment-review.md).

Blind comparisons against the original sets favored Codex 6 in all four views. The daylight on the beams, scales above the bar, harbor reflections and weathered warehouse planks decided the comparisons. A separate review confirmed the cast, landmarks and framing held in all four.

## The Silver Serpent Tavern

[Played](/settings/realm-of-myr/assets?env=silver-serpent-tavern&view=iso&scene=welcome-to-kordavos/the-silver-serpent-tavern&look=codex-6) · [Original](/settings/realm-of-myr/assets?env=silver-serpent-tavern&view=iso&scene=welcome-to-kordavos/the-silver-serpent-tavern&look=original)

The brass pendant and candle wheels lead the eye to the blue arch. Overlapping silver plates follow the sign above Harron. The wall lamp lights the dockworkers by the carved map. The targets used the relit first pass with the cast. Edges within 2 and 8 pixels measured 81% and 95% for the hall, 84% and 97% for the bar.

| Review | Hall | Bar | Blind comparison to best | Other details preserved |
| --- | ---: | ---: | --- | --- |
| Relit starting frame | 5.6 | 4.7 | Baseline | Baseline |
| Wood, light pools and scales | 6.5 | 6.0 | Both better | Yes |
| Silver plates, worn wood and fittings | 6.4 | 5.9 | Both better | Yes |
| Change to the candle shadows | 6.1 | 6.4 | Both worse, reverted | Yes |
| Required visibility correction | 6.3 | 6.2 | Hall worse by a small margin, bar tied | Yes |

The preferred lamp angle left one dockworker at 44 in the Balanced map view. The renderer requires 45. Re-aiming the wall lamp raised him to 46 and kept the map slightly dimmer. This correction was necessary for playability. No further tuning followed the failed lighting rebuild.

- Hall. The caged lamp reads against the arch. The floor wear repeats, the boots and posts lack contact shadows, and the wheel, straps and surrounding beams need more convincing brass and reflected candlelight.
- Bar. The scales hold their shape. The relief and shelf highlights, the candle pool under the mugs and the lantern against worn timber all fell short. The light streak on the table is too white.

## Arrival at the Docks and Mystery Cargo

[Arrival](/settings/realm-of-myr/assets?env=kordavos-docks&view=iso&scene=welcome-to-kordavos/arrival-at-the-docks&look=codex-6) · [Warehouse 14](/settings/realm-of-myr/assets?env=kordavos-docks&view=stage&scene=welcome-to-kordavos/mystery-cargo&look=codex-6&shot=warehouse14) · [Original](/settings/realm-of-myr/assets?env=kordavos-docks&view=iso&scene=welcome-to-kordavos/arrival-at-the-docks&look=original)

The ship catches the sun on ochre canvas above the granite quay. A lantern picks out the shed entrance. The back of the warehouse stays dark around the freight. Each target used its encounter's opening camera. Edges within 2 and 8 pixels measured 88% and 98% for the quay, 82% and 97% for the warehouse.

| Review | Quay | Warehouse 14 | Blind comparison to best | Other details preserved |
| --- | ---: | ---: | --- | --- |
| First frame | 5.5 | 5.0 | Baseline | Baseline |
| Weathering and warehouse fittings | 5.8 | 5.8 | Both better | No, a dark patch under the left arch |
| Granite, lanterns and sunlight | 6.0 | 6.1 | Both better than first frame | Yes |
| Sail light, floor shadows and recessed freight | 5.9 | 6.4 | Quay better, warehouse worse | Yes |
| Restored sun angle and paving, softened folds | 6.0 | 6.4 | Both better than the granite pass | Yes |

- Quay. The sails need billow and overlapping shadows. The gilded strakes lack broken reflections in the water. The wet paving and directional shadows still read as broad patches.
- Warehouse 14. The dark doorway framing the freight passed. The grain above the lantern, wear at the foot of the shed and boot shadows on wet cobbles still need work.

The rebuilds stopped short of the visual target. The next useful work is a change to the way the 3D surfaces, sail geometry and shadows are built. Keep the shared builders and the wrecked docks isolated from these experiments.

## Renderer checks

Both builds use build ID `codex-6`. Captures used High at device scale 2. The measurements below used the game renderer with the cast before promotion. The ordinary play route then passed all 70 still views on Balanced and High with the same build ID. Load time is local development time in seconds. Each row lists its slowest camera, peak calls and triangles, and lowest measured character light. These extremes can occur on different shots.

| Scene and tier | Motion | Shots | Load | Slowest | FPS | Calls | M triangles | Light |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Tavern / balanced | still | 9 | 3.6 | arch | 59.8 | 81 | 0.28 | 46.0 |
| Tavern / high | still | 9 | 3.3 | hall | 39.5 | 85 | 0.29 | 47.0 |
| Tavern / balanced | motion | 9 | 3.5 | dockworkers | 58.9 | 146 | 0.56 | 46.0 |
| Tavern / high | motion | 9 | 2.9 | harron | 46.2 | 150 | 0.57 | 47.0 |
| arrival-at-the-docks/balanced | still | 14 | 4.6 | party | 59.6 | 178 | 0.48 | 101.0 |
| arrival-at-the-docks/high | still | 14 | 4.2 | hatch | 47.2 | 187 | 0.55 | 104.0 |
| mystery-cargo/balanced | still | 12 | 3.7 | alaric | 59.8 | 188 | 0.51 | 97.0 |
| mystery-cargo/high | still | 12 | 3.3 | inside | 49.9 | 193 | 0.55 | 98.0 |
| arrival-at-the-docks/balanced | motion | 14 | 3.9 | crew | 59.8 | 221 | 0.59 | 101.0 |
| arrival-at-the-docks/high | motion | 14 | 2.9 | hatch | 44.4 | 225 | 0.63 | 104.0 |
| mystery-cargo/balanced | motion | 12 | 3.6 | alaric | 59.5 | 226 | 0.58 | 97.0 |
| mystery-cargo/high | motion | 12 | 3.0 | hatch | 45.3 | 234 | 0.63 | 98.0 |

The motion pass initially cost 380 calls on Balanced and 384 on High in the quay view. Batching 20 small skiffs by material and keeping two larger boats separate reduced that to 219 and 223. The hulls, decks and rails still follow the individual buoyancy transforms. They no longer cast separate shadows on the water.

The tavern uses ten lights including three shadow spots. Warehouse 14 uses nine lights including two shadow spots. Both rooms have bounce and reflections. The builds preserved the original footprints, anchors, cameras, paths and story props. No hidden views in 173 tavern, 54 arrival and 67 cargo sight lines. The original blocks on some direct walks remain.

The B comparison preserved the moved camera position, target and field of view through two switches in both Stage and Isometric for all three encounters. Both local review pages loaded all six comparison images.

The cast uses four party figures. Nine tavern, three arrival and four cargo roles still use their existing cards. No new figures were commissioned. The wrecked docks remain separate.

Stage tests and type checking, plan generation and comparison, sight checks, director checks, package checks and the Asset Library tests passed. Root TypeScript and the Vercel guard passed separately. The combined `pnpm typecheck` stopped on existing icon labels in `app/ui/showcase.tsx`.

The local review pages are in `~/Desktop/silver-serpent-tavern-dream/` and `~/Desktop/kordavos-docks-dream/`. Each folder contains `index.html`, the first and retained frames next to each target in `targets.jpg`, camera sheets, matching crops and measurements.
