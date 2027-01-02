---
moduleOrder: 7
sceneTitle: "Plea for Help"
sectionTitle: "Arrival At Kordavos"
objective: "Hear Elara’s trouble and decide whether to help find her brother Joran."
id: "morning-at-the-dragonbone"
type: "encounter"
title: "Morning at the Dragonbone"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "dragonbone-inn"
landmark: "kordavos/dragonbone-inn"
mode: "exploration"
# A crate the heroes left at the hidden pier came in overnight. House Blackthorn always gets it back.
onEnter:
  cases:
    - when:
        all:
          - flag: { id: "crate.reachedKordavos", equals: false }
          - any:
              - flag: { id: "crate.custody", equals: "left-at-pier" }
              - flag: { id: "crate.custody", equals: "hidden-sunk" }
              - flag: { id: "crate.custody", equals: "hidden-ashore" }
      setFlags:
        crate.reachedKordavos: true
        crate.late: true
lighting: "bright"
hotspots:
  - id: "frontDoor"
    kind: "exit"
    label: "Front Door — Into Kordavos"
    prompt: "Head out the front door toward the Old Grand Library or the Silver Serpent Tavern"
    note: "The oak front door stands ajar in the dawn sun, opening onto Kordavos — choose whether to head first to the Old Grand Library (the-old-grand-library) or the Silver Serpent Tavern by the docks (the-silver-serpent-tavern)."
    to:
      - "the-old-grand-library"
      - "the-silver-serpent-tavern"
    at: [0.6, 5.0]
    radius: 1.2
    height: 2.3
  - id: "bar"
    kind: "prop"
    label: "The Bar"
    prompt: "Step over to the bar where Bram is setting out breakfast"
    note: "Bram readies mugs and morning bread at the oak bar; he offers free lodging if the party helps Elara find her brother Joran."
    at: [-0.4, -3.25]
    radius: 2.0
    height: 1.5
  - id: "window"
    kind: "place"
    label: "Sunlit Street Windows"
    prompt: "Look out the street windows at Kordavos waking up"
    note: "Early morning sunlight pours through the paned windows onto the quiet street outside the Dragonbone Inn."
    at: [-2.4, 4.9]
    radius: 1.5
    height: 2.0
  - id: "hearth"
    kind: "prop"
    label: "Banked Hearth & Skull"
    prompt: "Look over at the banked morning hearth beneath the dragon skull"
    note: "The great stone hearth is banked down to warm coals for the morning, the bleached dragon skull quiet above the mantel."
    at: [-6.1, -0.5]
    radius: 1.5
    height: 3.1
  - id: "backroomDoor"
    kind: "place"
    label: "Backroom Doorway"
    prompt: "Glance into the empty backroom where Beric and Eamon met you last night"
    note: "The narrow doorway east of the bar opens on an empty, sunlit backroom — Beric and Eamon are long gone."
    at: [4.1, -5.15]
    radius: 1.1
    height: 2.2
  - id: "stairs"
    kind: "place"
    label: "Stairs to the Rooms"
    prompt: "Glance toward the stairs leading up to the guest rooms"
    note: "Timber stairs up to the inn's rooms, where Bram offers free lodging while the heroes search for Joran."
    at: [6.45, 0.4]
    radius: 1.3
    height: 2.2
npcs:
  - id: "elara"
    side: "none"
    behavior: "Distraught, determined, and responsible. Has a deep sense of duty to her community and the people she cares about. Knows only the facts about Joran in the scene's notes, and says she does not know the rest. Has no coin to offer."
  - id: "bram"
    side: "none"
    behavior: "Kindly and protective of Elara. Vouches for the adventurers and offers them free lodging if they help find Joran. Makes the offer once."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726111833875"
---

## Intro

Dawn at the Dragonbone Inn. Bram the innkeeper readies for the day.

{actor: Elara Antonov} The door creaks open. Elara steps in, pale and distraught.

{actor: bram, target: elara} Bram goes to her.

{speaker: bram, to: elara, delivery: concerned} Elara, you’re early today. Everything alright?

