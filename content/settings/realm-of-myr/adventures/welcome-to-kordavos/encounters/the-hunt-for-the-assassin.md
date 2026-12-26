---
moduleOrder: 40
sceneTitle: "Into the Underground"
sectionTitle: "The Covenant of The Cowl"
objective: "Follow the assassin’s trail down the stairs beneath the grate."
id: "the-hunt-for-the-assassin"
type: "encounter"
level: 5
title: "The Hunt for the Assassin"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "drain-grate"
landmark: "kordavos/drain-grate"
mode: "exploration"
lighting: "dim"
factionEffects: ["house-blackthorn"]
hotspots:
  - id: "garden"
    kind: "prop"
    label: "Poison-Stained Glove"
    prompt: "Inspect the assassin's discarded glove glowing faintly green along the garden trail"
    note: "Traces the Covenant assassin's flight straight toward the ivy-choked drainage grate."
    at: [18.0, 0.0]
    radius: 2.0
    height: 1.5
  - id: "grate"
    kind: "exit"
    label: "Unsealed Drainage Grate"
    prompt: "Descend the hidden stone staircase beneath the unsealed grate into the catacombs"
    note: "Eamon breaks the arcane ward; Astrid hands out greater Potions of Healing as the hunt descends."
    to: "into-the-catacombs"
    at: [22.4, -9.4]
    radius: 2.0
    height: 2.0
variants:
  - when:
      all:
        - dead: "astrid-blackthorn"
        - flag: "mansion.grateUnsealed"
    intro: |
      The drainage grate already stands open from the party's magic, cool subterranean air spilling into the ivy.

      {actor: eamon} Eamon hurries up with Blackthorn house guards bearing lanterns, stopping short in quiet astonishment at the broken runes.

      {speaker: eamon, delivery: breathless} You broke the ward yourselves — well done. Take these potions from the house stores. The Cowl felt that seal give way; they know we are coming.
    gmNotes: "Astrid is dead, and the party already unsealed or bypassed the garden grate with their own magic in The Chase. Eamon praises their initiative and distributes the greater potions (already granted by the engine on enter); offer 500 gold each from the house only if the party bargains for a reward."
  - when:
      all:
        - alive: "astrid-blackthorn"
        - flag: "mansion.grateUnsealed"
    intro: |
      The drainage grate already stands open from the party's magic, revealing a dark stone stair cut beneath the ivy.

      {actor: astrid-blackthorn} Lady Astrid, now in dark ranger leathers, strides up with Eamon and a handful of lantern-bearing house guards, eyes widening at the unsealed iron.

      {actor: eamon} Eamon kneels briefly by the guttered runes.

      {speaker: eamon, delivery: impressed} You cracked a mortal Valkaran ward on your own. The Cowl felt it break — they know we're coming.

      {speaker: astrid-blackthorn, delivery: low and intense} Good. Less time lost. Take healing from our stores — Thaddeus will not die without vengeance.
    gmNotes: "The party already unsealed or bypassed the garden grate with their own magic in The Chase. Honor their initiative — never re-seal the grate or have Eamon break it a second time."
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Eamon leads the guards, distributes the greater potions (already granted by the engine on enter), and offers the 500 gold reward for the house only if the party bargains."
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Cold fury. Leads the hunt and pushes the party on. Offers 500 gold each and a Blackthorn favor if they bargain."
  - id: "eamon"
    side: "party"
    behavior: "Focused and quiet. Has opened the grate and given his warning. Never repeats it. Leads the party down."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing (greater)"
    each: true
    on: "enter"
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726868134486"
---

## Intro

{actor: astrid-blackthorn} Lady Astrid, now in dark ranger leathers, leads the adventurers across the moonlit courtyard along the assassin's trail. A discarded glove glows faintly green with poison.

A handful of Blackthorn house guards follow with lanterns and drawn swords.

{actor: eamon} At a drainage grate by the ivy-choked wall waits Eamon, the scholar from the Dragonbone Inn, his hands glowing as he studies runes on the grate.

{actor: astrid-blackthorn, target: eamon} Astrid strides forward.

{speaker: astrid-blackthorn, to: eamon, delivery: low and intense} Eamon. The ward. Break it.

{actor: eamon, effect: aura, element: arcane} Eamon begins to unravel the seal.

{actor: astrid-blackthorn} Astrid turns to the adventurers.

{speaker: astrid-blackthorn} This assassin and the Covenant think they can hide behind magic and shadows. But they have murdered my brother, and they have underestimated me. Thaddeus will not die without vengeance.

The grate grinds open.

{speaker: eamon} The Cowl likely felt the seal break. They know we’re coming.

{speaker: astrid-blackthorn} We hunt together.

## GM Notes

Astrid is driven by cold fury. If the players negotiate for a higher reward, she offers at once 500 gold per person, paid when they climb back out, plus a favor from the Blackthorn family in the future. She carries no purse to pay it here. That offer stands whatever a talking roll gives and however rudely it is asked for. A failed roll wins nothing more than it.

**The ledger and pardons.** If a hero shows Thaddeus's ledger or asks pardon for theft, Astrid is cold about it but does not take the book, and signs nothing tonight. She says those accounts wait until her brother's killer is found. As the hunt goes down the stair she hands each hero a greater Potion of Healing from the Blackthorn stores, her reward begun.

**What they know.** Astrid knows no names in the Covenant and does not know who waits below. She says so. Eamon is a wizard as well as a scholar. The Blackthorns hired him to judge Valkaran relics, and he kept his spellcraft quiet at the inn because a mild scholar hears more. He says no more of himself than that.

**The discarded glove.** The assassin's glove is plain black-dyed leather with unmarked stitching and no crest or maker's mark; its fingertips are stained dark green and reek of bitter nightshade poison, showing only that the killer fled straight toward the iron grate.

**Uneasy truce or rival descent.** Never force anti-Blackthorn heroes to behave as Astrid's sworn retainers. If the party distrusts House Blackthorn or refused Astrid's patronage, frame the descent as an uneasy temporary truce or parallel race down the same stair: both sides want to catch Thaddeus's killer and learn what the Covenant is hiding below, even if accounts over the Key remain unsettled.

**The Grate:**
The entrance is a hidden egress point. The mechanism is disguised as a water drain but reveals a well-maintained stone staircase once the magic is dispelled. The stair carries no trap and no other magic; at the bottom lie bare damp flagstones with no fresh footprints or green poison drips and a single narrow tunnel leading forward into `into-the-catacombs`.

The grate is already open. Eamon gave his warning in the opening and does not repeat it. Give the party space to inspect the garden, negotiate terms, or prepare before descending — transition once they head down the stairs rather than forcing them down on an arbitrary clock.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the garden owls or Blackthorn hounds whining by the yew hedge, they report that *"the bitter green poison scent plunged straight down the iron grate"* and add that *"four more hooded scents hurried below before the bell, hauling heavy casks that smell of black powder and pitch"* — warning the party of the explosives waiting in the Powder Chamber.

**Approaches (Talk / Sneak / Fight):** **Talk:** Coordinate with Lady Astrid and Eamon at the iron grate before descending into the catacombs. **Sneak:** Inspect the grate hinges and listen below quietly (Stealth or Perception DC 13) for traps or footsteps before dropping in. **Fight:** No enemies linger by the garden grate; save blades for the catacombs below.

## Transitions

- To [[encounter:into-the-catacombs]] when the party descends the stairs into the darkness.
