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
      flag: { id: "oathStone.reachedKordavos", equals: false }
    intro: "The boat is still tied to the pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      flag: "oathStone.reachedKordavos"
    intro: "Far below, a wake runs along the reeds. The tug has the current with it."
  - when:
      flag: "cargo.path"
    intro: "The story continues in The Road to Kordavos."
onEnter:
  setFlags:
    cargo.path: "kordavos-road"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/return-to-the-city/280cc3ba-f72d-4e91-b839-8cec3778791b.png?t=1749677694632"
---

## Intro

Morning light breaks over the Valkarr woods as the three leave the hidden pier behind and climb the ridge trail out of the trees.

{place: roadAhead} Ahead, the treeline opens onto the Marquis Road, already busy with wagons, pilgrims, and travelers bound for Kordavos and the Harvest Festival.

Kordavos's stone walls rise high and impenetrable above the river. The only way in is through the South Gate.

They step out onto the Marquis Road with a clear plan: enter Kordavos through the South Gate among the festival crowds, then make their way to the docks to investigate the Blackthorns and their plans for the shipment.
