---
moduleOrder: 25
sceneTitle: "Silverhand"
sectionTitle: "The Black Market"
objective: "Answer Silverhand, and learn what he knows of the stolen shipment."
id: "face-to-face-with-silverhand"
type: "encounter"
title: "Face-to-Face with Silverhand"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "silverhand-hideout"
landmark: "kordavos/silverhand-hideout"
mode: "exploration"
lighting: "dim"
settableFlags: ["silverhand.deal"]
factionEffects: ["house-raskov"]
hotspots:
  - id: "table"
    kind: "prop"
    label: "Map Case & Whiskey"
    prompt: "Eye the shut map case and bottle of Hammerdeep whiskey on Silverhand's table"
    note: "The map shows an old Valkarr Forest cache — unrelated to the Key of Ilmarin; grabbing it brings Varchk and armed guards stepping forward."
    at: [0.0, -3.2]
    radius: 1.6
    height: 1.4
  - id: "chairs"
    kind: "place"
    label: "Empty Chairs"
    prompt: "Take a seat across from Silverhand and hear him out"
    note: "Silverhand trades what he knows of 'Lev' and the Cowl if the party meets him squarely."
    at: [-0.6, -6.0]
    radius: 1.6
    height: 1.5
  - id: "crates"
    kind: "prop"
    label: "Smuggled Crates"
    prompt: "Scan the stacked contraband crates lining the hideout walls"
    note: "Illicit cargo under Raskov marks; two of Silverhand's men lurk ready behind them."
    at: [2.2, -3.0]
    radius: 1.8
    height: 1.8
  - id: "door"
    kind: "exit"
    label: "Hideout Door"
    prompt: "Wrap up the meeting and step out through the hideout door into the night"
    note: "Varchk sees the party out toward the Dragonbone Inn. Silverhand warns trusted allies about the roofs."
    to: "the-ambush"
    at: [-1.4, -0.8]
    radius: 1.6
    height: 2.3
variants:
  - when:
      flag: { id: "auction.relicOutcome", equals: "disrupted" }
    gmNotes: "**Auction Disruption (active world state):** Silverhand remembers the commotion the party caused at the auction hall and opens noticeably colder, warning them they already owe him one."
  - when:
      flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "**Crate Lost Upriver (active world state):** Silverhand mentions wryly that the Blackthorns' big river crate never even reached Kordavos — which only made stealing the Key off the other shipment easier."
npcs:
  - id: "silverhand"
    side: "none"
    behavior: "Cold and in control. Demands to know why the party followed him, trades what he knows of the Covenant only for something useful, and prefers not to fight personally. If attacked or robbed, fights defensively (Disengage, Dodge, crate cover) and tries to slip out the rear harbor door — but has no plot armor and can be captured or killed if pinned or brought to 0 HP."
    limits:
      - "Never ends the meeting on the first round unless a hero grabs the map case or draws steel; always gives the party at least one round to follow up after naming Lev, the key, or the Cowl."
      - "Never forces a hero to put down a stolen item or ends a fight by fiat without 5e turns."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726464286132"
---

## Intro

The hideout is dim and low, its walls lined with crates of illicit goods.

{actor: Silverhand} Silverhand sits at the end of a long table, his silver gauntlet on the tabletop, his eyes cold. Before him stands an uncorked bottle of Hammerdeep whiskey. At his elbow lies the map case from the auction, shut.

{actor: Silverhand} Without standing, he locks eyes with the adventurers.

{speaker: Silverhand, delivery: cold and accusing} You’re late.

{actor: Silverhand} His silver fingers tap the table.

{speaker: Silverhand} I don’t like being followed. I like being interrupted even less.

{actor: Silverhand, gesture: point} He gestures at the empty chairs. It is a command.

{speaker: Silverhand} Sit. You’ve gone through a lot of trouble to find me, but let’s be clear.

{actor: Silverhand} His gauntlet flexes.

{speaker: Silverhand, delivery: dropping to a growl} This is my domain. You are here because I have allowed it, and you leave when I decide.

{speaker: Silverhand} Now, tell me why I shouldn’t have you thrown into the harbor, or worse.

## GM Notes

This encounter could play itself out in a variety of ways.

If the party was dragged in as captives, they come to in chairs at the table with Varchk behind them, unbound, and Silverhand talks to them all the same.

Silverhand is an alias used by Kazimir Raskov, the head of the Raskov Clan’s smuggling operations. His clan head, Lady Yvanna Raskov, learned of two cargoes through her clerks. She wanted the Key to get past the governor’s treasury wards. She sent Silverhand after the elven shipment. Her clerk failed to buy entry to Warehouse 14. The river crate was never diverted. However, he was double crossed by one of his men who was secretly a member of an organization known as the Covenant of the Cowl.

**Secret: the man who crossed him was Joran Antonov.** Some weeks ago Joran joined Silverhand's crew under a false name, Lev, to get at the shipment and the Key of Ilmarin in it. Silverhand never learned who he really was. Nothing in this scene tells the party, and no one here hints at it. The truth comes out only at the final confrontation.