{actor: Elara Antonov} Elara manages a faint smile.

{speaker: Elara Antonov, delivery: faltering} I’m here to drop off those supply orders... but...

{actor: bram} Bram glances at the adventurers.

{speaker: bram, to: elara} You know, these folks here, they seem like the kind who could help you find Joran.

## GM Notes

**Elara's story, told once she sits with the party:**

Elara sinks into a chair near the adventurers. “My brother, Joran,” she whispers, “he’s always been one to chase dangerous truths. After our father’s death, he became obsessed with finding out why. He believed there was something more.”

“A few weeks ago, he learned of an artifact, a 'key' of some importance. Then one night he vanished. No note, no explanation. I’ve searched everywhere, but no one knows where he’s gone.”

She produces a small leather scrollcase. “This was Joran’s. He left these sketches and notes, but they’re in some sort of code. I can’t make sense of them.”

**What Elara knows.** These facts do not change. Beyond them, she says she does not know.
- Joran is twenty, dark-haired like her, thin, with ink always on his fingers.
- She last saw him at supper at home nine nights ago. He was gone by morning.
- He never said the name on his sketches. He spoke only of "a key". Shown the name Ilmarin, she says she has never heard it, from him or anyone.
- He never said whom he met at the Silver Serpent, and came home smelling of the river.
- She has no coin. Bram's free lodging is the only reward.

- **The Clues**: The scrollcase is plain worn leather with no trap, catch, or false bottom; inside are only Joran's coded sketches of Valkaran runes and references to a "Key of Ilmarin." Successful Arcana or History checks reveal these are ancient Valkaran and Elvish symbols. Elara's supply orders are plain innkeeper delivery lists (flour, lamp oil, and dried stores for the Dragonbone) with no dock marks, seals, or clues.
- **The Father**: Mikhail Antonov was a scholar murdered while tracing old land deeds. Elara knows her brother was following his research. She thinks someone took him. She has no idea what he has chosen to become.
- **Bram** knows what he knew last night. The figures in the dark corners are dock smugglers and card sharps, known to him by face, not name. He knows Joran as Elara's quiet brother, who sometimes carried her orders in. He knows nothing of Joran's whereabouts or what he did.
- **A letter for Danica**: if a hero carries a sealed letter for Sister Danica, Bram or Elara tells them she keeps the Old Grand Library.
- **The Research**: Elara mentions Joran spent a lot of time at the **Old Grand Library** researching their father's work before he went to the **Silver Serpent Tavern**.
- **The Goal**: This provides the second major plot hook. Both the missing shipment (from the previous night) and the missing brother lead toward the docks and the library.
- **Bram's Incentive**: Bram will offer the party free lodging if they agree to help Elara.
- **Transition to Investigation**: This encounter is the final scene of the Arrival section. Stepping out the open front door (`frontDoor`) launches the investigation, where players choose between scholarly research at the Old Grand Library (`the-old-grand-library`) or street-level inquiries at the Silver Serpent Tavern (`the-silver-serpent-tavern`). The backroom (`backroomDoor`) is empty in the morning light.

**Pace.** Elara tells her story on her first turn. Give the party space to question her, inspect Joran's scrollcase, and decide where to investigate first without forcing them to a default destination on a timer. Once the heroes choose the library or the tavern, close the scene at that round's end with the company setting off together. If heroes name different places, let them agree together (or follow the party's lead).

**Approaches (Talk / Sneak / Fight):** **Talk:** Compare notes over breakfast with your party and ask Bram about either the Old Grand Library or the Silver Serpent Tavern. **Sneak:** Slip out the inn's courtyard gate quietly (Stealth DC 12) to check if anyone is watching the street outside. **Fight:** The inn common room is peaceful; drawing steel here accomplishes nothing and ruins Bram's hospitality.

## Transitions

- To [[encounter:the-old-grand-library]] when the heroes choose to go to the Old Grand Library first.
- To [[encounter:the-silver-serpent-tavern]] when the heroes choose to head to the Silver Serpent Tavern or down toward the docks first.
