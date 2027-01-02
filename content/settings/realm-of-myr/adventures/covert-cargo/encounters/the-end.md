---
moduleOrder: 9
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
id: "the-end"
type: "encounter"
level: 2
title: "Into the Valkarr Wilds"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
lighting: "sunlight"
variants:
  - when:
      flag: { id: "oathStone.custody", equals: "taken-upriver" }
    intro: "Upstream, the riverboat lies under overhanging willows with the sealed crate aboard. Its mast stands a little higher than the leaves."
  - when:
      flag: { id: "oathStone.custody", equals: "hidden-sunk" }
    intro: "The river has the sealed crate now. It is not deep there, and the mud has already begun to settle."
  - when:
      flag: { id: "oathStone.custody", equals: "hidden-ashore" }
    intro: "Back among the trees the sealed crate lies under cut bracken. The marks where it was dragged still show in the soft bank."
  - when:
      flag: { id: "oathStone.custody", equals: "left-at-pier" }
    intro: "The boat remains tied to the hidden pier behind them. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: { id: "oathStone.reachedKordavos", equals: false }
        - notFlag: "oathStone.custody"
    intro: "The boat remains tied to the hidden pier behind them. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      flag: "oathStone.reachedKordavos"
    intro: "Far below, a wake runs along the reeds. The tug has the current with it, while they leave the city and its conspiracies behind."
lands:
  unseen: "Where the tug ties up in the harbor, {hero} slips over the rail before the Blackthorn men come aboard, alone in Kordavos."
  seen: "Where the tug ties up in the harbor, a shout goes up as {hero} goes over the rail. The river watch hauls {hero} out of the water and into irons, for entering the city without leave."
onEnter:
  setFlags:
    cargo.path: "woods-hiding"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-end/68166163-ba2c-4387-bfb6-a98343c6c9d7.png?t=1749678027089"
---

## Intro

Dawn lifts the mist off the Mordava as they turn their backs on the Marquis Road and Kordavos.

Beneath the tall pines and river willows of the Valkarr woods, their tracks vanish into the moss — free to keep their own counsel and answer to no house in the city.
