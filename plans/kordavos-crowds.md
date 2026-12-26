# Kordavos crowds

Who fills each scene of Welcome to Kordavos, what is still missing, and which thread has it. Started 2026-12-25. Finished 2026-12-26: every person, fault and scene below is done.

- Take a job by putting your thread's name and the date in its row before you start. Leave a job someone else has.
- When a figure is finished, set its row to `Built`. It is `Done` once it is committed, in a list under `asset-library/crowds/` and seen in its scene.
- Named cast is tracked in [Welcome to Kordavos in 3D](welcome-to-kordavos-3d.md). This page is for people without a name.
- How an extra is made: [extras](../asset-library/pipeline/extras/README.md). Which crowd each place draws on: [crowds.ts](../asset-library/crowds.ts).

## People to make

| Who | For | Status | Thread |
| --- | --- | --- | --- |
| Watch guards: `watch-recruit`, `watch-mailed`, `watch-redbeard` | The Gates, Vengeance of the Blackthorn | Done 2026-12-25. In the town crowd | City Watch crowd figures |
| Children: `carter-boy`, `goose-girl`, `shepherd-boy` | Every town crowd | Done 2026-12-25. In the town and river crowds | Kordavos children figures |
| Four masked guests | Inside the Ball, A Distraction: 10 guests on the cast share 4 bodies | Done 2026-12-25. `guest-sun`, `guest-swan`, `guest-oak` and `guest-wolf` are in both crowds and take four repeats on the cast. `bidder-silver` and `bidder-young-noble` take the other two | Kordavos crowds and scene figures, 2026-12-25 |
| Old men, old women | Town and river crowds: `reader-scholar` and `festival-grandmother` are the only two | Done 2026-12-25. `old-fisherman`, `old-joiner`, `old-widow` and `old-weaver` are in both crowds | Kordavos crowds and scene figures, 2026-12-25 |
| Masked bidders | The three auction scenes: townsfolk in aprons stood in the gallery | Done 2026-12-25. Twelve masked figures we had fill the gallery, in dyed clothes. Nobody new was painted | Kordavos crowds and scene figures, 2026-12-25 |

The candidates are in `~/Desktop/d20-asset-library/kordavos-crowd-candidates`.

## Faults to fix

From a look at twelve busy scenes on 2026-12-25. Before and after pictures are in `~/Desktop/d20-asset-library/kordavos-crowd-before-after`, but not for the first four faults, which have only the after. John chose on 2026-12-26 to leave those out.

| Fault | Where | Status | Thread |
| --- | --- | --- | --- |
| Far people are pegs | The Gates, through the open doors | Fixed 2026-12-25. Pegs are left only in views from high above, such as the ramparts | Kordavos crowd scene review |
| An awning cuts through heads | Lower Districts | Fixed 2026-12-25. Everyone who walks a path goes round what stands on it | Kordavos crowd scene review |
| Shadows sit away from the feet | The Gates, Harvest Festival | Fixed 2026-12-25 | Kordavos crowd scene review |
| Nobody on the quay | The Eastern Quay | Fixed 2026-12-25. The boy with the hot rolls is any river child, with no basket yet | Kordavos crowd scene review |
| Dye stops short of collars and hems | Everywhere | Fixed 2026-12-25. Each figure has its own hem and collar in `asset-library/crowds/dyes.json` | Kordavos crowds and scene figures, 2026-12-25 |
| People change between flat and 3D in view | Festival, Gates most | Fixed 2026-12-25. One dissolves into the other in 0.4 seconds. With the camera moving, nobody jumped | Kordavos crowds and scene figures, 2026-12-25 |
| Flat people paler than the 3D ones | Harvest Festival | Fixed 2026-12-25 | Kordavos crowds and scene figures, 2026-12-25 |
| A face nearly black, dark guards, a glowing helmet | The ball, the Gates, the inn | Fixed 2026-12-25. The black face was a mask under a hood, `bidder-hooded`, who no longer comes to the ball | Kordavos crowds and scene figures, 2026-12-25 |
| Few extras fit in 3D | Auction, tavern, busy rooms | Fixed 2026-12-25. In the widest view, 24 of 25 stand in 3D at the auction and all 13 in the tavern | Kordavos crowds and scene figures, 2026-12-25 |

## Scenes

Extras counted in the look that plays, 2026-12-25. The cast is not counted. Seen means looked at off-screen that day.

| Scenes | Set | Extras | Crowd | Seen |
| --- | --- | ---: | --- | --- |
| The Eastern Quay | `kordavos-riverfront` | 19 | river | Yes |
| The Fugitives | `kordavos-riverfront` | 0 | river | Empty by design, before dawn |
| The Gates of Kordavos, The Front of the Line | `kordavos-south-gate` | 1,586 | town | Yes |
| The Harvest Festival | `kordavos-harvest-square` | 739 | town | Yes, and in the app |
| Clan Conflict | `kordavos-harvest-square-conflict` | 707 | town | Yes |
| The Dragonbone Inn, An Unsolicited Opportunity | `dragonbone-inn` | 9 | town | Yes |
| Morning at the Dragonbone | `dragonbone-inn-morning` | 1 | town | Yes |
| The Old Grand Library, The Dust Settles | `old-grand-library` | 4 | town | Yes |
| The Silver Serpent Tavern | `silver-serpent-tavern` | 15 | river | Yes |
| Arrival at the Docks, Mystery Cargo | `kordavos-docks` | 53 | river | Yes |
| The Beast Escapes, The Aftermath, An Invitation | `kordavos-docks-wrecked` | 7 | river | Yes |
| Welcome to the Lower Districts, Beset by Street Urchins, Finding the Black Market | `kordavos-lower-districts` | 101 | river | Yes |
| The Entrance to the Black Market, Labyrinthine Stalls | `kordavos-black-market` | 59 | river | Yes |
| The Auction Begins, A Relic of Old Valkara, The Winning Bid | `black-market-auction` and its two copies | 38 | masked | Yes |
| Shadowing Silverhand | `kordavos-night-lanes` | 3 | river | Yes |
| The Ambush | `kordavos-ambush-lanes` | 0 | river | Yes, empty by design |
| Entry to the Ball, The Chase, The Hunt for the Assassin | `blackthorn-grounds` | 16 | ball | Yes |
| Inside the Ball, The Blackthorns, The Lady and The Bishop, A Distraction | `blackthorn-ballroom` | 26 | ball | Yes |
| The Speech, Death to the Murderer! | `blackthorn-ballroom-drake` | 26 | ball | Yes |
| Into the Catacombs | `catacombs-powder` | 3 | town | Yes |
| Through the Labyrinth | `catacombs-labyrinth` | 2 | town | Yes |
| The New Dawn | `kordavos-square-dawn` | 220 | town | Yes |
| Vengeance of the Blackthorn | `kordavos-square-funeral` | 232 | town | Yes |

No extras: The Hideout, Face-to-Face with Silverhand, Through the Halls, The Ranger's Quarters, The Lavish Corridor, Thaddeus Blackthorn's Private Chambers, The Wine Cellar, The Sealed Door, Big Empty, Forgotten Temple, Final Confrontation, Kordavos Watchhouse Cell.
