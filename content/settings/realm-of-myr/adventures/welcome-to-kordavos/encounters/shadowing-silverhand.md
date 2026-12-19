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
lighting: "dark"
roundBudget: 3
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
    behavior: "Varchk, Silverhand's half-orc bodyguard. Walks a step behind his master, stoic and loyal, and turns back to block an alley against anyone he catches following. Never repeats a passive glaring or blocking turn: once he has warned the heroes, if they press on he closes in with a second guard to force them back while Silverhand slips away."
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

Silverhand’s people are seasoned professionals, and following them undetected will require a group stealth or deception check. If they fail, the group is quickly noticed, and two of Silverhand’s guards subtly block their path in a narrow alley. The guards won’t initiate combat right away, but will issue a stern warning to "mind their own business" and leave. If the party presses, they can try persuasion or intimidation to continue the pursuit, but pushing too hard risks provoking a fight.

If they just attack, other Silverhand bodyguards will appear quickly to defend him. The guards beat attackers down with clubs and do not kill. Downed heroes come to in the alley as Silverhand slips away toward the docks, and the trail is easy to pick up again.

No one takes the map case in this scene. A hero who goes for it meets Varchk's shoulder while the representative runs ahead with it.

Silverhand does not talk with the adventurers in this scene, and does not bring them along. He keeps walking. If they catch up with him or block his way, his guards close in and he slips off into the mist toward the docks. A successful open request for parley earns a nod and an escort straight to his table. His meeting with them comes at his hideout, the next scene, where he lets them find him.

The party trails Silverhand together. A hero who goes ahead alone is turned back by a guard in the alley and falls in with the others again before the hideout.

**If they will not follow.** A party that turns away or heads for the inn is overtaken by Kaeleth, who says once: "Silverhand would rather meet you than be followed. The warehouse at the end of the docks." She leads them there.

Move on at the end of the third round at the latest, as the trail ends at the docks.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Step out of cover to hail Silverhand openly and request a parley on the spot (Persuasion DC 13), skipping straight to `face-to-face-with-silverhand` without bloodshed. **Sneak / Avoid Fight:** Keep to the alley shadows (Stealth DC 14) to tail Silverhand all the way to `the-hideout` without a single blow struck. **Fight:** Ambushing his escorts in the street triggers a brief skirmish while Silverhand slips back toward the docks.

## Transitions

- To [[encounter:the-hideout]] when the players successfully track the group to their destination, are confronted and Silverhand slips away toward the docks, or Kaeleth leads them there, by the end of the third round at the latest.
- To [[encounter:face-to-face-with-silverhand]] when the party breaks cover to confront Silverhand openly in the alley and wins a parley. His guards escort them straight to his warehouse table.
