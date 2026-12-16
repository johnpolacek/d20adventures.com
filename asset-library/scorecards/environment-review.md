# Environment review

Aim for **8/10 in every judged view** and a pass on each critical visual feature. The strongest playable build goes into the game. Record the [comparison and verification](../../.agents/skills/stage-dream-loop/SKILL.md#verify-the-build) separately from the visual target. Keep the last measured scores attached to the version that earned them.

## Next art passes

Start with the square. Both scenes use the same paving and plaster, and they have the lowest recorded scores. Recheck the same views after a change. Keep a row open until all its views and critical features meet the target.

| Place and reviewed version | Last scores out of 10 | Next work |
| --- | --- | --- |
| [Clan Conflict](clan-conflict-look.md), round 1 | Sides 3.7, standoff 4.3, heroes 5.3 | Fix the scale and joints of the cobbles, then the plaster and shaded facades. |
| [Harvest Festival](harvest-square-look.md), round 3 | Jewels 4.0, party 4.7, square 5.0 | Check the shared street surfaces. Rebuild the canopy and jeweller's counter. |
| [Gates of Kordavos](gates-look.md), round 5 | Wide 5, close 6 | Check the tower crop, repeated crowd figures and foot shadows. The later paving change is unscored. |
| [Morning at the Dragonbone](dragonbone-morning-look.md), round 2c | Hearth 5.0, room 5.5, table 6.0 | Give the embers the color and texture of banked coals. Check the firebox in daylight. |
| [Kordavos Docks](kordavos-waterfront.md), Codex 6 | Quay 6.0, Warehouse 14 6.4 | Model overlapping sail folds. Break up water reflections and improve contact shadows and warehouse wood. |
| [Silver Serpent Tavern](kordavos-waterfront.md), Codex 6 | Bar 6.2, hall 6.3 | Vary floor wear. Improve the brass, candle pools, serpent relief and shadows under boots and posts. |

The Gates used an isometric rubric. The festival and conflict used different crowd and camera setups. These scores guide the next review of each place. They measure different things across places.

## Default decisions, 15 December 2026

Matched views included the cast. A separate reviewer checked preservation. In the Asset Library press B to compare the previous version. A blind preference alone gives no numeric score.

| Set | Played build | Comparison and remaining review |
| --- | --- | --- |
| Silver Serpent Tavern | Codex 6 | Won hall and bar against Original. See scores above. |
| Kordavos Docks | Codex 6 | Won quay and Warehouse 14 against Original. Both Arrival and Mystery Cargo use it. The wrecked docks are a separate set. |
| Old Standing Stones | Astra 6.3 | Won stones, path and river against Fable 5.2. Carvings, moonlight and river haze read more clearly. All three are unscored. Check the bright grass tips by the river. |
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
