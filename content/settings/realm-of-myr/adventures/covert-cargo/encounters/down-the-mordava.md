---
moduleOrder: 11
sceneTitle: "The River Approach"
sectionTitle: "Section One"
id: "down-the-mordava"
type: "encounter"
level: 2
title: "Down the Mordava"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "river-pier"
landmark: "valkarr-woods/bank-trail"
lighting: "sunlight"
variants:
  - when:
      flag: { id: "crate.custody", equals: "hidden-sunk" }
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
  # They hid aboard the tug all the way in.
  - when:
      flag: "cargo.allAboard"
    opening: |
      {place: ships} Kordavos's pale sea walls rise out of the morning mist. The river watch sees the black-tree pennant and waves the tug through the water gate without a look inside.

      {place: quay} It ties up at the quiet end of the quay. While its crew goes for help with the crate, the stowaways slip over the rail and in among the stacked cargo. From there they see where it goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it.

      By the time the quay fills, they are two streets off, in a crowd on its way to the Harvest Festival.
  - when:
      all:
        - flag: "crate.reachedKordavos"
        - notFlag: "cargo.allAboard"
    intro: "Somewhere ahead in the harbor haze, Blackthorn's tug has already made port."
leaves:
  - when: { flag: "cargo.allAboard" }
    by: "boat"
  - by: "river"
lands:
  leaves: "boat"
  unseen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. It ties up at the quiet end of the quay. While its crew goes for help with the crate, {hero} slips over the rail and in among the stacked cargo. From there {hero} sees where it goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
  seen: "{hero} rides on hidden aboard the tug. The river watch sees the black-tree pennant and waves it through the water gate without a look inside. At the quiet end of the quay a shout goes up as {hero} goes over the rail. {hero} loses the Blackthorn men among the stacked cargo. Looking back from the far end, {hero} sees where the crate goes: the sealed crate goes into a shed marked 14, with a tall man with a jagged scar left to guard it."
onEnter:
  setFlags:
    cargo.path: "kordavos-road"
    road.approach: "river-bank"
---

## Intro

{place: ships} Keeping off the Marquis Road, the companions follow the reed-lined Mordava bank trail beneath the willows until Kordavos's pale sea walls rise out of the morning mist.

Where the river widens past the south ramparts into the harbor, an unmarked salt-bleached barge glides alongside the eastern timber pier. The ferryman unships his oar without asking a single name and nods toward the foggy waterfront steps.

{place: quay} Faint across the water carries the fiddle music of the Harvest Festival. The heroes step ashore inside the walls — no gate toll, and no names written in the Watch book.

## GM Notes

The party chose to slip down the Mordava riverbank and enter Kordavos quietly by unmarked river barge, or rode in hidden aboard the tug (`cargo.allAboard`), instead of walking the Marquis Road to the South Gate checkpoint (`road.approach = "river-bank"`). Continuing into Welcome to Kordavos opens on The Eastern Quay.
