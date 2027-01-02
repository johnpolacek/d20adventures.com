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
  # They waited, and left the pier to the eight who came by night.
  - when:
      all:
        - flag: "cargo.waited"
        - flag: "crate.reachedKordavos"
        - flag: "cargo.menGone"
    intro: "The tug has hours on them. Wherever House Blackthorn wanted its crate, it is there by now."
  - when:
      all:
        - flag: "cargo.waited"
        - notFlag: "cargo.menGone"
        - notFlag: "cargo.menBeaten"
        - notFlag: "cargo.allAboard"
    intro: "Behind them the lanterns were still moving on the pier when the trees closed in. House Blackthorn has found its crate."
  - when:
      all:
        - flag: "cargo.menBeaten"
        - notFlag: "cargo.menGone"
    intro: "Nobody came back for the eight in the night. Somebody will, once they are missed."
  - when:
      all:
        - flag: "cargo.menGone"
        - flag: { id: "crate.custody", equals: "hidden-sunk" }
    intro: "The river could not keep the sealed crate. House Blackthorn has it again."
  - when:
      all:
        - flag: { id: "crate.custody", equals: "hidden-sunk" }
        - any:
            - notFlag: "cargo.waited"
            - flag: "cargo.menBeaten"
    intro: "The river has the sealed crate now. It is not deep there, and the mud has already begun to settle."
  - when:
      flag: { id: "crate.custody", equals: "hidden-ashore" }
    intro: "Back among the trees the sealed crate lies under cut bracken. The marks where it was dragged still show in the soft bank."
  - when:
      all:
        - flag: "cargo.aground"
        - flag: { id: "crate.custody", equals: "left-at-pier" }
    intro: "The boat lies fast in the mud by the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - notFlag: "cargo.aground"
        - flag: { id: "crate.custody", equals: "left-at-pier" }
    intro: "The boat remains tied to the hidden pier behind them. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: { id: "crate.reachedKordavos", equals: false }
        - notFlag: "crate.custody"
    intro: "The boat remains tied to the hidden pier behind them. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: "crate.reachedKordavos"
        - notFlag: "cargo.waited"
    intro: "Far below, a wake runs along the reeds. The tug has the current with it, while they leave the city and its conspiracies behind."
leaves:
  - by: "woods"
lands:
  leaves: "boat"
  unseen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. It ties up at the quiet end of the quay. While its crew goes for help with the crate, {hero} slips over the rail and in among the stacked cargo. From there {hero} sees where it goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
  seen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. At the quiet end of the quay a shout goes up as {hero} goes over the rail. {hero} loses the Blackthorn men among the stacked cargo. Looking back from the far end, {hero} sees where the crate goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
onEnter:
  setFlags:
    cargo.path: "woods-hiding"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-end/68166163-ba2c-4387-bfb6-a98343c6c9d7.png?t=1749678027089"
---

## Intro

Dawn lifts the mist off the Mordava as they turn their backs on the Marquis Road and Kordavos.

Beneath the tall pines and river willows of the Valkarr woods, their tracks vanish into the moss — free to keep their own counsel and answer to no house in the city.
