---
moduleOrder: 38
sceneTitle: "Murder in the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Chase the fleeing assassin, or go to Thaddeus’s side."
id: "death-to-the-murderer"
type: "encounter"
title: "Death to the Murderer!"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "bright"
roundBudget: 2
hotspots:
  - id: "stage"
    kind: "place"
    label: "Fallen Thaddeus"
    prompt: "Rush up onto the stage to inspect Lord Thaddeus Blackthorn's body"
    note: "Thaddeus died instantaneously on impact from the assassin's fast-acting poison; a hero at his side in round 1 may lift his black-iron onyx key unseen (Sleight of Hand DC 10) before Astrid or the guards claim it."
    at: [0.0, -19.8]
    radius: 2.2
    height: 2.8
  - id: "balconyDoor"
    kind: "exit"
    label: "Balcony Doors"
    prompt: "Cut through the open glazed doors to the east balcony ahead of the panicking crowd"
    note: "Stealth or Acrobatics DC 13 keeps eyes on the assassin's drop into the dark walled garden below."
    to: "the-chase"
    at: [8.0, -8.0]
    radius: 1.8
    height: 2.4
  - id: "balcony"
    kind: "exit"
    label: "Swinging Rope on the Balcony"
    prompt: "Race onto the moonlit balcony and follow the assassin's rope down into the garden"
    note: "The assassin is already down among the hedges; climbing the rope leads straight into the garden chase."
    to: "the-chase"
    at: [10.9, -8.0]
    radius: 1.8
    height: 2.2
  - id: "entrance"
    kind: "place"
    label: "Barred Mansion Doors"
    prompt: "Check the grand ballroom doors as Blackthorn guards lock down the house"
    note: "House guards bar every inner door and stair into the mansion and urge the party out to the garden."
    at: [0.0, 6.6]
    radius: 2.0
    height: 2.4
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Blackthorn house guards rush the dais instead of his sister, kneeling over Thaddeus's body and securing the onyx key unless a hero already lifted it."
npcs:
  - id: "covenant-assassin"
    leavesInIntro: true
    behavior: "Strikes once with a lethal poisoned blade, vaults over the east balcony rail, and drops out of sight down a rope into the dark garden before Round 1 begins. Takes no further turn and is never seen again in this scene."
  - id: "thaddeus-blackthorn"
    side: "none"
    silent: true
    waits: true
    behavior: "Killed instantaneously on impact by the assassin's fast-acting grey poison in the opening beat. Already dead on the marble when Round 1 starts — takes no turns, speaks no words, and cannot be revived by Cure Wounds, Lay on Hands, potions, or Medicine."
    limits:
      - "Already dead when Round 1 begins — make his lifeless state unmistakable so heroes do not waste healing spells or Medicine actions."
      - "Even under Speak with Dead, confesses nothing about Mikhail Antonov or the Key."
pockets:
  - id: "thaddeus-onyx-key"
    npcId: "thaddeus-blackthorn"
    sharedFrom: "the-blackthorns"
    name: "Thaddeus's Onyx Key"
    kind: "pack"
    packEntry:
      id: "thaddeus-onyx-key"
      kind: "custom"
      name: "Thaddeus's Onyx Key"
      description: "A faintly enchanted black-iron key with an onyx head lifted from Lord Thaddeus's belt — opens his desk and the cellar vault without triggering their lightning wards."
      valueCp: 500
    dc: 10
    severity: "petty"
    note: "Hangs at Thaddeus's belt during round 1 before his household claims it (absent if already lifted in the-blackthorns)."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726789587556"
---

## Intro

As applause for Thaddeus peaks, a hooded assassin of the Covenant of the Cowl lunges out from the velvet curtain beside the dais.

{actor: covenant-assassin, target: thaddeus-blackthorn, object: blade} The assassin drives a blackened, poison-slick blade clean through Thaddeus’s ribs.

{speaker: covenant-assassin, to: thaddeus-blackthorn, delivery: hissing} Death to the murderer of Mikhail Antonov!

{actor: thaddeus-blackthorn} Grey veins spiderweb up Thaddeus’s neck in a heartbeat; his eyes glaze and he pitches dead onto the marble before anyone can reach the dais.

Guests scream and scatter in every direction.

{actor: covenant-assassin} Before a single guard can draw steel, the assassin vaults the east balcony rail and vanishes down a hanging rope into the pitch-dark garden below, leaving only the empty rope swinging against the stone.

## GM Notes

The assassin is already over the balcony and gone into the dark walled garden before Round 1 starts, and Lord Thaddeus is unmistakably dead on impact. Make both facts clear immediately so players do not waste healing spells, Lay on Hands, potions, Medicine checks, or ranged attacks expecting to save Thaddeus or shoot a lingering killer in the ballroom.

The players have a clear choice in the chaos: cut onto the east balcony and follow the rope down into the garden (`the-chase`), or rush the dais to inspect the body and try to claim Thaddeus's onyx key before Astrid (or the house guards if she died) secures it.

The balcony overlooks the walled Blackthorn garden, not the street. The assassin's knotted hempen rope is tied securely to the stone balcony balustrade — sound, taut, and free of cuts, traps, or poison — and dropped him straight into the hedges below; he is already out of sight heading for the garden grate. When a hero scans the garden below from the balcony or slides down the rope as the round closes into `the-chase`, tell plainly in the closing narration that they see only moonlit cypress hedges and the dark walled garden below (no killer in sight) and reach the grass safely at the base of the rope rather than leaving the look or descent unanswered. Guards who were holding a hero for an earlier theft let go as Thaddeus falls and urge them after the killer, with no roll. They hand over no weapon or lantern. He never reaches the festival streets. The garden's high stone walls have only a single locked iron service gate (already barred for the ball); if a hero shouts to house guards to seal the garden gates, a guard answers sharply that the outer wall is already locked and they have orders to bar the inner mansion doors and stairs first.

Thaddeus's onyx key hangs at his belt unless a hero already lifted it in `the-blackthorns`: black iron with an onyx head, faintly enchanted to open his desk and the basement vault without triggering their wards. A hero at his side in the first round may lift it unseen with a DC 10 Sleight of Hand check. Otherwise Astrid, or a guard if she is dead, takes it from his belt and keeps it safe.

The blade was coated with a fast-acting grey poison: the wound is blackened at its edges and grey veins have already stilled under the skin. A hero who checks his pulse or studies the wound confirms instantly that he is beyond mundane healing or *Cure Wounds* (no Medicine check or spell slot needed to recognize death; the poison leaves no maker's mark).

Astrid (or house guards if she is dead) rushes to his body as guards bar every stair and door into the private wings of the house. No one gets back upstairs or down to the cellar tonight.

The blade avenges Mikhail. Only the sanctuary reveals the killer's face and Astrid's part. The journal shows motive alone. Even *Speak with Dead* gets only what Thaddeus would volunteer: he names his onyx key's two locks and calls Mikhail a meddler, with no confession and no claim to know where the missing journal lies.

## Transitions

- To [[encounter:the-chase]] when Thaddeus is dead and the party goes after the assassin or the guards send them out to the garden, by the end of the second round at the latest.
