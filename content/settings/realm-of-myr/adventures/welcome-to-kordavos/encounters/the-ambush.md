---
moduleOrder: 26
sceneTitle: "Ambush"
sectionTitle: "The Black Market"
objective: "Heed or defy the warning from the rooftops, and get back to the Dragonbone Inn."
id: "the-ambush"
type: "encounter"
title: "The Ambush"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "ambush-lane"
landmark: "kordavos/ambush-lane"
mode: "exploration"
lighting: "dim"
variants:
  - when:
      flag: { id: "silverhand.deal", equals: "allied" }
    intro: |
      Silverhand's warning pays off. Against the chimney pots, the nearest archer is still in plain view, reaching for another shaft.
    gmNotes: "They spotted her in time. Before the archers withdraw, allow cover without a roll or one attempt to mark, catch or disable one with Advantage. The warning never cancels the ambush."
hotspots:
  - id: "arrowDoor"
    kind: "prop"
    label: "Arrow-Pinned Door"
    prompt: "Inspect the black-fletched warning arrow sunk into the shop door beside us"
    note: "Plain uncrested black fletching meant to intimidate, not kill; the booming voice uses Thaumaturgy while hooded archers watch from the roofs."
    at: [-2.3, -1.2]
    radius: 1.5
    height: 2.2
  - id: "doorway"
    kind: "place"
    label: "Dark Doorway"
    prompt: "Duck into the recessed doorway out of the rooftop archers' sightlines"
    note: "Offers quick shelter from the parapets while answering the voice or waiting for the shadows to melt away."
    at: [-2.5, 2.6]
    radius: 1.6
    height: 2.2
  - id: "sideAlley"
    kind: "place"
    label: "Side Cellarway"
    prompt: "Slip quietly into the shadowed side lane to move past the rooftop sightlines"
    note: "Stealth DC 14 slips clear of the rooftop watch without trading arrows; once the voice stops, the archers vanish cleanly."
    at: [6.5, -6.0]
    radius: 1.8
    height: 2.2
  - id: "beyond"
    kind: "exit"
    label: "Toward the Dragonbone Inn"
    prompt: "Head on through the archway back to the Dragonbone Inn to rest and gather masks for the ball"
    note: "Bram waits up at the inn with an attic trunk of costumes and masks that fit every hero before setting out for Blackthorn Mansion."
    to: "entry-to-the-ball"
    at: [0.0, -54.0]
    radius: 2.2
    height: 2.6
npcs:
  - id: "cowl-archer"
    side: "none"
    behavior: "Cold, calculating, and merciless. Looses the warning arrows from the rooftops, then withdraws with the others when the voice falls silent, and does not come back this night."
    limits:
      - "Never escorts the party back to the inn, joins them, or reveals Covenant leaders, passwords, or hideouts — even if Charmed, captured, or spared."
  - id: "liora"
    side: "none"
    behavior: "Stoic, deadly, and fiercely loyal to The Cowl. Watches from the rooftops while the voice speaks, then melts away with the others and does not come back this night."
    limits:
      - "Never escorts the party back to the inn, joins them, or reveals Covenant leaders, passwords, or hideouts — even if Charmed, captured, or spared."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726580775048"
---

## Intro

The adventurers walk back to the Dragonbone Inn through quiet, moonlit streets.

The sharp *thunk* of an arrow breaks the silence. It sinks into a shop door inches from one of them. Hooded figures crouch on the dark rooftops.

A low voice booms from all directions at once. "*You tread where you are not welcome.*" The ground shudders, and the air smells of sulfur.

"Cease your meddling," the voice continues. "Turn away from what is not yours to uncover, or the consequences will be far worse than arrows in the night." Another arrow sinks into the wall just ahead.

"We are watching. We know every step you take. Keep searching, and you will find only ruin."

## GM Notes

**Orders.** These are Covenant archers. They have orders to frighten off possible Blackthorn investigators. Seraphina will judge for herself anyone who comes anyway. Give the heroes the first round to act before the archers slip away. A captured archer stays captured.

**After the voice falls silent:**

With that, the remaining shadows on the roofs melt away, leaving only the cold wind in the alleys. The adventurers walk on to the Dragonbone Inn in heavy silence.

