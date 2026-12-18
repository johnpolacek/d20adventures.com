---
moduleOrder: 37
sceneTitle: "Murder in the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Listen to Thaddeus Blackthorn’s speech and see what he unveils."
id: "the-speech"
type: "encounter"
title: "The Speech"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "bright"
roundBudget: 1
hotspots:
  - id: "stage"
    kind: "place"
    label: "Thaddeus's Stage"
    prompt: "Watch Lord Thaddeus Blackthorn address the ballroom from the raised stage"
    note: "Thaddeus speaks triumphantly on the dais while Eamon stands close by; pushing onto the stage draws household guards."
    at: [0.0, -19.8]
    radius: 2.2
    height: 2.8
  - id: "cage"
    kind: "prop"
    label: "Caged Forest Drake"
    prompt: "Study the iron-caged Forest Drake unveiled behind the red curtain"
    note: "Locked and watched by Blackthorn household guards (or an intricate illusion woven by Eamon if the drake was lost or slain at the docks)."
    at: [-3.4, -20.6]
    radius: 2.0
    height: 3.2
  - id: "balconyDoor"
    kind: "place"
    label: "Balcony Curtains"
    prompt: "Edge toward the east balcony doors and curtains to watch the rafters and exits"
    note: "Stealth DC 13 lets a watchful hero position near the east terrace doors as applause swells across the hall."
    at: [8.0, -8.0]
    radius: 1.8
    height: 2.4
  - id: "entrance"
    kind: "place"
    label: "Grand Ballroom Doors"
    prompt: "Watch Seraphina Valtor slip quietly out through the guarded ballroom doors"
    note: "Household guards hold the doors while Thaddeus speaks; Seraphina slips out once as the curtain draws back."
    at: [0.0, 6.6]
    radius: 2.0
    height: 2.4
npcs:
  - id: "thaddeus-blackthorn"
    side: "none"
    behavior: "Proud and triumphant on the stage. Gives his speech and unveils the Forest Drake, basking in the crowd's awe. Astrid is his sister and their parents are long dead."
    limits:
      - "Admits nothing about the Key, the crate, Mikhail Antonov or his house's past."
  - id: "eamon"
    side: "none"
    behavior: "Stands near the stage with the Blackthorn household. If the Forest Drake was lost or killed, conjures a lifelike illusion of it when the curtain draws back."
  - id: "seraphina-valtor"
    side: "none"
    silent: true
    behavior: "Stands at the back of the crowd and does not applaud. Slips out through the side doors once, as the curtain draws back."
    limits:
      - "Once gone through the side doors, takes no turn and is not seen again."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726779752897"
---

## Intro

In the grand ballroom, the guests wait eagerly.

{actor: thaddeus-blackthorn, gesture: halt} Thaddeus Blackthorn stands on the stage and raises his hand. The room falls silent.

{speaker: thaddeus-blackthorn, delivery: booming with practiced ease} Ladies and gentlemen. We stand on the brink of greatness. A new era of prosperity awaits those bold enough to embrace it. Those who align themselves with the Blackthorns and the Margrave will find opportunity and wealth.

{actor: seraphina-valtor} At the back of the crowd, Seraphina Valtor alone does not applaud.

{speaker: thaddeus-blackthorn} But those who cling to outdated traditions will be left behind. The future belongs to those who dare to seize it.

{actor: thaddeus-blackthorn, gesture: present} Thaddeus gestures, and a curtain is drawn back to reveal a caged Forest Drake, its green scales shimmering.

{speaker: thaddeus-blackthorn, delivery: announcing} Behold, a symbol of the new alliances we've forged with the elves of the Valkarr Forest. Together, we will unlock the ancient secrets of the wilds and bring forth untold riches and power!

The crowd gasps.

## GM Notes

Seraphina leaves the ballroom by the side doors once, when the curtain draws back. Narration shows her leaving one time only. She is gone before the blade falls, and no one sees where she went. A hero who follows her loses her in the crowded corridor. She says nothing about the Covenant.

The drake's cage is locked and watched by household guards. The drake is calm and well fed, and it cannot be freed or let loose during the speech. If a hero publicly challenges Thaddeus on how the drake was obtained or which elves of the Valkarr approved caging it, he smiles smoothly over the crowd, calls it *"a gift sealed between trade partners, not a matter for the floor,"* names no individual elf or Circle, and moves on with his toast.

If the Forest Drake is unavailable, the half-elf Eamon steps forward, his hands weaving intricate patterns in the air. A moment later, an illusion of the Forest Drake takes form—so realistic it almost seems to breathe.

**No warning lands.** No one in the crowd is seen moving on Thaddeus before the blade falls. A hero who shouts a warning or pushes toward the stage is lost in the applause and the press of guests, and does not reach him in time. Heroes the house guard caught are held at the edge of the crowd. While the master speaks, guards at every door turn guests back, and no hero leaves the ballroom except to follow Seraphina, as above.

**One round.** The heroes have one round to watch the speech and the drake. At the end of it, as the applause peaks, the blade falls.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Stay in the crowd and whisper warnings to Eamon or Seraphina (Persuasion or Insight DC 13) as Thaddeus makes his grand reveal—no combat is required here before the shock unfolds. **Sneak / Avoid Fight:** Edge toward the balcony curtains (Stealth DC 13) to watch the rafters and exits as applause peaks. **Fight:** Lunging onto the dais disrupts the speech early and draws manor guards before the assassin strikes.

## Transitions

- To [[encounter:death-to-the-murderer]] at the end of the first round, as the applause for the drake peaks.
