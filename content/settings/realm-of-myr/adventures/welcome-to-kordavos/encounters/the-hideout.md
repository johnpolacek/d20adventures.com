---
moduleOrder: 24
sceneTitle: "Silverhand"
sectionTitle: "The Black Market"
objective: "Find a way into the abandoned warehouse where Silverhand vanished."
id: "the-hideout"
type: "encounter"
title: "The Hideout"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "silverhand-hideout"
landmark: "kordavos/silverhand-hideout"
mode: "exploration"
lighting: "dim"
roundBudget: 2
hotspots:
  - id: "shadows"
    kind: "place"
    label: "Lane Shadows"
    prompt: "Watch the abandoned warehouse and its guards quietly from the shadows across the lane"
    note: "Good vantage to study Varchk at the iron door and spot Kaeleth watching the misty waterfront before approaching."
    at: [-3.5, -12.0]
    radius: 2.0
    height: 2.0
  - id: "crates"
    kind: "prop"
    label: "Heaped Warehouse Crates"
    prompt: "Search around the crates and debris piled along the warehouse wall toward the quay"
    note: "A Perception or Investigation check can reveal a loose upper-floor window or a back entrance hidden behind the stacked crates and debris."
    at: [2.0, -27.4]
    radius: 2.0
    height: 1.8
  - id: "quay"
    kind: "place"
    label: "Misty Quay Edge"
    prompt: "Creep toward the foggy harbor quay to check the water side of the warehouse"
    note: "Thick sea mist blankets the quay edge; Kaeleth keeps watch nearby for careless sneakers."
    at: [0.0, -35.5]
    radius: 2.0
    height: 1.8
  - id: "door"
    kind: "exit"
    label: "Rusted Warehouse Door"
    prompt: "Approach Varchk beneath the red lantern to bluff, bribe, or slip through the rusted warehouse door"
    note: "Leads inside to Silverhand's back room once the party talks, bribes, sneaks, or is summoned past Varchk."
    to: "face-to-face-with-silverhand"
    at: [3.2, -21.3]
    radius: 1.8
    height: 2.4
  - id: "lane"
    kind: "exit"
    label: "Back Up the Lane"
    prompt: "Fall back up the dark waterfront lane toward the city streets"
    note: "If a loud alarm goes up outside the warehouse, Silverhand bolts out the rear. Cowl scouts follow the party from the lane."
    to: "the-ambush"
    at: [0.0, 4.0]
    radius: 2.0
    height: 2.2
npcs:
  - id: "aldith"
    side: "none"
    behavior: "Varchk, Silverhand's half-orc bodyguard, guards the hideout door. Turns strangers away, can be bluffed or bribed with a good story, and fights anyone who forces the way."
  - id: "kaelen"
    side: "none"
    behavior: "Kaeleth, Silverhand's scout, watches the docks from the shadows near the hideout. Spots careless sneaking and slips word to Silverhand."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726461696892"
---

## Intro

The trail leads back to the misty docks, to an abandoned warehouse with boarded windows and a rusted door hanging loose.

Silverhand slips through the mist toward it, his silver gauntlet catching the light, and vanishes into the shadows.

## GM Notes

The adventurers have several options for getting inside Silverhand’s hideout, depending on their approach. Stealthy players might observe the building from the shadows, waiting for one of Silverhand’s guards to exit or for a moment when the door is left slightly ajar. A successful perception or investigation check could reveal a loose window on the upper floor or a back entrance hidden by crates and debris. If they possess spells such as invisibility or disguise, magic could allow them to slip past unnoticed or even pose as one of Silverhand’s own men.

Alternatively, a more direct approach could involve bluffing their way inside. The adventurers might try to convince the guards they have business with Silverhand, requiring a high persuasion or deception check, especially if they claim involvement in the Black Market auction. Bribery could also work if they offer gold or a valuable item in exchange for entry. 

If all else fails, combat is an option, though they would not likely succeed. Varchk and the men inside club the party down and drag them in to Silverhand as captives.

Or another option is to assume Silverhand is aware he was followed and wants to meet this crew of adventurers to find out more about them, with his bodyguards not far away.

**Keep the party together.** If a hero is unconscious, Varchk helps carry them in with their companions. Neither guard orders a wounded hero left in the lane.

**An escort.** If Kaeleth led the party here, she has a word with Varchk at the door and he waves them in at once.

**Pace.** Silverhand knows he was followed and wants to see who follows him. If the party has not got inside by the end of the second round, his voice calls from within, "Enough. Bring them in," and Varchk waves them through the door.

## Transitions

- To [[encounter:face-to-face-with-silverhand]] when the party gets inside the hideout, is dragged in as captives, or Silverhand has them brought in, by the end of the second round at the latest.
- To [[encounter:the-ambush]] when the party raises a loud alarm outside the warehouse and Silverhand escapes out the back. As the heroes turn for the inn the Covenant follows them.
