---
moduleOrder: 7
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Open the abandoned crate and decide what to do with what lies inside."
id: "the-crate"
type: "encounter"
title: "The Crate"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
roundBudget: 4
onEnter:
  setFlags:
    cargo.outcome: "held-boat"
    oathStone.reachedKordavos: false
locks:
  - id: "crate-iron-lock"
    label: "Iron-Banded Crate Padlock"
    hotspotId: "crate"
    dc: 15
    forceDc: 15
    note: "A heavy iron padlock securing the chains around the Oath Stone crate; opens to Thieves' Tools DC 15 or Athletics DC 15."
secrets:
  - id: "crate-shipping-tally"
    label: "Blackthorn Shipping Tally Under the Wax Seal"
    revealsFlag: "cargo.tally"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "smuggler-silver-cache"
        copper: 1000
    summary: "Wedged beneath the wax seal is a folded Blackthorn shipping tally ('Warehouse 14, Kordavos Quay — Account of T.B. Do not open') and a tucked pouch of 10 gp in Blackthorn silver."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-crate/a3a863a9-dca9-48da-b3fe-e8c4ad90af3a.png?t=1749674703995"
hotspots:
  - id: "crate"
    kind: "prop"
    label: "Iron-Chained Crate"
    prompt: "Inspect the iron-banded crate, its heavy padlock, and the black wax seal"
    note: "Bound in heavy iron chains with a padlock (Thieves' Tools DC 15 or Athletics DC 15); hides a Blackthorn shipping tally beneath the wax seal and holds the 500-pound Valkaran oath stone."
    at: [5.2, -1.3]
    radius: 1.4
    height: 1.3
  - id: "helm"
    kind: "prop"
    label: "Cabin Lockers & Helm"
    prompt: "Search the shadowed cabin lockers and boat gear around the helm"
    note: "Coiled rope, crowbars, and deck gear useful for prying at the crate's timbers or checking for smugglers' papers."
    at: [6.2, 1.15]
    radius: 1.3
    height: 1.5
  - id: "cabinDoor"
    kind: "exit"
    label: "Up to the Marquis Road"
    prompt: "Leave the riverboat and head up through the woods to join the Marquis Road toward Kordavos"
    note: "Steps off the tug and pier onto the wooded trail west toward the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [4.5, 3.35]
    radius: 0.72
    height: 2.1
  - id: "woods"
    kind: "exit"
    label: "Hide in the Valkarr Woods"
    prompt: "Leave the boat and slip into the woods away from the road"
    to: "the-end"
    at: [5.95, 3.35]
    radius: 0.72
    height: 2.1
---

## Intro

{place: crate} The mysterious crate sits before them.

## GM Notes

The crate is bound in heavy iron chains secured by an iron padlock (Thieves' Tools DC 15 to pick, or Athletics DC 15 to force). Searching Silas's or Reinhard's bodies turns up only their weapons, a few silver coins, and a Blackthorn dock pass for Warehouse 14 — **neither carries a key** to the padlock, which was locked before loading. Once the padlock is picked or forced open, the chains fall away and the lid lifts off — or they can pry it open with equipment lying around the ship. Inside is the large heavy sitting stone. It cannot easily be moved as it weighs about 500 pounds. Though it is a powerful artifact for binding oaths, it is of no immediate use to Lyra or Poppen. Thalbern knows a Valkaran relic when he sees one: this is what Wollandora described, and it is far too heavy for the three of them to carry off. Any hero who has not yet met the others meets them here, as strangers with no names until they give them. Continue with this encounter until they have resolved what they wish to do, or close it cleanly at the end of the fourth round as daylight rises over the river and passing boatmen force them off the pier.

If the watchers struck a deal, the lock tests it. Did the bowman ask the thief to leave the crate alone? Did the thief bargain for a cut? Bring back their actual words to those who heard them. Leave it to the heroes to hold each other to those terms or offer new ones. The lock and anything hidden on the crate still need to be dealt with.

It is just before dawn, and the light is coming up over the river, not going. Kordavos lies three miles west behind high, impenetrable stone walls — the only way into the city is to climb through the woods to join the Marquis Road and enter through the South Gate among the Harvest Festival crowds, then make their way to the docks to investigate the Blackthorns (or fetch help and a cart). The stone stays where it is, whatever they plan for it: once any of them sets out for the Marquis Road or Kordavos, for help, a cart or the Blackthorns, the scene is done.

**Secret.** A hero who examines the crate's iron bands and chains closely (Investigation DC 14) discovers a folded Blackthorn shipping tally wedged beneath the wax seal: *"Warehouse 14, Kordavos Quay — Account of T.B. Do not open."* Examining the carved stone seat itself (History or Arcana DC 15) reveals six shallow circular hollows cut into its base, sized for heavy clan signet seals.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the roosting river heron or bank rats near the pilings, they chatter that *"the quiet pale man"* tucked a folded paper slip and clinking silver beneath the crate's black wax seal before chaining it down — pointing straight to the hidden shipping tally — and add that another strange vessel with *"pale carved timber"* docked at Kordavos's west piers last tide.

**Speak with Dead.** If Silas or Reinhard lies dead aboard from the fight and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers: Silas names *"Warehouse 14 on Kordavos quay"* and *"House Blackthorn"*; Reinhard confirms *"Silas carried the Lady's orders — no loose ends."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Debate openly with the other heroes on deck whether to haul the Valkaran relic back to Kordavos or hide it upriver. **Sneak:** Slip ashore quietly with the crate's clue or search the shadowed cabin lockers (Stealth DC 12) before any patrol arrives. **Fight:** Silas and Reinhard are already dealt with; wrecking the heavy iron-bound crate with weapons damages nothing inside and only risks alerting river traffic.

## Transitions

- To [[encounter:return-to-the-city]] when they decide to head for Kordavos, join the Marquis Road, enter through the South Gate, or any of them sets out for the city, or the fourth round ends with daylight rising over the river and no one willing to linger by the bodies.
- To [[encounter:the-end]] when they abandon the pursuit, go into hiding or part ways.
