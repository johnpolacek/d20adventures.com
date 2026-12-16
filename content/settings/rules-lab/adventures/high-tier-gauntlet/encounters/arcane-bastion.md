---
id: "arcane-bastion"
type: "encounter"
title: "The Arcane Bastion"
settingId: "rules-lab"
adventureId: "high-tier-gauntlet"
sectionTitle: "Tier 3: Spellcraft & Construct"
objective: "Defeat or bypass the Citadel Archmage and Sanctum Iron Golem, then ascend to the Caldera Spire."
mode: "combat"
lighting: "bright"
npcs:
  - id: "archmage"
    behavior: "Holds the raised dais behind arcane wards, using Counterspell, high-level evocation, and battlefield control while letting the Iron Golem anchor the front."
    initialInitiative: 18
  - id: "iron-golem"
    behavior: "Advances down the central nave, breathing Poison Breath across clustered heroes and absorbing any fire damage thrown its way."
    initialInitiative: 10
---

## Intro

Silver abjuration rings hum across a vaulted basalt hall. At the far end of the nave, a twelve-foot **Sanctum Iron Golem** steps off its plinth with furnace-orange seams glowing along its chest, while on the raised dais behind it the **Citadel Archmage** lifts a brass-shod staff.

## GM Notes

Tier 3 (Level 14) combat and spellcraft encounter exercising:
- High-level spellcasting duels (*Counterspell*, *Dispel Magic*, *Wall of Force*, *Fireball*, *Lightning Bolt*).
- Construct immunities, Magic Resistance, Fire Absorption (healing from Fire damage), and recharge Poison Breath (`iron-golem`).
- Tier 3 hero features: Aura of Protection, Restoring Touch (clearing Poisoned/Blinded), Evasion, Devious Strikes, and high-tier mobility.

## Transitions

- To [[encounter:caldera-spire]] when the party defeats or bypasses the Archmage and Iron Golem and climbs the basalt stair to the volcanic rim.
