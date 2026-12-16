---
id: "submerged-cistern"
type: "encounter"
title: "The Submerged Cistern"
settingId: "rules-lab"
adventureId: "tactical-sandbox"
sectionTitle: "Wing A: Underwater Combat"
objective: "Navigate or fight through the flooded cistern under SRD 5.2.1 underwater combat rules, then return to the courtyard."
lighting: "dim"
npcs:
  - id: "hunter-shark"
    behavior: "Cruises the deep basin between drowned pillars using its Swim Speed and lunges at swimming intruders."
    initialInitiative: 2
  - id: "merrow"
    behavior: "Lurks near the submerged brass coffer, hurling its barbed harpoon to drag foes into deep water and fighting with claws and bite."
    initialInitiative: 1
onLeave:
  - to: "courtyard-hub"
    set:
      sandbox.cisternCleared: true
---

## Intro

Moss-slick stone steps plunge straight into clear, cold water twelve feet deep. Submerged pillars rise out of a flooded rectangular basin where a brass coffer glints on the drowned floor — and two dark shapes circle silently beneath the ripples.

## GM Notes

Dedicated SRD 5.2.1 **Underwater Combat** encounter (p. 16):
- **Impeded Melee Weapons:** A creature without a Swim Speed has Disadvantage on melee weapon attack rolls underwater **unless the weapon deals Piercing damage** (e.g., Rowan's Spear avoids Disadvantage; Battleaxe has Disadvantage; *Alter Self* Aquatic Adaptation grants a Swim Speed).
- **Impeded Ranged Weapons:** Ranged weapon attacks automatically miss beyond normal range and have Disadvantage within normal range (no ranged weapon exemptions in SRD 5.2.1).
- **Fire Resistance:** Creatures and objects fully immersed in water have Resistance to Fire damage (e.g., *Fire Bolt* / *Fireball*).
- **Creatures:** A **Reef Hunter Shark** (`hunter-shark`) and a **Tide-Vault Merrow** (`merrow`) both have natural Swim Speeds and suffer no underwater attack penalties.

## Transitions

- To [[encounter:courtyard-hub]] when the heroes finish the underwater drill or swim back up the stone stair to the courtyard.
