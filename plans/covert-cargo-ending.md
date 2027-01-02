# Covert Cargo's Ending, and Starting Kordavos Under Arrest

2027-01-01. Built: the sealed crate (`f46e62cb6`) and step 1. Until step 2, Kordavos opens as before even after an arrest.

## The Idea

The heroes win a crate they cannot open and can barely move. Whatever they do with it, House Blackthorn gets it back. They leave with a question: what is in it, and why does the house want it so badly? Warehouse 14 in Kordavos answers it.

The ending sets up the next adventure and never gives the crate's contents away.

## At the Pier: What Each Action Does

| The heroes | What happens |
| --- | --- |
| Try to open the crate | The Arcane Lock holds. Nobody here knows the password. |
| Search the crate | They find the tally for Warehouse 14, as now. |
| Drag it ashore | It works over the gangway, or with the block and tackle. With neither, it falls in beside the pier. Blackthorn men follow the drag marks. |
| Sink the crate | No water here is deep enough to hide it. It is found and hauled up. |
| Scuttle the tug | Its mast and cabin show above the water. It is found. |
| Hide the tug upriver | It is found. Going upriver no longer means giving up on Kordavos. |
| Leave it and go | The thugs fetch it at nightfall. |
| Wait | The new scene, Nightfall at the Pier. |
| Sail for the city | The water gate, below. |

- The elves do not come back.
- No barge passes the pier. The one that drifts by after four rounds is cut.
- On the main river nobody helps. Folk keep out of Blackthorn business.
- The dock pass found on Silas and Reinhard is cut.
- Silas or Reinhard, if he got away, is back guarding Warehouse 14.

## Nightfall at the Pier (New Scene)

Eight Blackthorn thugs come down the trail on foot with lanterns. The heroes hear them first.

- **The boat is there:** the thugs load what is theirs and sail it home.
- **The crate or boat is sunk:** some stand guard while others fetch gear to raise it.
- **The crate is gone:** they search the woods along the drag marks.
- **Hide and watch:** one of them names Warehouse 14.
- **Follow:** the heroes trail the boat along the bank, and see the water gate open to its flag. They must find their own way into the city.
- **Attack:** a real fight at long odds, with a fair chance to run. Whoever is beaten is handed to the Watch, and starts Kordavos in the cell.
- **The heroes win:** more men come once they have gone.

## The Water Gate (Cut Scene)

The game's one warning before they cast off changes: the river watch checks every boat there, and is in Blackthorn pay.

- The Blackthorn flag gets the tug waved through. The dock guards see that strangers are aboard, and arrest them.
- With no flag, the river watch arrests them and seizes the boat.
- A hero who swims for it is arrested for entering the city unlawfully.
- A hero hidden aboard while Silas sails home slips off at the quay. One who is found is arrested.

## How Kordavos Opens

The whole table shares one opening scene.

| Who is in the party | Opening |
| --- | --- |
| At least one hero who was arrested | The Watchhouse |
| Nobody arrested, came by road | The Gates of Kordavos, as now |
| Nobody arrested, came by barge | The Eastern Quay, as now |
| All of them stowed away | Blackthorn's Quay at Night, new |
| Only some stowed away | A short cut scene of their escape, then the others' opening |
| An entirely new party | The Gates of Kordavos |

**Arrests are recorded for each hero, not for the world.** An arrested hero left out of the next party does not send strangers to the cell. New heroes may join any of these openings.

## The Watchhouse (Rebuilt)

Arrested heroes are in the cell. Everyone else is at Captain Toma Kral's desk. By Festival law, nobody goes about the city alone, and a company answers for its own.

- **Friends at the gate** hear that the others were taken off a boat.
- **Lone newcomers** need a company, so the sergeant sends them here to find one.

**Gear.** On arrest the Watch takes everything: weapons, armor, tools, packs, spellbook and coin. It lies in a locked chest in sight of the cell. A spell that needs no materials can still be cast. This goes for every arrest in Kordavos.

**Ways out.** Every one of them passes the chest, so nobody loses their gear.

- **Talk:** win Toma over, or pay the fine from the coin he holds. A hero at the desk can vouch for the prisoners.
- **Sneak:** lift the keys through the bars, or find the loose drain. It comes up in the storeroom, beside the chest. A hero at the desk can distract Toma or pass tools in.
- **Force:** get Toma to the bars and overpower him, unarmed. The Watch hunts them afterward.

**What troubles Toma.** He is told to hold them for stealing a boat. Nobody wrote down a boat or a crate, and the river watch says to leave it so. He is honest, and it bothers him.

**The clerk.** After the heroes have had a fair try, a plain young man with ink on his cuffs comes to the bars. He will pay the fine if they tell him what is in the crate. They can tell him it is sealed by magic, lie, or refuse. He names only “the Lady”, and never himself. He is Lady Yvanna Raskov's clerk, the same one Alaric turned away from Warehouse 14. He comes for this arrest only.

- Accepting leaves a debt. Silverhand, who is secretly a Raskov, calls it in.

**After.** The company goes to the Harvest Festival, as it does from the gate. Toma writes their names in his book, which replaces the gate table. Arrests later in the adventure lead where they do now.

## Blackthorn's Quay at Night (New Scene)

- The stowaways start hidden among stacked cargo, with guards about.
- They see the crate go onto a cart, and which way it rolls.
- If they slip away, they reach the Harvest Festival in the morning.
- If they are caught, they go to the watchhouse.

## Warehouse 14

- The crate is always there. The “lost upriver” versions are kept only for old saves.
- A hidden or sunk crate arrives late and muddy.
- The guards are Alaric, with Silas or Reinhard if they live, or hired thugs if neither does.
- Loric, Beric and Thaddeus's private book need lines for a late crate.

## Build Order

1. **Built.** Covert Cargo's pier scene, warning, endings and journal lines. Needed no new set.
2. Each hero's arrest carried into Kordavos, and the choice of opening.
3. Gear taken and given back. Needs saved state, so check both hosts and `convex/schema.ts`.
4. The Watchhouse, the clerk, and Silverhand's debt.
5. Warehouse 14 and the lines that speak of the crate.
6. Nightfall at the Pier.
7. Blackthorn's Quay at Night.

Steps 1 to 5 make a whole story. Until 6 and 7 are built, waiting and stowing away are told as cut scenes.

Each step gets its own tests, and probes or a playtest with John's agreement on usage.

## To Check While Building

- Whether the watchhouse set has room for heroes at the desk, and a chest and storeroom.
- Whether eight thugs on screen run smoothly.
- How a fight the heroes lose ends in arrest and not death.
