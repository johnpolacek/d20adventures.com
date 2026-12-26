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
    behavior: "Varchk, Silverhand's half-orc bodyguard, guards the hideout door. Fights with a heavy mace, never a blade. Turns strangers away, can be bluffed or bribed with a good story, and fights anyone who forces the way."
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

If the party attacks Varchk and Kaeleth at the door, resolve combat honestly on real 5e turns — never narrate an unrolled beatdown or drag conscious heroes inside by fiat. Varchk uses nonlethal blows if he knocks heroes to 0 HP (hauling defeated heroes inside to Silverhand); if the party defeats or drives off Varchk and Kaeleth, they can breach the rusted door on their own terms (`face-to-face-with-silverhand`), or fall back up the lane (`the-ambush`) before reinforcements arrive.

**They have been counted.** Kaeleth marked the whole company as it left the auction and has told Varchk how many there are and how each is armed. Neither knows where a hidden hero is standing, and Varchk can only ask for the ones he does not see.

If Varchk or Kaeleth caught them following, Varchk says so at the door in one line and asks what they want with his master. It costs them surprise, never the way in.

If the party simply knocks or hails Varchk openly after tailing Silverhand, Silverhand — who already knows he was followed and wants to size them up — may tell Varchk from inside to let them through if they ask to speak with him.

**Keep the party together.** If a hero is knocked unconscious in combat and Varchk brings captives inside, Varchk hauls them in with their companions.

**Walking away.** If the party scouts the warehouse, decides not to walk into Silverhand's den, and retreats back up the lane toward the city streets, honor that decision and transition to `the-ambush`.

**The quay side.** The wall over the water has only boarded windows, and no door, hatch or guard.

## Transitions

- To [[encounter:face-to-face-with-silverhand]] when the party sneaks inside, talks or bribes their way past Varchk, asks to speak with Silverhand and is admitted, breaches the door after defeating the guards, or is genuinely subdued in combat and brought inside.
- To [[encounter:the-ambush]] when the party chooses to walk away back up the waterfront lane, or raises a loud alarm outside the warehouse and withdraws toward the inn.
