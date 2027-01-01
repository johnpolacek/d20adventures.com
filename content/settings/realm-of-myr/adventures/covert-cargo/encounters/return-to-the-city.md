---
moduleOrder: 8
sceneTitle: "The Marquis Road"
sectionTitle: "Section One"
id: "return-to-the-city"
type: "encounter"
level: 2
title: "Joining the Marquis Road"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "marquis-road"
landmark: "valkarr-woods/marquis-road"
lighting: "sunlight"
variants:
  - when:
      flag: { id: "oathStone.custody", equals: "taken-upriver" }
    intro: "Far upstream beneath the willows, the captured tug lies tucked out of sight with the Oath Stone aboard."
  - when:
      flag: { id: "oathStone.custody", equals: "hidden-sunk" }
    intro: "Beneath the dark current of the Mordava, the Oath Stone rests hidden in the silt where no Blackthorn crew will find it easily."
  - when:
      flag: { id: "oathStone.custody", equals: "returned-wollandora" }
    intro: "With the Oath Stone turned back toward Wollandora's keeping, House Blackthorn will wait in vain at Warehouse 14."
  - when:
      flag: { id: "oathStone.custody", equals: "left-at-pier" }
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: { id: "oathStone.reachedKordavos", equals: false }
        - notFlag: "oathStone.custody"
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      flag: "oathStone.reachedKordavos"
    intro: "Far below, a wake runs along the reeds. The tug has the current with it."
lands:
  unseen: "Where the tug ties up in the harbor, {hero} slips over the rail before the Blackthorn men come aboard, and finds the others as they come in by the South Gate."
  seen: "Where the tug ties up in the harbor, a shout goes up as {hero} goes over the rail. {hero} loses the Blackthorn men among the stacked cargo, and finds the others as they come in by the South Gate."
onEnter:
  setFlags:
    cargo.path: "kordavos-road"
    road.approach: "south-gate"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/return-to-the-city/280cc3ba-f72d-4e91-b839-8cec3778791b.png?t=1749677694632"
---

## Intro

Morning light breaks over the Valkarr woods as the companions leave the hidden pier behind and climb the ridge trail out of the trees.

{place: roadAhead} Ahead, the treeline opens onto the Marquis Road, already busy with wagons, pilgrims, and travelers bound for Kordavos and the Harvest Festival.

Three miles to the west, Kordavos's watchtowers rise above the river mist. Joining the festival crowd streaming toward the South Gate, they walk openly toward the city — ready to sign the Watch ledger and see who waits behind House Blackthorn's doors.
