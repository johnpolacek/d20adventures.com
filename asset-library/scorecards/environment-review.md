# Environment review

Aim for **8/10 in every judged view** and a pass on each critical visual feature. The strongest playable build goes into the game. Record the [comparison and verification](../../.agents/skills/stage-dream-loop/SKILL.md#verify-the-build) separately from the visual target. Keep the last measured scores attached to the version that earned them.

## Next art passes

The square’s new paving passed in both scenes. Start the next pass at the gate and the houses behind the clans. Recheck the same views after a change. Keep a row open until all its views and critical features meet the target.

| Place and reviewed version | Last scores out of 10 | Next work |
| --- | --- | --- |
| [Clan Conflict](harvest-square-pass.md), Codex 6 | Sides 4.9, standoff 4.9, heroes 5.8 | Recess the windows, vary the plaster and roof tiles, and expose timber joints. |
| [Harvest Festival](harvest-square-pass.md), Codex 6 | Jewels 5.3, party 5.0, square 6.1 | Restore the stone arch around the gate. Fold and tie the awnings. Fit the counter boards and raise the jewellery. |
| [Gates of Kordavos](gates-look.md), round 5 | Wide 5, close 6 | Check the tower crop, repeated crowd figures and foot shadows. The later paving change is unscored. |
| [Morning at the Dragonbone](dragonbone-morning-look.md), round 2c | Hearth 5.0, room 5.5, table 6.0 | Give the embers the color and texture of banked coals. Check the firebox in daylight. |
| [Kordavos Docks](kordavos-waterfront.md), Codex 6 | Quay 6.0, Warehouse 14 6.4 | Model overlapping sail folds. Break up water reflections and improve contact shadows and warehouse wood. |
| [Silver Serpent Tavern](kordavos-waterfront.md), Codex 6 | Bar 6.2, hall 6.3 | Vary floor wear. Improve the brass, candle pools, serpent relief and shadows under boots and posts. |

The Gates used an isometric rubric. The two square scenes now use the same rubric, each with its own cast and painted viewpoints. These scores guide the next review of each place. They measure different things across places.

## Old Standing Stones riverbank, 15 December 2026

Astra 6.3 keeps the new bank in play. The [ranger view](http://localhost:3000/settings/realm-of-myr/assets?env=old-standing-stones&view=stage&scene=the-midnight-summons/meeting-at-the-stones&shot=ranger&look=current) and [previous bank](http://localhost:3000/settings/realm-of-myr/assets?env=old-standing-stones&view=stage&scene=the-midnight-summons/meeting-at-the-stones&shot=ranger&look=2026-12-15) use the same lens, cast and marks.

The blind review preferred round 5 over the previous bank in stones, river and ranger. Round 1 grounded the trees but left a stepped edge. Round 2 carried the woods around the bend. Round 3 closed the moonlit gap with tall brush, so round 4 replaced it with low reeds, rock shelves and drifting mist. Round 5 added distant saplings. They improved stones and river and tied round 4 on ranger. Preservation passed.

Only the opening has a matched [painting](../../public/stage-lab/old-standing-stones-astra-6.3-target-stones.png). Rounds 2, 3 and 4 scored 6/10. Round 5 scored 6.2/10. The layered forest and moonlit opening passed. The distant shoreline still missed the target. Break up the bands of reflected light and thin the mist where it hides the waterline. The carvings also need finer stone grain. Other views remain unscored.

The final motion check passed all 12 views on Balanced and High. The slowest was High ranger at 31.5 FPS. Peak cost was 129 calls and 2.42 million triangles on High path. Lowest cast light was 63.

## Default decisions, 15 December 2026

Matched views included the cast. A separate reviewer checked preservation. In the Asset Library press B to compare the previous version. A blind preference alone gives no numeric score.

| Set | Played build | Comparison and remaining review |
| --- | --- | --- |
| Silver Serpent Tavern | Codex 6 | Won hall and bar against Original. See scores above. |
| Kordavos Docks | Codex 6 | Won quay and Warehouse 14 against Original. Both Arrival and Mystery Cargo use it. The wrecked docks are a separate set. |
| Old Standing Stones | Astra 6.3 | Won stones, path and river against Fable 5.2. Carvings, moonlight and river haze read more clearly. See the subsequent [riverbank review](#old-standing-stones-riverbank-15-december-2026). |
| Thalbern’s Forest Home | Astra 6.3 | Won home, porch and woods against Fable 5.2. Timber, fittings and morning light improved. All three are unscored. Check the foreground trunk and ferns near Thalbern. |
| Dragonbone Inn at dusk | Astra 6.3 with Firelight | Astra won the room, hearth, bar and table views both in the initial comparison and after integration. The playable version keeps the previous lighting rig, streets, collision, fire hazard and cameras. All four views need scores. [Firelight’s scores](dragonbone-inn-look.md#what-the-judges-saw) of 5.8 for the room, 5.4 for the hearth and 6.4 for the table belong to the earlier build. |

The first preservation review after integrating Dragonbone used different aspect ratios and cropped the edge patrons. Fresh captures at 1250 × 652 with the same camera and fixed resolution passed preservation in all four views. B twice kept the moved camera, lens and cast in Stage and Isometric for all five sets.

Valkarr Forest Trail and Old Grand Library already used their selected builds, Astra 6.3 and Codex 6.1 respectively.

## Game verification

The normal play route used the builds above without a comparison override. Each result combines both Balanced and High with the cast. The floor plans stayed identical, including the fire hazard at the inn. The desktop package loader found every Balanced figure and the required maps for all eight encounters. Shared textures ship with the app.

| Set | Mode | Views | Slowest camera | FPS | Peak calls | Peak triangles | Lowest cast light |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Silver Serpent Tavern | Still | 18 | High, hall | 43.6 | 85 | 0.29M | 46 |
| Kordavos Docks | Still | 52 | Arrival, High, hatch | 47.0 | 193 | 0.55M | 97 |
| Old Standing Stones | Still | 12 | High, stones | 30.8 | 116 | 1.97M | 63 |
| Thalbern’s Forest Home | Still | 16 | Back Home, Balanced, home | 24.4 | 129 | 1.32M | 102 |
| Dragonbone Inn at dusk | Motion | 50 | An Unsolicited Opportunity, High, hearth | 28.0 | 143 | 0.47M | 51 |

All 148 views passed the minimums of 12 FPS and 45 cast light and the limits of 300 calls and 2.5 million triangles. The lowest light and peak costs can occur in different views. The [waterfront scorecard](kordavos-waterfront.md#renderer-checks) also records the motion checks before promotion.
