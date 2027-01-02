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
  # They stayed to see who came for it. Until Nightfall at the Pier is a scene of its own, the game tells it.
  - when:
      all:
        - flag: "cargo.waited"
        - flag: "crate.reachedKordavos"
    opening: |
      Nobody comes all day. At nightfall lanterns show on the trail, and the heroes lie still in the dark under the trees. Eight men in Blackthorn colors walk out onto the pier, too many to fight. They find the crate, curse its weight, and by midnight they have it away down the river aboard the tug. One of them says it must be in Warehouse 14 before sunrise.

      {place: roadAhead} In the morning the heroes climb the ridge trail out of the trees. The Marquis Road is already busy with wagons, pilgrims, and travelers bound for Kordavos and the Harvest Festival.

      Three miles to the west, Kordavos's watchtowers rise above the river mist. The crate is there before them.
  - when:
      all:
        - flag: "cargo.waited"
        - flag: { id: "crate.reachedKordavos", equals: false }
    opening: |
      Nobody comes all day. At nightfall lanterns show on the trail, and the heroes lie still in the dark under the trees. Eight men in Blackthorn colors walk out onto the pier, too many to fight. One of them feels about in the shallows with a boat hook until it knocks on wood. Half of them stay to stand guard. The rest go back for chains and a winch, and one says Warehouse 14 will have its crate a day late.

      {place: roadAhead} In the morning the heroes climb the ridge trail out of the trees. The Marquis Road is already busy with wagons, pilgrims, and travelers bound for Kordavos and the Harvest Festival.

      Three miles to the west, Kordavos's watchtowers rise above the river mist.
  - when:
      all:
        - flag: { id: "crate.custody", equals: "hidden-sunk" }
        - notFlag: "cargo.waited"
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
