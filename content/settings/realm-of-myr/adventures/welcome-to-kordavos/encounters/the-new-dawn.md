---
moduleOrder: 47
sceneTitle: "Aftermath"
sectionTitle: "The Covenant of The Cowl"
id: "the-new-dawn"
type: "encounter"
title: "The New Dawn"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "grand-square"
landmark: "kordavos/grand-square"
lighting: "sunlight"
onEnter:
  setFlags:
    kordavos.ending: "the-new-dawn"
variants:
  - when: { alive: "joran-antonov" }
    intro: |
      Joran raises the Key from the Blackthorn balcony. “Kordavos is free.” Seraphina stands at his shoulder.

      In the square Elara watches the crowd cheer the man who killed Thaddeus. “He used to make me read his letters before he sent them. He worried about hurting people's feelings.”
  - when: { dead: "joran-antonov" }
    intro: |
      Seraphina raises the Key alone. Below the balcony Elara hears her brother hailed as a martyr and learns how he took his revenge. She goes home before the cheering stops.
  - when:
      not:
        flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "If the Oath Stone arrived by river, it remains behind the locked doors of the loyalist river counting houses that still hold the lower quay."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726361535587"
---

## Intro

At first light the Imperial paymaster finds the treasury open. Every watchman has his wages, down to the last copper. On the gate towers the old banners of Valkara are already flying.

The governor has lost the gates. Loyalists still hold the river counting houses. The old clans' council needs envoys to ride north before Margrave Aeron Davos marches on the city.

## GM Notes

This ends Welcome to Kordavos. Keep the royal archives sealed. Only survivors can ride north.
