---
moduleOrder: 9
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
id: "the-end"
type: "encounter"
level: 2
title: "The End"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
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
    cargo.path: "woods-hiding"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-end/68166163-ba2c-4387-bfb6-a98343c6c9d7.png?t=1749678027089"
---

## Intro

They let the last wagon rattle past and take the narrow deer track into the Valkarr woods.

By the time they circle back toward the Marquis Road, the morning crowds will have covered their tracks.
