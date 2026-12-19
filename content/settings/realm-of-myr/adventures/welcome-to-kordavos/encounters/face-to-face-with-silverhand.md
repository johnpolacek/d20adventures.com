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
roundBudget: 4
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
    behavior: "Cold and in control. Demands to know why the party followed him, trades what he knows of the Covenant only for something useful, and avoids fighting himself. Keeps the map case shut and says only what the scene's notes give about it."
    limits:
      - "Never ends the meeting on the first round unless a hero grabs the map case or draws steel; always gives the party at least one round to follow up after naming Lev, the key, or the Cowl."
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
- He has never heard the name Joran Antonov. Told that Joran was seen meeting him, he shrugs: he meets many men, none by that name. He does not connect Joran with Lev.

**The map case.** The case on the table holds the map his man won at the auction, a relic of Old Valkara. It shows a route into the Valkarr Forest to a lost cache marked deep in the wood. It did not come off the Blackthorn shipment, and it has nothing to do with the Key of Ilmarin or the Cowl. Asked about it, he says once: "A way out of this city, and none of your business." He does not open it or let anyone read it. A hero who glimpses it sees old forest trails and one mark, nothing more. Neither map nor case carries magic.

**A grab or a threat.** Silverhand does not fight and does not let the party fight him here. A hero who seizes the case or draws steel finds Varchk at their shoulder and two of Silverhand's men stepping from behind the crates. Silverhand says once: "Put it down and walk out, or swim." The case goes back on the table, and the meeting is over that round.

Kazimir wishes to avoid any direct confrontation with the Covenant. His instincts tell him that it is too dangerous. They seem to know everything, with spies operating everywhere. In fact, he is considering leaving the city to expand their operations elsewhere.

**A hero he owes.** If a hero came to Kordavos to collect coin Silverhand owes them, he remembers it as an old job and does not deny the debt. He pays nothing tonight. He offers to clear it in full for word of Lev, and says so once.

**A hero who watched the pier.** If the story so far puts a hero at the Mordava pier, Silverhand wants to hear how the Blackthorns brought their crate in, and asks once. A hero who tells it well, Poppen above all, gets an offer of work with his crew after the Festival. He says so once and asks no answer tonight.

**Deal.** For useful news of the Cowl or a credible agreement to bring word of Lev, set `silverhand.deal` to `allied`. He lowers his voice before they go. "You've been followed since the auction. Look up when you leave. Those aren't my people." A threat or a grab leaves him `hostile`. Otherwise set `neutral`. He neither arranged the ambush nor can he call it off. No escort beyond the door.

**Ending the meeting.** Once the party has asked its questions, and by the end of the fourth round at the latest, Silverhand ends it once: "We're done. Varchk, see them out." Varchk walks them to the door, and the night air takes them back toward the inn.

**Speak with Animals.** If a hero casts *Speak with Animals* and listens to the wharf rats hiding beneath the contraband crates, they squeak that *"two armed blades crouch behind the stacks waiting for a nod"*, and that *"the quiet lockpick named Lev smelled of old parchment and tallow before he ran off with the dark iron key."*

**Speak with Dead.** If any of Silverhand's thugs fell outside in *The Hideout* and a hero casts *Speak with Dead* on the corpse, it gives up to five hollow answers from what it knew in life: *"Kazimir Raskov wears the silver hand"*, *"the new hand called Lev vanished with the iron key off the quay"*, *"the Cowl has eyes in every lane"*, and *"the boss is packing to leave Kordavos."* It never knew Lev's true name.

## Transitions

- To [[encounter:the-ambush]] when Silverhand ends the meeting and the party leaves the hideout, by the end of the fourth round at the latest.
