---
moduleOrder: 50
sceneTitle: "Aftermath"
sectionTitle: "The Covenant of The Cowl"
id: "the-fugitives"
type: "encounter"
title: "The Fugitives"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-quay"
landmark: "kordavos/river-pier"
lighting: "dim"
onEnter:
  setFlags:
    kordavos.ending: "the-fugitives"
  factions:
    house-blackthorn: -50
    house-valtor: -50
    city-watch: -50
loot:
  - on: enter
    recipientFlag: "ilmarin.bearer"
    packEntry:
      id: "key-of-ilmarin"
      kind: "custom"
      name: "Key of Ilmarin"
      description: "Touch any door, lock or ward and will it open or sealed. Any bearer can use this unique Key without attunement or charges. Witnesses may spread word."
variants:
  - when:
      all:
        - alive: "silverhand"
        - flag: { id: "silverhand.deal", equals: "allied" }
    intro: |
      Silverhand himself unties a barge. “I said my people would find you.” He grins. “You owe me one.” The current takes you clear of the quay before the watch arrives.
  - when:
      all:
        - alive: "silverhand"
        - not: { flag: { id: "silverhand.deal", equals: "allied" } }
    intro: |
      Silverhand holds the gangplank until the last possible moment. “Lady Yvanna says you're worth more alive. She'll collect the favor herself.” He hauls you aboard and pushes off as the watch reaches the pier.
  - when: { dead: "silverhand" }
    intro: |
      One of Lady Yvanna's Raskov river-captains holds the barge gangplank with a cold grin. “Kazimir won't be collecting tonight, so Lady Yvanna sends her own regards — and a reminder that you owe House Raskov your skins. Get aboard before the watch reaches the pier.”
  - when:
      not:
        flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "If the Oath Stone arrived by river, it remains sealed inside House Blackthorn's fortified river counting house along the lower quay."
---

## Intro

The Key turns against a rusted postern with no keyhole. The gate swings open onto the eastern quay. Behind the last of the company it seals again. A sword hilt pounds uselessly on the other side.

Blackthorn riders blame the company for the murder. The Covenant wants its Key back. The governor's warrants reach the quays before dawn.

At the Dragonbone, Elara hears who really held the knife. She pushes the warrant back across the bar. “That's my brother's crime.”

A Raskov barge is about to leave for the north bank. Beyond the governor's reach, the Margrave might grant sanctuary.

## GM Notes

The barge takes the survivors upriver with the Key. Neither house nor the Church has it. This ends Welcome to Kordavos.