At the inn, Bram is waiting up, his usual jovial face creased with concern. "You look like you've seen a ghost, or worse. Get some sleep. Tomorrow is the final day of the festival, and the Blackthorns don't like to be kept waiting for their grand ball. If you're going, I hope you've got your masks ready."

**The Cowl cannot be followed tonight.** The archers and the voice are gone once it falls silent. If the heroes climb to the rooftops, search the lanes or try to follow, they find nothing: empty roofs, no trail, quiet streets. No Cowl agent comes back to the inn, leaves a trail or waits to be found. The Covenant's tunnels are not found tonight. The night ends at the inn.

**A captured or searched archer.** If a spell or check catches one of the rooftop archers before she melts away, she wears an unmarked dark cloak, plain leather, and uncrested black-fletched arrows — her cloak, belt, and pockets hold no emblem, papers, coin, or orders. Held alive (even if *Charmed*), she stays tight-lipped and names no leader, password, or meeting place, repeating only *"Orders from the Cowl: stay away from the Blackthorn ball."* She never escorts the party to the Dragonbone Inn, joins them, or acts as their lookout; if cut loose or left behind, she slips away into the night while the party returns to the inn alone to tend wounds, rest, and gather costumes from Bram's trunk.

This encounter serves as a powerful psychological tactic by the Covenant of the Cowl to intimidate the adventurers rather than physically harm them. The use of magic, particularly Thaumaturgy, and the dramatic timing of the arrows are meant to create an atmosphere of unease and fear, reminding the party that they are constantly being watched.

**Why go to the ball (for any alignment).** Never assume the party is attending out of loyalty to Astrid or House Blackthorn. Whether they accepted her invitation, declined it, or distrust the Blackthorns entirely, the masquerade is the one night when House Blackthorn, House Valtor, and the Church leadership all stand under one roof — and the party's best opportunity to gather proof in the mansion's private wings, confront Blackthorn schemes, or learn what the Covenant fears them uncovering there.

**Preparation for the Ball:**
This marks the conclusion of the festival's penultimate day. At the inn, the party should take a **Long Rest**. To attend the ball — whether as guests or infiltrators — and pass the guards in the next encounter, each character needs:
- **A Formal Costume**: Reflecting either Valkaran heritage or Asterian nobility.
- **An Ornate Mask**: To maintain the theme and secrecy of the event.

Bram lets the party rummage through a trunk of "forgotten" costumes in the inn's attic.

**The trunk dresses everyone.** Bram's attic trunk holds a costume and a mask that fit each hero, a dwarf or a halfling included. No hero needs coin, a tailor or a shop. The night passes quietly, and the final day goes by in a sentence.

**Pace.** Give the party space to respond to the rooftop archers, question any captured archer, return to the inn, and choose their costumes and plans without forcing them out on an arbitrary round timer. Once they have taken their costumes and are ready to move on to Blackthorn Mansion, transition cleanly to `entry-to-the-ball`.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the startled rooftop crows after the shadows melt away, the birds caw that *"the hooded archers smelled of sulfur and damp catacomb stone, and scattered upward toward the high hill"* — confirming the threat's connection to old tunnels without giving a trail to follow tonight.

**Speak with Dead.** If a hero somehow downs one of the rooftop archers before they vanish and casts *Speak with Dead*, the corpse rasps only what its rank knew: *"Orders from the Cowl: frighten the outsiders off before the Blackthorn ball"* and *"The tunnel wards hold beneath the high quarter."* It names no leader.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Heed the rooftop warning, call up a parley (Persuasion or Deception DC 14), or toss down a token of compliance so the cowled archers hold their arrows and let the party return safely to the Dragonbone Inn. **Sneak / Avoid Fight:** Duck into the side cellarway under Liora's cover (Stealth DC 14) to slip past the rooftop sightlines without combat. **Fight:** Trading arrows or spells with the rooftop archer forces them to retreat across the tiles once bloodied.

## Transitions

- To [[encounter:entry-to-the-ball]] when the adventurers have dealt with the rooftop warning, rested at the inn with masks and costumes ready, and set out for Blackthorn Mansion on the final night of the festival.
