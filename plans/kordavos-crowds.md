# Kordavos crowds

Who fills each scene of Welcome to Kordavos, what is still missing, and which thread has it. Started 2026-12-25.

- Take a job by putting your thread's name and the date in its row before you start. Leave a job someone else has.
- When a figure is finished, set its row to `Built`. It is `Done` once it is committed, in a list under `asset-library/crowds/` and seen in its scene.
- Named cast is tracked in [Welcome to Kordavos in 3D](welcome-to-kordavos-3d.md). This page is for people without a name.
- How an extra is made: [extras](../asset-library/pipeline/extras/README.md). Which crowd each place draws on: [crowds.ts](../asset-library/crowds.ts).

## People to make

| Who | For | Status | Thread |
| --- | --- | --- | --- |
| Watch guards: `watch-recruit`, `watch-mailed`, `watch-redbeard` | The Gates, Vengeance of the Blackthorn | Built, waiting for John's look | City Watch crowd figures |
| Children: `carter-boy`, `goose-girl`, `shepherd-boy` | Every town crowd | Built, waiting for John's look | Kordavos children figures |
| Four masked guests | Inside the Ball, A Distraction: 10 guests on the cast share 4 bodies | Open. Paint eight, John picks four | |
| Old men, old women | Town and river crowds: `reader-scholar` and `festival-grandmother` are the only two | Open | |
| Masked bidders | The three auction scenes: townsfolk in aprons stand in the gallery | Open. Try the nine `bidder-*` figures first | |

## Faults to fix

From a look at twelve busy scenes on 2026-12-25.

| Fault | Where | Status | Thread |
| --- | --- | --- | --- |
| Far people are pegs | The Gates, through the open doors | Fixed 2026-12-25. Pegs are left only in views from high above, such as the ramparts | Kordavos crowd scene review |
| An awning cuts through heads | Lower Districts | Fixed 2026-12-25. Everyone who walks a path goes round what stands on it | Kordavos crowd scene review |
| Shadows sit away from the feet | The Gates, Harvest Festival | Fixed 2026-12-25 | Kordavos crowd scene review |
| Nobody on the quay | The Eastern Quay | Fixed 2026-12-25. The boy with the hot rolls is any river child, with no basket yet | Kordavos crowd scene review |
| Dye stops short of collars and hems | Everywhere | Open | |
| People change between flat and 3D in view | Festival, Gates most | Open | |
| Flat people paler than the 3D ones | Harvest Festival | Open | |
| A face nearly black, dark guards, a glowing helmet | The ball, the Gates, the inn | Open | |
| Few extras fit in 3D | Auction, tavern, busy rooms | Each figure takes one draw since 2129fcf5b. Auction and tavern to be looked at again | Crowd figure draw calls |

## Scenes

Extras counted in the look that plays, 2026-12-25. The cast is not counted. Seen means looked at off-screen that day.

| Scenes | Set | Extras | Crowd | Seen |
| --- | --- | ---: | --- | --- |
| The Eastern Quay | `kordavos-riverfront` | 19 | river | Yes |
| The Fugitives | `kordavos-riverfront` | 0 | river | Empty by design, before dawn |
| The Gates of Kordavos, The Front of the Line | `kordavos-south-gate` | 1,586 | town | Yes |
| The Harvest Festival | `kordavos-harvest-square` | 739 | town | Yes, and in the app |
| Clan Conflict | `kordavos-harvest-square-conflict` | 707 | town | No |
| The Dragonbone Inn, An Unsolicited Opportunity | `dragonbone-inn` | 9 | town | Yes |
| Morning at the Dragonbone | `dragonbone-inn-morning` | 1 | town | No |
| The Old Grand Library, The Dust Settles | `old-grand-library` | 4 | town | No |
| The Silver Serpent Tavern | `silver-serpent-tavern` | 15 | river | Yes |
| Arrival at the Docks, Mystery Cargo | `kordavos-docks` | 53 | river | Yes |
| The Beast Escapes, The Aftermath, An Invitation | `kordavos-docks-wrecked` | 7 | river | No |
| Welcome to the Lower Districts, Beset by Street Urchins, Finding the Black Market | `kordavos-lower-districts` | 101 | river | Yes |
| The Entrance to the Black Market, Labyrinthine Stalls | `kordavos-black-market` | 59 | river | Yes |
| The Auction Begins, A Relic of Old Valkara, The Winning Bid | `black-market-auction` and its two copies | 38 | river | Yes |
| Shadowing Silverhand | `kordavos-night-lanes` | 3 | river | No |
| The Ambush | `kordavos-ambush-lanes` | 0 | river | No |
| Entry to the Ball, The Chase, The Hunt for the Assassin | `blackthorn-grounds` | 16 | ball | Yes |
| Inside the Ball, The Blackthorns, The Lady and The Bishop, A Distraction | `blackthorn-ballroom` | 26 | ball | Yes |
| The Speech, Death to the Murderer! | `blackthorn-ballroom-drake` | 26 | ball | Yes |
| Into the Catacombs | `catacombs-powder` | 3 | town | No |
| Through the Labyrinth | `catacombs-labyrinth` | 2 | town | No |
| The New Dawn | `kordavos-square-dawn` | 220 | town | No |
| Vengeance of the Blackthorn | `kordavos-square-funeral` | 232 | town | No |

No extras: The Hideout, Face-to-Face with Silverhand, Through the Halls, The Ranger's Quarters, The Lavish Corridor, Thaddeus Blackthorn's Private Chambers, The Wine Cellar, The Sealed Door, Big Empty, Forgotten Temple, Final Confrontation, Kordavos Watchhouse Cell.
