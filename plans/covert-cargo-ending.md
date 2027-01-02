# Covert Cargo's Ending, and Opening Kordavos

2027-01-01. Built: the sealed crate (`f46e62cb6`), what each action at the pier does (`74d88da41`), and steps 1, 2 and 4 below. An AI has played the grounding in step 1. None has played steps 2 and 4.

## The Idea

The heroes win a crate they cannot open and can barely move. Whatever they do with it, House Blackthorn gets it back. They leave with a question: what is in it, and why does the house want it so badly? Warehouse 14 in Kordavos answers it.

The ending sets up the next adventure and never gives the crate's contents away.

## At the Pier: What Each Action Does

| The heroes | What happens |
| --- | --- |
| Try to open the crate | The Arcane Lock holds. Nobody here knows the password. |
| Drag it ashore | It works. Blackthorn men follow the drag marks. |
| Sink the crate, or scuttle the tug | No water here is deep enough to hide it. |
| Cast off, upriver or down | The tug runs aground beside the pier, crate aboard. The scene goes on. |
| Let the tug drift with both men gone | Two warnings, a round apart. Then it runs aground beside the pier (`cargo.aground`). |
| Leave it and go | Blackthorn's men fetch it at nightfall. |
| Wait | A daylight round of their own, to rest or get ready. Then Nightfall at the Pier, below. |
| Stay hidden aboard with Silas or Reinhard at the tiller | The ride to Warehouse 14, below. |

- **No hero can steer the tug.** The fork is a maze of shallows, and only Silas and Reinhard know the channel. A Sailor background is no help.
- The elves do not come back. No barge passes the pier. Nobody is arrested.

## The Stowaway's Landing (Cut Scene)

- The river watch sees the black-tree pennant and waves the tug through unsearched.
- It ties up at the quiet end of the quay. Its crew goes for help with the crate.
- The stowaways slip off and hide among the stacked cargo.
- They see the crate go into the shed marked 14, and a tall man with a jagged scar left to guard it.
- They walk away with the festival crowd. One who is seen gets away too.

## How Kordavos Opens

The whole table shares one opening scene, and everyone brought to Kordavos starts together.

| Who is in the party | Opening |
| --- | --- |
| Everyone came by the river, stowed away or by barge | The Eastern Quay |
| Anyone else, new heroes among them | The Gates of Kordavos |

- How each hero left is kept for that hero as `left.<hero id>`: `road`, `river`, `boat` or `woods`. It carries on by itself (`packages/gm-core/src/story/leaving.ts`).
- An ending names its way in `leaves`. An opening names the ways it takes in `opensFor`, and what each way leaves a hero remembering in `recalls`.
- Each hero reads their own memory alone, and may share it. So a stowaway knows of shed 14 and the others do not.
- A stowaway at the gate slipped back out to find a company, since Festival law lets nobody go about alone.
- A save from before this has no `left` flags, and opens by `road.approach` as it did.

## A Late Crate

- A crate left at the pier, sunk or hidden ashore is fetched overnight by eight men.
- It is in Warehouse 14 by the second morning. Entering `morning-at-the-dragonbone` sets `crate.reachedKordavos` and `crate.late`.
- The journal does not say so, and the heroes learn it from Loric or at the shed.
- Alaric guards it with whichever of Silas and Reinhard lives, or three hired thugs if neither does.
- A stowaway remembers the shed at the docks and Alaric at his door, the first time each scene opens (`recalls`).
- The Lost Upriver lines stay only for saves made when the tug could be sailed away.

## Nightfall at the Pier

Two scenes, `nightfall-at-the-pier` and `the-empty-pier`, on the pier's own two sets. Eight of House Blackthorn's people come down the trail on foot with lanterns: a sergeant, three thugs, three haulers and a pilot.

**The day before it.** Once most of them choose to wait, the game tells them that it is hours until dark (`cargo.waiting`), and the next round is theirs.

- A Long Rest is offered as a choice, with a place to click. The game never says they slept unless they said so.
- Sleeping in shifts costs nothing: whoever is on watch hears the eight first.
- With nobody on watch, a hero alone among them, they wake with the lanterns close (`cargo.unwatched`). Hiding in that first round has Disadvantage.
- Nobody rests once the lanterns show.

**The night.** The first round is the heroes' own. The game walks the eight to the pier as it ends (`moves` in the judge block).

- The heroes open the night where they chose to be by day (`heroesStay`).
- The game casts the tug off after two rounds at the pier, or three for a crate hidden ashore (`byGame`). A blow struck that round, or a way the heroes found to hold it, keeps it there.
- The eight look for nobody until something rouses them (`cargo.menRoused`): a hero seen or heard, a blow, or a trap laid by day (`cargo.trapLaid`).

| What happens | Where it goes |
| --- | --- |
| The tug leaves with the crate, a hero ashore | The Empty Pier. One hidden aboard rides along, as in Overboard. |
| The tug leaves with every hero hidden aboard | The ride to Warehouse 14, above |
| All the heroes are beaten down | The Empty Pier, alive, with all their gear |
| They slip away | The ending they chose, and the crate goes home |
| All eight are beaten or gone | The crate stays (`cargo.menBeaten`) and comes late to Kordavos |
| The crate is in the river | Four go for chains and a winch. Four stand guard. It comes late to Kordavos. |

- The sergeant says in earshot that the crate is for Warehouse 14 (`cargo.menOverheard`).
- Only the sergeant and the thugs take turns in a fight. The haulers and the pilot run once two thugs are down.
- The eight are figures the library already had, so the scene needed no new models. A cast member marked `lantern` in the staging carries a lit one.

## Build Order

1. **Built.** The grounded tug, the stowaway's landing, and the two openings.
2. **Built.** Warehouse 14 with a crate that came late, and for heroes who saw it arrive.
3. Gear taken on arrest in Kordavos's cell scene, and given back.
   - It lies in a locked chest, and every way out passes it. Needs saved state, so check both hosts and `convex/schema.ts`.
4. **Built.** Nightfall at the Pier, with the day before it and the empty pier after it.

Each step gets its own tests, and probes or a playtest with John's agreement on usage.

Dropped: sailing the tug in, hiding it upriver, arrest at the docks, opening in the watchhouse, the clerk's bail, and Blackthorn's Quay at Night.
