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
  # They hid aboard the tug all the way in.
  - when:
      flag: "cargo.allAboard"
    opening: |
      {place: ships} Kordavos's pale sea walls rise out of the morning mist. The tug noses in toward Blackthorn's own quay, where men stand waiting for the crate.

      {place: quay} Before a line is thrown, the stowaways are over the far rail and into a passing barge, unmarked and bleached by salt. The ferryman asks no name. He sets them down at the eastern timber pier, inside the walls, with no gate toll and no names written in the Watch book.

      Faint across the water carries the fiddle music of the Harvest Festival.
  # They sailed the captured tug in, and were told who waits for it.
  - when:
      flag: "cargo.sailedIn"
    opening: |
      {place: ships} Kordavos’s pale sea walls rise out of the morning mist. The tug rides the current in under its black-tree pennant, and armed men on Blackthorn’s quay look for Silas at the tiller.

      {place: quay} They find strangers there, and a shout goes up. The heroes go over the far rail and into a passing barge, unmarked and bleached by salt. The ferryman asks no name. He sets them down at the eastern timber pier, inside the walls, with no gate toll and no names written in the Watch book.

      Faint across the water carries the fiddle music of the Harvest Festival.
  - when:
      all:
        - flag: "cargo.sailedIn"
        - flag: "oathStone.reachedKordavos"
    intro: "Across the harbor, Blackthorn’s men have their boat back, and the crate with it."
  - when:
      all:
        - flag: "oathStone.reachedKordavos"
        - notFlag: "cargo.allAboard"
        - notFlag: "cargo.sailedIn"
    intro: "Somewhere ahead in the harbor haze, Blackthorn's tug has already made port."
lands:
  unseen: "Where the tug ties up in the harbor, {hero} slips over the rail before the Blackthorn men come aboard, and finds the others as their barge comes in at the Eastern Quay."
  seen: "Where the tug ties up in the harbor, a shout goes up as {hero} goes over the rail. {hero} loses the Blackthorn men among the stacked cargo, and finds the others as their barge comes in at the Eastern Quay."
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

The party chose to slip down the Mordava riverbank and enter Kordavos quietly by unmarked river barge, rode in hidden aboard the tug (`cargo.allAboard`), or sailed the captured tug in themselves (`cargo.sailedIn`) and left it to Blackthorn's men, instead of walking the Marquis Road to the South Gate checkpoint (`road.approach = "river-bank"`). Continuing into Welcome to Kordavos opens on The Eastern Quay.
