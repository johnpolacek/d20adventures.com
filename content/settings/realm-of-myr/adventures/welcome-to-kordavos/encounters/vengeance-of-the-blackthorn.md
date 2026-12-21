---
moduleOrder: 48
sceneTitle: "Aftermath"
sectionTitle: "The Covenant of The Cowl"
id: "vengeance-of-the-blackthorn"
type: "encounter"
title: "Vengeance of the Blackthorn"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "grand-square"
landmark: "kordavos/grand-square"
lighting: "sunlight"
onEnter:
  setFlags:
    kordavos.ending: "vengeance-of-the-blackthorn"
variants:
  - when: { alive: "astrid-blackthorn" }
    intro: |
      Three days later, beside her brother's coffin, Lady Astrid names the Covenant traitors. The Key of Ilmarin hangs at her throat. The new head of House Blackthorn wants envoys to win the Margrave's support.
  - when: { dead: "astrid-blackthorn" }
    intro: |
      Two coffins lie beneath the black banners. The surviving Blackthorn captains keep the Key under guard and seek the Margrave's support.
  - when:
      not:
        flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "If the Oath Stone arrived by river, House Blackthorn keeps it sealed inside its fortified river counting house under loyalist watch."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725044853455"
---

## Intro

The treasury wards close under Blackthorn guard. The governor pays the watch, sets curfews in the Lower Districts and sends soldiers into the Valtor chapels. Seraphina vanishes.

Outside the Dragonbone, Elara reads the watch account twice. Her brother put the knife in Thaddeus. She looks up at Bram. “Who will answer for my father?”

## GM Notes

This ends Welcome to Kordavos. Keep the royal archives sealed. Only survivors can ride north.
