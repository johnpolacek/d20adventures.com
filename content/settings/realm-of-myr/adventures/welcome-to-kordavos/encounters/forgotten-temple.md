---
moduleOrder: 45
sceneTitle: "The Inner Sanctum"
sectionTitle: "The Covenant of The Cowl"
objective: "Search the ancient temple and find who laughed behind the altar."
id: "forgotten-temple"
type: "encounter"
title: "Forgotten Temple"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-forgotten-temple"
landmark: "kordavos/forgotten-temple"
mode: "exploration"
lighting: "bright"
hotspots:
  - id: "runes"
    kind: "prop"
    label: "Silver Runes of Ilmarin"
    prompt: "Read the silver runes telling of the Key of Ilmarin, gift to the first High King of Valkara"
    note: "Eamon translates the legend of the Key of Ilmarin carved into the marble."
    at: [1.6, -15.4]
    radius: 1.6
    height: 1.8
  - id: "altar"
    kind: "exit"
    label: "Starlit Altar & Alcove"
    prompt: "Approach the empty marble altar and call out toward the laughter echoing from the alcove behind it"
    note: "Steps directly into the Final Confrontation as Joran Antonov emerges holding the Key of Ilmarin."
    to: "final-confrontation"
    at: [0.0, -14.2]
    radius: 2.2
    height: 2.0
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Eamon identifies Old Valkara and translates the runes."
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Awed and wary, blade still drawn. Wants whoever killed her brother."
  - id: "eamon"
    side: "party"
    behavior: "Fascinated by the silver runes. Translates the surviving text aloud if asked, automatically, with no roll. The missing line cannot be read."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726955916736"
---

## Intro

{actor: astrid-blackthorn} Astrid lowers her blade and stares through the narrow archway.

{speaker: astrid-blackthorn, delivery: breathless} The catacombs were a decoy. This is the heart of Old Valkara.

Beyond it, rough stone gives way to glowing white marble. Pillars carved as oaks rise to a ceiling painted with ancient stars.

At the center stands an empty altar. Silver runes tell of the "Key of Ilmarin," forged by elven hands beneath six signs. The last line has been chiselled away.

Then, from an alcove behind the altar, a low, bitter laugh breaks the silence.

## GM Notes

Eamon translates the silver runes for the party automatically. No Arcana check or other roll is needed. The chiselled line is lost: no stroke survives, no magic brings it back, and the cuts give no clue to who made them or when. The runes count the six signs but never show or name them. Nobody here knows more, and Eamon says so the first time he is asked.

This room serves as the threshold to the final encounter. Its floor, pillars and altar hold no trap, plate or wire. The ripples of heat and the silver runes indicate the powerful artifacts that were once kept here. The laughter belongs to Joran, who has already reached the sanctum. He stands in a narrow alcove in the wall behind the altar, where the starlight does not reach. The alcove is never found empty. As soon as anyone approaches the altar, calls to him or looks behind it, the scene ends and Final Confrontation begins with Joran stepping out. Do not play Joran in this scene: no NPC turn shows him or speaks for him.

**Approaches (Talk / Sneak / Fight):** **Talk:** Confer with Lady Astrid and Eamon over the ancient Valtor murals and prepare a united plan before stepping into the sanctum. **Sneak:** Scout the pillared threshold quietly (Stealth DC 14) to spot where the Covenant figures stand ahead in `final-confrontation`. **Fight:** No active enemies stand in the antechamber; save spells and steel for the sanctum beyond.

## Transitions

- To [[encounter:final-confrontation]] when anyone approaches the altar, calls into the dark, or searches for the source of the laughter. Joran steps out of the alcove behind the altar.