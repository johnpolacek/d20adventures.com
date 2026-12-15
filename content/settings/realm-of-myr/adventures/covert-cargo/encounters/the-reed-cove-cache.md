---
moduleOrder: 11
sceneTitle: "Upstream Reed Cove"
sectionTitle: "Section One"
objective: "Search the half-sunken smuggler's boathouse upriver, then choose your road to Kordavos."
id: "the-reed-cove-cache"
type: "encounter"
title: "The Reed Cove Cache"
settingId: "realm-of-myr"
location: "reed-cove-boathouse"
adventureId: "covert-cargo"
lighting: "dim"
npcs:
  - id: "giant-toad"
    behavior: "Lurks half-submerged beside the flooded slipway planks, croaking a low warning. Lunges to swallow or bite anyone who splashes near the iron strongbox; retreats into the deep Mordava channel if reduced below half hit points or appeased with rations."
    initialInitiative: 1
  - id: "giant-frog"
    behavior: "Perches on a listing mooring piling opposite the toad and leaps to flank anyone in the water; dives away and flees downstream if the giant toad retreats or falls."
    initialInitiative: 0
locks:
  - id: "smuggler-strongbox-lock"
    label: "Waterlogged Iron Strongbox"
    dc: 14
    forceDc: 15
    note: "A tarred Blackthorn smuggler's strongbox bolted to a dry rafter shelf; opens to Thieves' Tools DC 14 or Athletics DC 15."
traps:
  - id: "strongbox-poison-needle"
    label: "Strongbox Poisoned Needle Latch"
    hidden: true
    detectDc: 13
    detectSkills: ["investigation", "perception"]
    disarmDc: 14
    disarmTool: "thieves-tools"
    trigger: "tamper"
    springOnFailedDisarm: true
    effect:
      save: "con"
      dc: 13
      damage:
        dice: "1d4"
        type: "poison"
        halfOnSuccess: false
secrets:
  - id: "cove-blackthorn-dispatch"
    label: "Waxed Blackthorn Dispatch Tube"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "cove-silver-cache"
        copper: 1200
      - id: "cove-dispatch"
        pack:
          id: "waxed-harbor-dispatch"
          kind: "custom"
          name: "Waxed Blackthorn Harbor Dispatch"
          description: "A water-sealed parchment slip reading: 'Oath Stone off quiet fork to Shed 14; check Star of Faelendar mooring at low tide — S.'"
          valueCp: 500
    summary: "Tucked inside a false plank under the strongbox shelf are 12 gp in Blackthorn silver and a water-sealed dispatch naming Warehouse 14 and the elven ship The Star of Faelendar."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-crate/a3a863a9-dca9-48da-b3fe-e8c4ad90af3a.png?t=1749674703995"
---

## Intro

A hundred paces upriver from the pier, tall reeds part around the sagging timber ribs of an old smugglers' boathouse. Black river water laps across half-sunken planks, and a tarred iron strongbox sits chained to a dry rafter shelf above the tide line.

Between the pilings, two pairs of bulging amber eyes break the misty surface, followed by a deep, rattling croak.

## GM Notes

This is an optional off-path exploration encounter upstream from the Forest Pier. The heroes may fight, outsmart, or bypass the beasts, claim the smugglers' stash, and head up through the woods to join the Marquis Road toward Kordavos's South Gate (`return-to-the-city`) or slip into the woods (`the-end`). If the riverboat departed, it cannot be caught, and Kordavos's high, impenetrable walls mean entering through the South Gate before making their way to the docks to investigate.

**The Amphibians:**
- The sagging boathouse entrance is an unlatched, warped timber doorway with no lock or tripwire; the only trap is the poisoned needle on the strongbox latch inside.
- A **Mordava Giant Toad** (`giant-toad`) lurks beside the flooded slipway while a **Mordava Giant Frog** (`giant-frog`) clings to an outer piling.
- **Fighting:** Balanced for the level-1 party of three. If the giant toad drops below half hit points, it splashes into the deep current and both beasts flee.
- **Avoiding / Calming:** Tossing rations or dried meat into the reeds (Animal Handling DC 12) or sneaking along the dry upper beam (Stealth or Acrobatics DC 14) lets the heroes reach the strongbox without waking a fight. Loud splashes or clattering planks draw the amphibians' hungry attention rather than scaring them away.

**The Strongbox & Trap:**
- The waterlogged iron strongbox (`smuggler-strongbox-lock`, Thieves' Tools DC 14 or Athletics DC 15) is rigged with a spring-loaded **Poisoned Needle Latch** (`strongbox-poison-needle`, Investigation/Perception DC 13 to spot, Thieves' Tools DC 14 to disarm; springing it forces Con save DC 13 or 1d4 poison damage).
- Inside the box sit dry tallow candles, smuggler's oilskin, and a **Potion of Healing** (awarded on leaving if opened).
- Searching the false plank beneath the shelf (`cove-blackthorn-dispatch`, DC 14) reveals 12 gp in Blackthorn silver and Silas's waxed harbor dispatch naming Warehouse 14 and *The Star of Faelendar*.

**Speak with Animals.** Under *Speak with Animals*, the Giant Toad croaks greedily that *"the pale long-ears moored their shallow boat here before moonset and left smelling of cold stone"*, and offers to stay sunk in the reeds in exchange for a full ration pouch.

**Speak with Dead.** Wedged beneath the rotting slipway planks rests the drowned skeleton of a Blackthorn deckhand who crossed Silas months ago. Under *Speak with Dead*, it gurgles up to five hollow answers: *"Silas drops spare silver in the shelf above"*, *"Mind the needle on the latch"*, *"All heavy crates go to Warehouse 14 on Kordavos quay"*, and *"Never ask what the elves trade for."*

## Transitions

- To [[encounter:return-to-the-city]] when the heroes leave the reed cove and set out for Kordavos or the Marquis Road.
- To [[encounter:the-end]] when the heroes leave the reed cove and melt into the Valkarr woods or go into hiding.
