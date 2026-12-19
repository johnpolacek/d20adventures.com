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
    prompt: "Rush up onto the stage to Thaddeus Blackthorn's side before the poison claims him"
    note: "Thaddeus gasps for help and dies at round 1's end (nothing saves him); a hero at his side in round 1 may lift his black-iron onyx key unseen (Sleight of Hand DC 10) before Astrid arrives."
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
    gmNotes: "Astrid is dead. Thaddeus asks for the house guard instead of his sister. A guard kneels beside him and takes the key unless a hero already lifted it."
npcs:
  - id: "covenant-assassin"
    leavesInIntro: true
    behavior: "Strikes once with a poisoned blade, then goes over the balcony by rope and is gone into the dark garden. Takes no further turn and is not seen again in this scene."
  - id: "thaddeus-blackthorn"
    side: "none"
    behavior: "Poisoned and dying. Gasps a few words to whoever reaches him, then dies. Calls for his sister Astrid if she lives, otherwise for the guard."
    limits:
      - "Nothing saves him."
      - "Confesses nothing about Mikhail Antonov or the Key."
pockets:
  - id: "thaddeus-onyx-key"
    npcId: "thaddeus-blackthorn"
    name: "Thaddeus's Onyx Key"
    kind: "pack"
    packEntry:
      id: "thaddeus-onyx-key"
      kind: "custom"
      name: "Thaddeus's Onyx Key"
      description: "A faintly enchanted black-iron key with an onyx head lifted from Lord Thaddeus's belt — opens his desk and the cellar vault."
      valueCp: 500
    dc: 10
    severity: "petty"
    note: "Hangs at Thaddeus's belt during round 1 before his household claims it."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726789587556"
---

## Intro

As applause for Thaddeus peaks, a hooded assassin of the Covenant of the Cowl moves through the crowd.

{actor: covenant-assassin, target: thaddeus-blackthorn, object: blade} The assassin lunges and plunges a blade into Thaddeus’s side.

{speaker: covenant-assassin, to: thaddeus-blackthorn, delivery: hissing} Death to the murderer of Mikhail Antonov!

{actor: thaddeus-blackthorn} Thaddeus gasps as poison spreads through his veins.

Guests scream and scatter.

{actor: covenant-assassin} The assassin races for the balcony and vaults the bannister, a rope ready for the drop.

## GM Notes

The players have a decision to make. They could give chase, or go to Thaddeus. If they go to Thaddeus, it is possible they could obtain his key. Regardless, there is nothing they can do to help him—he will die.

The balcony overlooks the walled Blackthorn garden, not the street. The assassin's rope drops him among the hedges below, and once down he is out of sight in the dark garden, making for the grate. He never reaches the festival streets. The garden's high stone walls have only a single locked iron service gate (already barred for the ball); if a hero shouts to house guards to seal the garden gates, a guard answers sharply that the outer wall is already locked and they have orders to bar the inner mansion doors and stairs first.

Nothing in this scene catches, slows or wounds him. A spell or blow aimed after him finds only the swinging rope and dark hedges. A hero who climbs down lands in an empty garden, and the chase begins there.

Thaddeus's key hangs at his belt: black iron with an onyx head, faintly enchanted. It opens his desk and the basement vault. A hero at his side in the first round may take it unseen with a DC 10 Sleight of Hand check. Otherwise Astrid, or a guard if she is dead, takes it from his belt and keeps it safe.

The blade was coated with a fast grey poison: the wound blackens at its edges and grey threads spread under the skin. A hero who studies it learns no more than that, and no name or maker.

Thaddeus speaks once, asking for Astrid if she lives or for the guard if she died, and then falls silent. Thaddeus dies at the end of the first round. Healing, spells and potions slow nothing. Astrid or a guard kneels at his side as he dies, and house guards close every stair and door into the house. No one gets back upstairs or down to the cellar tonight, so the key opens nothing during the ball.

The blade avenges Mikhail. Only the sanctuary reveals the killer's face and Astrid's part. The journal shows motive alone. Even Speak with Dead gets only what Thaddeus would volunteer. He names his onyx key's two locks and calls Mikhail a meddler. No confession, no claim to know where the missing journal lies.

## Transitions

- To [[encounter:the-chase]] when Thaddeus is dead and the party goes after the assassin or the guards send them out to the garden, by the end of the second round at the latest.
