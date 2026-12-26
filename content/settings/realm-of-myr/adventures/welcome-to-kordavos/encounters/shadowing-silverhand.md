---
moduleOrder: 23
sceneTitle: "Silverhand"
sectionTitle: "The Black Market"
objective: "Trail Silverhand through the dark streets without being spotted."
id: "shadowing-silverhand"
type: "encounter"
title: "Shadowing Silverhand"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "lower-districts"
landmark: "kordavos/lower-districts"
mode: "exploration"
roundBudget: 2
lighting: "dark"
hotspots:
  - id: "doorway"
    kind: "place"
    label: "Dark Doorway"
    prompt: "Slip into the shadowed doorway to stay out of sight as Silverhand's scouts glance back"
    note: "Deep timber doorway shadows offering cover for a quiet tail (Stealth DC 14)."
    at: [-2.5, 2.6]
    radius: 1.6
    height: 2.2
  - id: "sideAlley"
    kind: "place"
    label: "East Side Alley"
    prompt: "Duck down the narrow east side alley to parallel Silverhand's group unseen"
    note: "A dim side lane branching off before the crossing, useful for flanking or staying out of Kaeleth's line of sight (Stealth DC 14)."
    at: [6.5, -6.0]
    radius: 1.8
    height: 2.2
  - id: "crossing"
    kind: "exit"
    label: "The Crossing (Parley)"
    prompt: "Step out into the lantern-lit crossing to hail Silverhand openly and request a parley"
    note: "Kaeleth watches the trail from this corner; stepping out openly to parley (Persuasion DC 13) skips straight to speaking with Silverhand, while pushing past draws Varchk."
    to: "face-to-face-with-silverhand"
    at: [0.0, -22.0]
    radius: 2.0
    height: 2.2
  - id: "eastAlley"
    kind: "place"
    label: "Cross-Lane Shadows"
    prompt: "Pause at the shadowed corner of the east cross-lane to read the guards' movements"
    note: "Varchk and Kaeleth watch the crossing closely; pushing too close earns a stern warning before blows are struck."
    at: [9.0, -22.0]
    radius: 1.8
    height: 2.2
  - id: "beyond"
    kind: "exit"
    label: "Archway Toward the Docks"
    prompt: "Keep trailing Silverhand's entourage under the bridge-house archway toward the waterfront"
    note: "The night trail runs beyond the crossing toward the misty docks and Silverhand's warehouse hideout."
    to: "the-hideout"
    at: [0.0, -54.0]
    radius: 2.2
    height: 2.6
npcs:
  - id: "silverhand"
    side: "none"
    waits: true
    behavior: "Cunning, enigmatic, and stealthy. Silverhand is always two steps ahead, calculating his movements precisely to avoid detection."
  - id: "aldith"
    side: "none"
    behavior: "Varchk, Silverhand's half-orc bodyguard. Fights with a heavy mace, never a blade. Walks a step behind his master, stoic and loyal, and turns back to block an alley against anyone he catches following. Never repeats a passive glaring or blocking turn: once he has warned the heroes, if they press on he closes in with a second guard to force them back while Silverhand slips away."
  - id: "kaelen"
    side: "none"
    behavior: "Kaeleth, Silverhand's scout and a mage. Drops back at each corner to watch the trail for followers, and slips word to Silverhand when she spots one."
  - id: "silverhand-representative"
    side: "none"
    waits: true
    behavior: "Walks just behind Silverhand, clutching the map case. Flees with it at the first sign of trouble."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726462025424"
---

## Intro

Night has fallen as the adventurers leave the underground chamber. Ahead, Silverhand strides through the gloom, his representative clutching the auction prize.

The trail winds into the city’s forgotten corners. Every few streets, a guard glances back for tails.

## GM Notes

**The trail is one group check, and it is over in two rounds.** Each hero who follows rolls Stealth or Deception DC 14 once. When at least half of those rolls succeed, the whole company goes unnoticed, the quiet covering for the clumsy, and the round ends with them trailing Silverhand to `the-hideout`. No hero rolls again just to stay hidden on the same street.

**Silverhand does not wait.** If the check fails, his guards give their warning below, and Silverhand, his representative and the map keep walking toward the docks. By the end of the second round all four are gone into the mist whatever the rolls said, leaving wet bootprints down to one waterfront warehouse. If any hero still means to follow, go to `the-hideout`, where Varchk is at the door and already expects company. If they are all heading home, go to `the-ambush`. Never spend a third round on heroes creeping and guards listening.

**Who is where.** Silverhand's group walks ahead toward the archway and the docks, and the company is behind them. A hero who follows stays behind them and never comes out beyond the archway or at the docks first.

Silverhand’s people are seasoned professionals. If the group check fails, the company is quickly noticed, and two of Silverhand’s guards subtly block their path in a narrow alley. The guards won’t initiate combat right away, but will issue a stern warning to "mind their own business" and leave. If the party presses, they can try persuasion or intimidation to continue the pursuit, but pushing too hard risks provoking a fight.

If they attack, Varchk and Kaeleth defend Silverhand on real 5e turns (never narrate an unrolled beatdown or clubbing senseless) while Silverhand and his representative bolt into the mist toward the docks. Varchk fights to subdue (nonlethal melee blows if he knocks a hero to 0 HP); if the party defeats or drives off Varchk and Kaeleth, they can still follow the wet bootprints down to Silverhand's waterfront warehouse (`the-hideout`), or break off and head back to the inn (`the-ambush`).

The representative sprints ahead with the map case the moment steel is drawn, while Varchk puts himself in the alley mouth to buy time. If a hero attempts to pickpocket or slip the map out of the representative's case mid-trail (Sleight of Hand DC 18), the brass clasps stay shut under his arm; on a failure the tug alerts the representative and Varchk steps between them with a stern warning (*"That case is not yours — back away with empty hands"*) while the representative hurries on.

Silverhand prefers to deal inside his own walls rather than in a public lane. If the party breaks cover openly to request a parley (Persuasion DC 13), he gives a curt nod and Varchk escorts them straight to his warehouse table (`face-to-face-with-silverhand`). Otherwise, trailing him silently leads to `the-hideout`.

Keep the company together along the alley trail; if a hero scouts slightly ahead to the next corner, resolve it inside this scene rather than inventing an arbitrary guard to shove them back.

**Declining pursuit.** If the party decides Silverhand and the auction map are not worth chasing and turns back toward the Dragonbone Inn, honor that choice — Kaeleth watches them turn back without forcing them to the docks, and they transition to `the-ambush` on their walk back through the night streets.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Step out of cover to hail Silverhand openly and request a parley on the spot (Persuasion DC 13), skipping straight to `face-to-face-with-silverhand` without bloodshed — or break off pursuit and head back toward the inn (`the-ambush`). **Sneak / Avoid Fight:** Keep to the alley shadows (Stealth DC 14) to tail Silverhand all the way to `the-hideout` without a single blow struck. **Fight:** Ambushing his escorts in the street triggers a real 5e skirmish against Varchk and Kaeleth while Silverhand slips back toward the docks.

## Transitions

- To [[encounter:the-hideout]] when the players track Silverhand's group to the waterfront warehouse, or follow his trail there after a street clash with Varchk and Kaeleth.
- To [[encounter:face-to-face-with-silverhand]] when the party breaks cover to hail Silverhand openly in the alley and wins a parley. His guards escort them straight to his warehouse table.
- To [[encounter:the-ambush]] when the party breaks off pursuit of Silverhand and heads back through the night streets toward the Dragonbone Inn.
