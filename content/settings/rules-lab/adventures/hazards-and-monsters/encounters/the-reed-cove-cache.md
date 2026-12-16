---
id: "the-reed-cove-cache"
type: "encounter"
title: "The Reed Cove Cache"
settingId: "rules-lab"
adventureId: "hazards-and-monsters"
location: "reed-cove-boathouse"
sectionTitle: "Trial Two: Boathouse & Poison Latch"
objective: "Handle the amphibians and trapped strongbox in the half-sunken boathouse, then head up to the watchtower or down to the ossuary."
lighting: "dim"
npcs:
  - id: "giant-toad"
    behavior: "Lurks half-submerged beside the flooded slipway planks, croaking a low warning. Lunges to swallow or bite anyone who splashes near the iron strongbox; retreats into the deep channel if reduced below half hit points or appeased with rations."
    initialInitiative: 1
  - id: "giant-frog"
    behavior: "Perches on a listing mooring piling opposite the toad and leaps to flank anyone in the water; dives away and flees downstream if the giant toad retreats or falls."
    initialInitiative: 0
locks:
  - id: "smuggler-strongbox-lock"
    label: "Waterlogged Iron Strongbox"
    dc: 14
    forceDc: 15
    note: "A tarred iron strongbox bolted to a dry rafter shelf; opens to Thieves' Tools DC 14 or Athletics DC 15."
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
  - id: "cove-smuggler-dispatch"
    label: "Waxed Smuggler Dispatch Tube"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "cove-silver-cache"
        copper: 1200
      - id: "cove-dispatch"
        pack:
          id: "waxed-harbor-dispatch"
          kind: "custom"
          name: "Waxed Harbor Dispatch"
          description: "A water-sealed parchment slip marking supply drops beneath the ridge watchtower and the hill ossuary."
          valueCp: 500
    summary: "Tucked inside a false plank under the strongbox shelf are 12 gp in silver and a water-sealed dispatch naming the ridge watchtower and hill ossuary."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
---

## Intro

A hundred paces upriver, tall reeds part around the sagging timber ribs of an old smugglers' boathouse. Black river water laps across half-sunken planks, and a tarred iron strongbox sits chained to a dry rafter shelf above the tide line.

Between the pilings, two pairs of bulging amber eyes break the misty surface, followed by a deep, rattling croak.

## GM Notes

Tier 1 rules-coverage encounter exercising locks (Thieves' Tools vs Athletics force), tamper-triggered poison needle traps (`springOnFailedDisarm: true`), hidden secrets, and amphibious swallow/grapple beasts.

**The Amphibians:**
- The sagging boathouse entrance is an unlatched, warped timber doorway with no lock or tripwire; the only trap is the poisoned needle on the strongbox latch inside.
- A **Giant Toad** (`giant-toad`) lurks beside the flooded slipway while a **Giant Frog** (`giant-frog`) clings to an outer piling.
- **Fighting:** If the giant toad drops below half hit points, it splashes into the deep current and both beasts flee.
- **Avoiding / Calming:** Tossing rations into the reeds (Animal Handling DC 12) or sneaking along the dry upper beam (Stealth or Acrobatics DC 14) lets the heroes reach the strongbox without waking the beasts.

**Strongbox, Trap & Secret:**
- The tarred strongbox (`smuggler-strongbox-lock`, Thieves' Tools DC 14 or Athletics DC 15) has a hidden poisoned needle latch (`strongbox-poison-needle`, Investigation/Perception DC 13 to spot, Thieves' Tools DC 14 to disarm, CON save DC 13 or 1d4 poison on tamper/failed disarm).
- Under the shelf hides a false plank (`cove-smuggler-dispatch`, Investigation/Perception DC 14) with 12 gp and a waxed dispatch.

## Transitions

- To [[encounter:the-old-watchtower]] when the party leaves the boathouse and climbs the pine track to the ruined watchtower.
- To [[encounter:the-valtor-ossuary]] when the party follows the dispatch map directly to the sealed hill ossuary.
