---
moduleOrder: 12
sceneTitle: "The Docks"
sectionTitle: "The Investigation"
objective: "Help the ranger contain the drake before it reaches the Lower Districts."
id: "the-beast-escapes"
type: "encounter"
title: "The Beast Escapes"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "star-of-faelendar"
landmark: "kordavos/star-of-faelendar"
mode: "combat"
lighting: "sunlight"
roundBudget: 3
settableFlags: ["drake.outcome"]
npcs:
  - id: "forest-drake"
    behavior: "Confused and enraged. When its Poison Breath is ready and two or more of its foes stand before it, breathes on them. Otherwise rends the nearest. Takes to the warehouse roofs if pressed."
    limits:
      - "Aims Poison Breath at two or more foes when they stand clustered together; against a lone isolated target, uses Rend instead."
  - id: "astrid-blackthorn"
    deathWard: true
    side: "party"
    behavior: "Fights beside the party from range with her longbow and shields the fleeing dockworkers. Prefers to capture the drake alive. If her white thorn's Death Ward triggers and leaves her at 1 hit point, she pulls back behind cover on the quay to tend her wound rather than charging back into melee."
    limits:
      - "Fights from range with her longbow rather than closing into melee with the drake."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726354341751"
---

## Intro

The adventurers rush from the warehouse. The elven ship *Star of Faelendar* rocks in its berth, and a roar rises from its hold.

The hold doors burst outward. A massive **Forest Drake** emerges, mossy green and bark-brown, its yellow eyes burning.

{actor: astrid-blackthorn, object: blade} At the gangplank, a tall woman in leather armor draws a curved blade. A thorn of white enamel glints at her throat.

{speaker: astrid-blackthorn, delivery: shouting to the fleeing crew} Keep it contained! If that beast reaches the Lower Districts, it’ll be a massacre!

{actor: astrid-blackthorn, gesture: beckon} She spots the adventurers and waves them over.

{speaker: astrid-blackthorn} You! If you can fight, help me!

## GM Notes

This is a high-action combat encounter. The Forest Drake is confused and aggressive, attacking the nearest targets.

### Containing the Beast

- **The Forest Drake:** Breathes its *Poison Breath* when it is ready and two or more of its foes stand before it. Otherwise it attacks with claw and jaw, its *Rend*. It may attempt to fly up to the roofs of warehouses if pressured.
- **Astrid Blackthorn:** Fights alongside the players. She uses her bow to pin the creature's wings or distract it from vulnerable dockworkers.
- **Objective:** The players don't necessarily need to kill the drake; they can use chains, magic, or heavy nets found on the docks to restrain it. Astrid will prioritize capture over killing if possible.

**Checks.** The drake fights by its stat block. Every blow against it is an attack roll, and every net and spell lands only on a roll.
- Bloodied, at half its hit points or fewer, it is bleeding and slowed, and looks to the roofs. At 0 hit points it is dead.
- Heavy cargo nets lie by the crane (the crane itself carries no hanging load or drop-line). Throwing a net over the drake is Athletics DC 15 and leaves it Restrained (on its turn, a single unpinned net can be torn free with a Strength/Athletics DC 15 check). Pinning a netted drake is Athletics DC 15. Two nets on it, or a net pinned, hold it.
- Shoving the drake toward the harbor edge uses normal Shove rules; if forced into the harbor water, it splashes in unharmed and immediately beats its wings clear onto a warehouse roof or back onto the quay on its next turn.
- Chains or ropes hold it on the check's success. A spell that leaves it Restrained or Incapacitated, such as Entangle or Sleep, holds it while the spell lasts.
- A spell or trick that leaves it Prone or Blinded, such as Grease, lets the next net land with no roll.
- Dockworkers caught on the quay run when a hero tells them to, no roll. Astrid shields the rest.
- If it takes to a roof, a hero reaches it by the crane or a stack of crates, Athletics DC 10. Arrows and spells reach it there. A net thrown up from the quay at a drake on a roof is Athletics DC 15.
- The hold of the *Star of Faelendar* holds the broken cage, straw and crates of elven silk and wine, and nothing worth stealing.

**Pace.** Three rounds at most. Astrid's arrows and nets count like the heroes'. If the drake is not held or beaten down by the end of the third round, it tears free, beats up over the roofs and flies north toward the Valkarr Forest. That counts as driven off.

**Astrid mid-fight.** Asked anything that is not about the drake, she says "Questions after." and answers nothing until the next scene.

Record `drake.outcome` as `captured` if secured, `dead` if killed, or `free` if it escapes or is released. If the white thorn breaks, its Death Ward holds Astrid at 1 hit point once; she pulls back cautiously behind the dockside crates while Petra tends her, and takes no more offensive actions unless pressed. She has no plot-armor immunity beyond that single Death Ward — if brought to 0 hit points after the ward breaks, her death stands and later scenes adapt.

### The Reveal

During the fight, characters with a **DC 15 Perception** notice the Drake's cage on the ship was not broken from the inside—the hinges look melted or corroded, suggesting intentional sabotage. The drake carries no enchantment or compulsion, and its chains are plain harbor iron.

**Speak with Animals.** Under *Speak with Animals* (or spoken Draconic), the Forest Drake hisses in furious, panicked bursts: *"Sour fire burned my bars in the dark! A hooded two-legs broke the lock and left me screaming! Clear the quay and I fly home to the green canopy!"* Calling the dockworkers back and meeting its challenge with a Persuasion or Animal Handling check (DC 15) persuades the drake to leap for the roofs and wing north toward the Valkarr Forest without further fighting.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Work with Lady Astrid to herd or calm the frightened Forest Drake with raw dockside fish, Animal Handling (DC 15, or DC 12 under *Speak with Animals*), or a controlled flare of light to drive it safely back toward the timber yard without slaying it. **Sneak / Avoid Fight:** Flank around the stacked barrels (Stealth DC 13) to drop a cargo net or slam the alley gate shut before the drake reaches the Lower Districts. **Fight:** Battle the drake beside Astrid until it is subdued or driven off.

**What the dockworkers saw.** Nobody near the hold. They heard a hiss and a crack below, and then the doors blew out. A hero may drag a fallen friend clear at half pace.

## Transitions

- To [[encounter:the-aftermath]] once the Forest Drake is subdued or driven off, or the third round ends.