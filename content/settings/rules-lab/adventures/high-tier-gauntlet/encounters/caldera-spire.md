---
id: "caldera-spire"
type: "encounter"
title: "The Caldera Spire"
settingId: "rules-lab"
adventureId: "high-tier-gauntlet"
sectionTitle: "Tier 3–4: Dragon & Legendary Actions"
objective: "Weather Cindermaw's Fire Breath, flight, and Legendary Actions across the volcanic crag, then descend into the Obsidian Sanctum."
level: 17
rest: "short"
mode: "combat"
lighting: "bright"
npcs:
  - id: "adult-red-dragon"
    behavior: "Perches atop the 25-foot obsidian crag and opens with Fire Breath or aerial strikes; uses Legendary Actions between hero turns and Legendary Resistances against debilitating saves."
    initialInitiative: 19
---

## Intro

After a brief recovery on the stair landing, the basalt tunnel breaks onto a wind-scoured volcanic rim ringed with glowing magma fissures. Twenty-five feet up on a jagged obsidian crag, the crimson dragon **Cindermaw** spreads its wings and draws a searing breath.

## GM Notes

Tier 3–4 (Level 17 milestone + Short Rest) encounter exercising:
- **Legendary Resistance (3/day)** and **Legendary Actions** (`adult-red-dragon`) firing cleanly between player turns.
- **3D Elevation, Flight & Ground Hazards:** Cindermaw begins perched 25 feet (7.6 m) above the lower rim (`dropEdge: true`) with glowing lava fire hazards (`hazards: [{ kind: "fire" }]`) along the caldera flanks.
- **Breath Weapon Saves & Evasion:** High-DC DEX save Fire Breath testing Paladin Aura of Protection, Rogue Evasion, and Tier 4 Monk features (Quivering Palm / Disciplined Survivor).

## Transitions

- To [[encounter:obsidian-sanctum]] when Cindermaw falls or yields the rim and the party descends the black stair into the Obsidian Sanctum.
