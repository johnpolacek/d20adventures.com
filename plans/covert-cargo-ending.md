# Covert Cargo's Ending, and Opening Kordavos

2027-01-01. Built: the sealed crate (`f46e62cb6`), what each action at the pier does (`74d88da41`), and steps 1 and 2 below. An AI has played the grounding in step 1. None has played step 2.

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
| Wait | Told as a cut scene until Nightfall at the Pier is built. |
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

## Nightfall at the Pier (New Scene)

The pier at night, on the same set, with eight Blackthorn thugs who come down the trail on foot with lanterns. The heroes hear them first.

- **The crate is aboard:** they work the tug free with ropes and a pilot, and take it home.
- **The crate is sunk:** some stand guard while others fetch gear to raise it.
- **The crate is ashore:** they search along the drag marks.
- **Hide and watch:** one of them names Warehouse 14.
- **Attack:** a real fight at long odds, with a fair chance to run.
- **The heroes win:** more men come once they have gone.

## Build Order

1. **Built.** The grounded tug, the stowaway's landing, and the two openings.
2. **Built.** Warehouse 14 with a crate that came late, and for heroes who saw it arrive.
3. Gear taken on arrest in Kordavos's cell scene, and given back.
   - It lies in a locked chest, and every way out passes it. Needs saved state, so check both hosts and `convex/schema.ts`.
4. Nightfall at the Pier. Check that eight thugs on screen run smoothly.

Each step gets its own tests, and probes or a playtest with John's agreement on usage.

Dropped: sailing the tug in, hiding it upriver, arrest at the docks, opening in the watchhouse, the clerk's bail, and Blackthorn's Quay at Night.
