---
id: "obsidian-sanctum"
type: "encounter"
title: "The Obsidian Sanctum"
settingId: "rules-lab"
adventureId: "high-tier-gauntlet"
sectionTitle: "Tier 4 Capstone: Level 20 Archlich"
objective: "Overcome Archlich Malakor and unseal the warded phylactery vault to complete the High-Tier Gauntlet."
level: 20
rest: "long"
mode: "combat"
lighting: "dim"
npcs:
  - id: "lich"
    behavior: "Commands the obsidian throne chamber with high-level arcane spells, Paralyzing Touch, Legendary Actions between turns, and Legendary Resistances against control effects."
    initialInitiative: 20
locks:
  - id: "phylactery-seal"
    label: "Warded Phylactery Vault Seal"
    dc: 20
    forceDc: 25
    note: "An adamantine reliquary vault behind the throne; opens to DC 20 Thieves' Tools or DC 25 Athletics once Malakor is dealt with."
secrets:
  - id: "sanctum-phylactery-niche"
    label: "Hidden Phylactery Conduit"
    detectDc: 18
    detectSkills: ["investigation", "perception"]
    summary: "Behind the obsidian throne plinth runs a silver soul-conduit leading straight into the adamantine phylactery vault."
---

## Intro

Restored by a long rest and standing at the pinnacle of mortal power, the party crosses into a silent obsidian throne chamber lit only by violet braziers. Behind four fluted black columns, **Archlich Malakor** rises from a seat of carved glass as cold arcane sparks gather around skeletal fingers.

## GM Notes

Tier 4 (Level 20 milestone + Long Rest) capstone encounter exercising:
- **9th-Level Spells & Tier 4 Capstones:** *Meteor Swarm*, *Foresight*, *Weird*, *Mass Heal*, *Wall of Force*, Boon of Spell Recall, Words of Creation, Quivering Palm.
- **CR 21 Legendary Spellcaster (`lich`):** High-level spell slots, Paralyzing Touch (CON save → Paralyzed), Legendary Actions, and Legendary Resistances.
- **High-DC Exploration After Combat:** DC 18 secret conduit and DC 20/25 adamantine phylactery seal.

## Transitions

- To [[encounter:gauntlet-complete]] when Archlich Malakor is defeated or the warded phylactery seal is broken.
