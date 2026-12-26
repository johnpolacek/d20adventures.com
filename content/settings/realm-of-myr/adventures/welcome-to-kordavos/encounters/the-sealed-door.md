---
moduleOrder: 43
sceneTitle: "Into the Underground"
sectionTitle: "The Covenant of The Cowl"
objective: "Help Eamon break the seal on the black iron door."
id: "the-sealed-door"
type: "encounter"
title: "The Sealed Door"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "sealed-door"
landmark: "kordavos/sealed-door"
mode: "exploration"
lighting: "dark"
hotspots:
  - id: "wall"
    kind: "exit"
    label: "Warded Black-Iron Door"
    prompt: "Assist Eamon in breaking the ley-line seal on the black-iron door, or inspect its carved relief for another latch"
    note: "Breaking the ley-line seal (DC 15 Arcana, Athletics, or Persuasion/Intimidation; 3 successes before 2 failures) opens the way to big-empty; deciphering the hidden Valtor priest-latch behind the relief (Arcana/History DC 13 or Cleric/Wizard Acolyte/Sage option) opens a quiet service stair straight into forgotten-temple."
    to:
      - "big-empty"
      - "forgotten-temple"
    at: [-4.48, -20.24]
    radius: 2.2
    height: 2.8
  - id: "runes"
    kind: "prop"
    label: "Pulsing Ley-Line Sigils"
    prompt: "Stabilize the pulsing ley-line feedback radiating from the runes beside the door"
    note: "Arcana DC 15 steadies the arcane feedback while Eamon unravels the ward."
    at: [-5.4, -19.1]
    radius: 1.6
    height: 1.8
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Eamon leads the party through the door once it opens."
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Grim and ready, sword in hand. Guards the party while the seal is broken."
  - id: "eamon"
    side: "party"
    behavior: "Strains to break the seal with the party's help, and falters under its weight unless they steady him."
puzzles:
  - id: "ley-line-seal"
    label: "The Ley-Line Seal"
    kind: "skill-challenge"
    prompt: "Assist Eamon in unraveling the ley-line seal on the black-iron sanctum door without ringing the arcane alarm."
    dc: 15
    skills: ["arcana", "athletics", "persuasion", "intimidation"]
    requiredSuccesses: 3
    maxAttempts: 2
    hint: "Stabilize the pulsing feedback (Arcana), brace the shifting stone frame (Athletics), or keep Eamon steady under the psychic weight (Persuasion or Intimidation)."
    summary: "The ley-line sigils gutter out in silence and the massive black-iron sanctum door swings open without alerting the undead beyond."
    failureSummary: "The ley-line ward shatters with a resonant chime — the door yields, but the undead beyond are alerted and the party enters Surprised."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726951147257"
tagOptions:
  - id: "cleric-sage-valtor-seal"
    label: "Read the Valtor Priest-Latch"
    requires:
      class: ["cleric", "wizard"]
      background: ["acolyte", "sage"]
    prompt: "Trace the liturgical counter-sigil beneath the iron relief to release the hidden service stair"
    note: "A Cleric or Wizard with an Acolyte or Sage background reads the secondary Valtor priest-latch, letting the party bypass the undead guardian chamber straight into the Forgotten Temple."
    to: "forgotten-temple"
---

## Intro

{actor: eamon, effect: burst, element: radiant} Eamon casts a flare of light, and the seamless wall reveals a massive door of black iron, its sigils pulsing like a heartbeat. The air is freezing.

{actor: astrid-blackthorn, object: blade} Astrid grips her sword.

{speaker: astrid-blackthorn} This is the inner sanctum. Whatever they’ve been hiding, and whoever killed my brother, is through that door.

{actor: eamon} Eamon steps forward, sweating despite the cold.

{speaker: eamon, delivery: strained} This seal is different. It’s tied to the city’s own ley lines. If I break it, I’m ringing a bell for everyone inside. Are you ready?

## GM Notes

**Breaking the Seal (Skill Challenge):**
Instead of Eamon doing it alone, have the party assist him. 
- **Arcana**: To stabilize the feedback.
- **Athletics**: To physically brace the shifting stone frame.
- **Persuasion/Intimidation**: To keep Eamon focused as the psychic weight of the door pushes back.

The doorway holds no trap. Counting or watching the sigils reveals one steady, even pulse with no lull (each flare shifts the stone frame), pointing directly to the three skill-challenge roles above. Probing the carved stone relief by hand or with Thieves' Tools alone finds only seamless ancient stonework — deciphering the recessed Valtor priest-latch requires Arcana or History DC 13 (or the Cleric/Wizard Acolyte/Sage option) to recognize the old liturgical counter-sigil, which swings open the quiet service stair straight into `forgotten-temple` without disturbing the main ley-line seal. When the priest-latch opens, record the settled scene fact `priest-stair`. Keep the iron door closed on that route.

Each check is DC 15. One check per hero per round. Eamon makes no check of his own.

Requires 3 successes before 2 failures. On a failure, the door opens but the party is *Surprised* in the next room by the first wave of undead.

**Approaches (Talk / Sneak / Fight):** **Talk:** Work together with Eamon and Lady Astrid, pooling arcane or historical insight (Arcana or History DC 13) to decode the iron seal or locate the hidden priest-latch into `forgotten-temple`. **Sneak:** Work quietly on the stone relief (Stealth DC 13) so the guardians behind the main iron door stay undisturbed. **Fight:** Hammering the black iron door with weapons only rattles the seal and wakes the undead in `big-empty`.

## Transitions

- To [[encounter:big-empty]] once the seal is broken.
- To [[encounter:forgotten-temple]] when the party deciphers the hidden Valtor priest-latch behind the relief and descends the quiet service stair, bypassing the undead guardian chamber.