**What Silverhand tells, if asked:**
- The man called himself Lev, a quiet young Valkaran he took on a few weeks ago. Good with locks and letters, and kept to himself. No one vouched for him. He walked in asking for work, kept his hood up, and Silverhand describes him no closer than that.
- Lady Yvanna sent him to take an old Valkaran key off the elven shipment. His crew cut the seals on the quay, helped themselves to silk and goblets and passed them to Vesk. Asked about the Lady, he names her and says she could empty the treasury with that key. Lev had it in his hands, and then he and the key were gone. The alarm went up, and the Blackthorns took back the rest of the cargo. He gives no warehouse or place for it. The key was old dark iron with worn runes he could not read.
- He does not know where Lev went. His people have searched since and found nothing, and he believes the Cowl hides its own. He names no street, house, grate or tunnel, and nothing here leads anywhere but on to The Ambush.
- Only word of Lev or the Cowl interests him. Maps, tunnels, cellars and services do not, and he says so. He gives each fact here once when asked and knows nothing past them. If asked how to bring word back to him once they find Lev, he says once: "Leave word with Varchk at this door, or don't trouble yourself — my people will find you."
- Shown the Warehouse 14 manifest, he gives it one look and pushes it back. The river crate was never his to take, and a list of it tells him nothing he wants.
- He has never heard the name Joran Antonov. Told that Joran was seen meeting him, he shrugs: he meets many men, none by that name. He does not connect Joran with Lev.

**The map case.** The case on the table holds the map his man won at the auction, a relic of Old Valkara. It shows a route into the Valkarr Forest to a lost cache marked deep in the wood. It did not come off the Blackthorn shipment, and it has nothing to do with the Key of Ilmarin or the Cowl. Asked about it, he says once: "A way out of this city, and none of your business." He does not open it or let anyone read it. A hero who glimpses it sees old forest trails and one mark, nothing more. Neither map nor case carries magic. The uncorked Hammerdeep whiskey on the table is ordinary good liquor (non-magical, worth a few silver); if a hero sneaks the bottle off the table (Sleight of Hand DC 13), Silverhand ignores the petty pilfering rather than breaking business over a drink.

**A grab or a fight (real 5e turns, killable Silverhand).** Silverhand prefers business over blood, so if a hero grabs the map case or draws steel he first warns them coldly ("Put it down and walk out, or swim") while his hideout men step from behind the crates. **Never force a hero to put the case back by narration or end combat by fiat.** If the party fights anyway, resolve it on real 5e turns:
- Silverhand fights defensively (using cover, Disengage, or Dodge) and tries to break for the rear harbor door to escape alive, leaving the party hostile to House Raskov (`silverhand.deal: "hostile"`).
- **Silverhand has no plot armor:** if the party holds, grapples, charms, or cuts him down to 0 HP before he escapes, he genuinely falls or is captured!
- **Loot & Covenant notes if Silverhand is defeated or flees:** Searching Silverhand's desk or coat recovers his **Covenant tally notes** (confirming Lady Yvanna sent him for the dark-iron key off the *Star of Faelendar*, that a quiet recruit named "Lev" stole it and vanished, and that hooded Cowl spies have been watching the lanes) plus the non-magical Valkarr Forest map case if still on the table.

Kazimir wishes to avoid any direct confrontation with the Covenant. His instincts tell him that it is too dangerous. They seem to know everything, with spies operating everywhere. In fact, he is considering leaving the city to expand their operations elsewhere.

**A hero he owes.** If a hero came to Kordavos to collect coin Silverhand owes them, he remembers it as an old job and does not deny the debt. He pays nothing tonight. He offers to clear it in full for word of Lev, and says so once.

**A hero who watched the pier.** A hero who played Covert Cargo was at the Mordava pier. If one is here, Silverhand wants to hear how the Blackthorns brought their crate in, and asks once. A hero who tells it well, Poppen above all, gets an offer of work with his crew after the Festival. He says so once and asks no answer tonight.

**Deal.** For useful news of the Cowl or a credible agreement to bring word of Lev, set `silverhand.deal` to `allied`. He lowers his voice before they go. "You've been followed since the auction. Look up when you leave. Those aren't my people." A threat, grab, or fight leaves him `hostile`. Otherwise set `neutral`. He neither arranged the ambush nor can he call it off. No escort beyond the door.

**Ending the meeting.** Give the party space to finish asking their questions or strike a deal without an arbitrary round clock. Once business is settled (or combat ends with Silverhand escaped, captured, or dead), the party steps back out into the night streets toward the Dragonbone Inn (`the-ambush`).

**Speak with Animals.** If a hero casts *Speak with Animals* and listens to the wharf rats hiding beneath the contraband crates, they squeak that *"two armed blades crouch behind the stacks waiting for a nod"*, and that *"the quiet lockpick named Lev smelled of old parchment and tallow before he ran off with the dark iron key."*

**Speak with Dead.** If Silverhand or any of his thugs fell and a hero casts *Speak with Dead* on the corpse, it gives up to five hollow answers from what it knew in life: *"Kazimir Raskov wears the silver hand"*, *"the new hand called Lev vanished with the iron key off the quay"*, *"the Cowl has eyes in every lane"*, and *"the boss is packing to leave Kordavos."* None of them ever knew Lev's true name.

**Marks.** The shut map case and the crates along the walls carry no mark, seal or lettering.

## Transitions

- To [[encounter:the-ambush]] when the meeting concludes and the party leaves the hideout, or after a clash inside ends with Silverhand escaped, subdued, or dead and the party heads back toward the inn.
