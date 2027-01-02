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
      flag: { id: "oathStone.custody", equals: "taken-upriver" }
    intro: "Far upstream the captured tug lies under the willows with the sealed crate aboard. Its mast stands a little higher than the leaves."
  - when:
      flag: { id: "oathStone.custody", equals: "hidden-sunk" }
    intro: "The river has the sealed crate now. It is not deep there, and the mud has already begun to settle."
  - when:
      flag: { id: "oathStone.custody", equals: "hidden-ashore" }
    intro: "Back among the trees the sealed crate lies under cut bracken. The marks where it was dragged still show in the soft bank."
  - when:
      flag: { id: "oathStone.custody", equals: "left-at-pier" }
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  - when:
      all:
        - flag: { id: "oathStone.reachedKordavos", equals: false }
        - notFlag: "oathStone.custody"
    intro: "The boat is still tied to the hidden pier. Someone will have to tell the Blackthorns why their shipment never came."
  # They hid aboard the tug all the way in.
  - when:
      flag: "cargo.allAboard"
    opening: |
      {place: ships} Kordavos's pale sea walls rise out of the morning mist. The tug noses in toward Blackthorn's own quay, where men stand waiting for the crate.

      {place: quay} Before a line is thrown, the stowaways are over the far rail and into a passing barge, unmarked and bleached by salt. The ferryman asks no name. He sets them down at the eastern timber pier, inside the walls, with no gate toll and no names written in the Watch book.

      Faint across the water carries the fiddle music of the Harvest Festival.
  # Nobody brought the loose tug in. Some may be aboard and some ashore, so it reads true for both.
  - when:
      flag: "cargo.driftedIn"
    opening: |
      {place: ships} Kordavos’s pale sea walls rise out of the morning mist. The tug comes down on them with nobody at the tiller, and a boat of the river watch puts out to meet it.

      {place: quay} An unmarked barge, bleached by salt, gets there first. The ferryman takes the heroes off, from the deck or from the bank, and asks no name. He sets them down at the eastern timber pier, inside the walls, with no names written in the Watch book.

      Across the harbor the watch tows the tug to Blackthorn’s quay, with the sealed crate still aboard.
  # They sailed the captured tug in, and were told what comes of it. True with the pennant flying or struck.
  - when:
      flag: "cargo.sailedIn"
    opening: |
      {place: ships} Kordavos’s pale sea walls rise out of the morning mist. At the water gate the river watch takes one long look at the tug, and lets the chain down for it.

      {place: quay} Dock guards stand ready where it ties up. They know every man who works this boat for House Blackthorn, and not one of them is aboard. The guards come aboard and arrest the heroes as thieves. Those who go over the rail are hauled out with boat hooks, for entering the city by water without leave.

      Fiddle music from the Harvest Festival carries over the harbor. The heroes are led away from it, in irons.
  - when:
      all:
        - flag: "cargo.sailedIn"
        - flag: "oathStone.reachedKordavos"
    intro: "Behind them the sealed crate goes up the quay on a cart. Nobody writes it down."
  - when:
      all:
        - flag: "oathStone.reachedKordavos"
        - notFlag: "cargo.allAboard"
        - notFlag: "cargo.driftedIn"
        - notFlag: "cargo.sailedIn"
    intro: "Somewhere ahead in the harbor haze, Blackthorn's tug has already made port."
lands:
  unseen: "Where the tug ties up in the harbor, {hero} slips over the rail before the Blackthorn men come aboard, and finds the others as their barge comes in at the Eastern Quay."
  seen: "Where the tug ties up in the harbor, a shout goes up as {hero} goes over the rail. The river watch hauls {hero} out of the water and into irons, for entering the city without leave."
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

The party chose to slip down the Mordava riverbank and enter Kordavos quietly by unmarked river barge, rode in hidden aboard the tug (`cargo.allAboard`), let the loose tug drift down with a hero aboard (`cargo.driftedIn`), or sailed the captured tug in themselves and were arrested for stealing it (`cargo.sailedIn`), instead of walking the Marquis Road to the South Gate checkpoint (`road.approach = "river-bank"`). Continuing into Welcome to Kordavos opens on The Eastern Quay.
