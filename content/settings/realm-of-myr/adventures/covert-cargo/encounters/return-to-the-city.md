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
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: { id: "crate.reachedKordavos", equals: false }
        - notFlag: "crate.custody"
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: "crate.reachedKordavos"
        - notFlag: "cargo.waited"
    intro: "Far below, a wake runs along the reeds. The tug has the current with it."
leaves:
  - by: "road"
lands:
  leaves: "boat"
  unseen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. It ties up at the quiet end of the quay. While its crew goes for help with the crate, {hero} slips over the rail and in among the stacked cargo. From there {hero} sees where it goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
  seen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. At the quiet end of the quay a shout goes up as {hero} goes over the rail. {hero} loses the Blackthorn men among the stacked cargo. Looking back from the far end, {hero} sees where the crate goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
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
