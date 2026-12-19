---
moduleOrder: 16
sceneTitle: "The Lower Districts"
sectionTitle: "The Black Market"
objective: "Push on through the crowded streets of the Lower Districts."
id: "beset-by-street-urchins"
type: "encounter"
title: "Beset by Street Urchins"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "lower-districts"
landmark: "kordavos/lower-districts"
mode: "exploration"
lighting: "dim"
roundBudget: 2
hotspots:
  - id: "cart"
    kind: "prop"
    label: "Crates & Handcart"
    prompt: "Watch the overturned handcart and stacked crates crowding the alley bottleneck"
    note: "Finn and Mara tip crates and barrels across the lane to slow pursuers (Athletics or Acrobatics DC 15 to keep up)."
    at: [1.0, -5.0]
    radius: 1.6
    height: 1.5
  - id: "stall"
    kind: "place"
    label: "Crowded Street Stall"
    prompt: "Scan the jostling vendors and bystanders pressing past the street stall"
    note: "The crowded bottleneck gives Mara cover to attempt her lift while bystanders shrug and hurry off if asked about the Black Market."
    at: [-0.4, -26.0]
    radius: 2.0
    height: 1.8
  - id: "alleyMouth"
    kind: "exit"
    label: "Side Alley Chase"
    prompt: "Dash into the narrow side alley after the halfling urchins and deeper into the Lower Districts"
    note: "Leads on into the maze of Lower Districts alleys once the lift is caught, recovered, or lost."
    to: "finding-the-black-market"
    at: [-3.6, -7.5]
    radius: 1.8
    height: 2.2
  - id: "archway"
    kind: "exit"
    label: "Urchins' Shortcut"
    prompt: "Follow Finn and Mara through the dark alley archway straight toward the Black Market door"
    note: "If the party wins over or tips Finn and Mara (Persuasion DC 12 or Rogue cant), the urchins guide them straight to the curtained Black Market entrance."
    to: "the-entrance-to-the-black-market"
    at: [-24.6, -7.5]
    radius: 2.2
    height: 2.6
npcs:
  - id: "finn-swiftfoot"
    side: "none"
    behavior: "Cheerful and cunning. Draws eyes with tumbles and jokes while Mara steals, then bolts."
    limits:
      - "Never attacks anyone. A child thief runs from a fight."
  - id: "mara-redleaf"
    side: "none"
    behavior: "Playful and charismatic, with an infectious laugh. Always tries the lift in the first round, then runs."
    limits:
      - "Never attacks anyone. A child thief runs from a fight."
      - "A hero who said they were watching the children sees her hand go for the item, with no roll, and may grab it."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726439333709"
tagOptions:
  - id: "criminal-cant-sign"
    label: "Flash Lower Districts Thieves' Cant"
    requires:
      class: ["rogue"]
      background: ["criminal", "urchin"]
    prompt: "Flash a quick alley cant gesture at Finn and Mara and ask for the clean route to the hidden market"
    note: "A Rogue with a Criminal or Urchin background earns instant street respect: Finn hands back any lifted pouch and offers to lead the party straight to the Black Market door."
    to: "the-entrance-to-the-black-market"
---

## Intro

The narrow streets of the Lower Districts teem with vendors, townsfolk and hooded figures.

Through the crowd weaves a band of halfling urchins. A wide-eyed boy with messy brown hair slips between legs, laughing. A red-haired girl skips along, bumping into people as she goes.

## GM Notes

**The lift always happens.** In the first round, whatever the heroes say or do, Mara bumps into one hero and tries to lift Joran's scroll case. If no hero carries it, she goes for a purse or the best-looking trinket on the richest-looking hero. Talk, charm or a good Persuasion roll does not stop the attempt. It only changes whom she picks.
- A hero who said they were watching the children, or who passes a Perception check against DC 15, sees the hand and may grab it. Otherwise the item is gone, and a hero notices it missing at the end of that round.
- Finn Swiftfoot draws the eye with a tumble and a joke while Mara works.

**The chase.** The halflings dash into a narrow alley, laughing, and knock over crates and barrels behind them. They split up into different side streets. A hero who keeps up, by an Athletics or Acrobatics check against DC 15 or a spell, corners one of them.

**How it ends.** The scene settles it here. Nothing stolen reaches anyone later.
- A cornered urchin hands the item back and begs off. They pretend ignorance unless won over or tipped generously. Then they show the way, but do not know the passphrase. Bystanders asked the way shrug and hurry off.
- If the thieves get clean away, the item is gone for good. A lost scroll case costs only Joran's sketches. The heroes still remember whatever they actually learned from Elara and the sketches.

Move on once the item is caught, recovered, or lost, at the latest at the end of the second round.

**Approaches (Talk / Sneak / Fight):** **Talk:** Laugh off the jostling, offer Finn and Mara a silver piece, or talk street sense (Persuasion DC 12) so they return any lifted goods and guide you straight to the Black Market door. **Sneak:** Keep a wary hand on your coin purse and shadow the urchins quietly through the crowd (Sleight of Hand or Stealth DC 13). **Fight:** Swinging weapons at ragged street kids turns the whole Lower Districts alley hostile and scatters your best guides.

## Transitions

- To [[encounter:finding-the-black-market]] when the stolen item has been caught, recovered or lost, or the second round ends (close the scene promptly at round 2 at the latest; do not hold the party here for extra rounds or a rest).
- To [[encounter:the-entrance-to-the-black-market]] when the party wins over or tips Finn and Mara generously and the urchins guide them straight through the alley shortcuts to the curtained Black Market door.
