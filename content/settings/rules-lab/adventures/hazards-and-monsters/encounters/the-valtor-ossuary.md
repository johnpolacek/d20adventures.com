---
id: "the-valtor-ossuary"
type: "encounter"
title: "The Subterranean Ossuary"
settingId: "rules-lab"
adventureId: "hazards-and-monsters"
location: "valtor-ossuary"
sectionTitle: "Trial Four: Level-5 Ossuary & Mimic"
objective: "Survive the undead and mimic ambush in the limestone ossuary, claim the relic cache, and conclude the trial."
level: 5
rest: "long"
lighting: "dim"
npcs:
  - id: "ghoul"
    behavior: "Lurks among the side bone-niches and lunges with paralyzing claws once the party crosses the middle of the crypt; retreats or crumbles if turned by divine magic."
    initialInitiative: 2
  - id: "shadow"
    behavior: "Peels away from the damp wall shadows to flank whoever carries light, draining strength while avoiding bright radiant bursts."
    initialInitiative: 1
  - id: "mimic"
    behavior: "Sits completely still disguised as a gilded iron-banded reliquary chest in the far alcove until touched, struck, or tested with flame; then snaps open with jagged teeth and adhesive pseudopods."
    initialInitiative: 0
traps:
  - id: "ossuary-dart-flagstone"
    label: "Pressure-Plate Dart Ward"
    hidden: true
    detectDc: 15
    detectSkills: ["perception", "investigation"]
    disarmDc: 15
    disarmTool: "thieves-tools"
    trigger: "enter"
    springOnFailedDisarm: false
    effect:
      save: "dex"
      dc: 15
      damage:
        dice: "2d4"
        type: "piercing"
        halfOnSuccess: false
secrets:
  - id: "valtor-oath-chronicle"
    label: "Cracked Oak-Leaf Relief Cache"
    detectDc: 15
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "valtor-crowns"
        copper: 2500
      - id: "valtor-medallion"
        pack:
          id: "oath-medallion"
          kind: "custom"
          name: "Silver Oath-Medallion"
          description: "An ancient silver medallion stamped with twin oak leaves, sealed inside the ossuary beside a vaulted chronicle."
          valueCp: 3000
    summary: "A hollow bronze tube tucked behind the cracked oak-leaf relief beside the alcove holds 25 gp in old gold crowns, a Silver Oath-Medallion, and a parchment chronicle."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing (greater)"
    on: "leave"
---

## Intro

After a long rest and steady climb in strength, the narrow limestone stair breaks into a forgotten subterranean ossuary. Rows of ancient bone niches line the damp walls, their linen shrouds grey with centuries of dust.

In a recessed alcove at the chamber's far end sits a gilded, iron-banded reliquary chest — untouched by dust along its narrow brass lid-seam.

## GM Notes

Tier 2 (Level 5) rules-coverage encounter exercising mid-adventure milestone leveling (`level: 5`), Long Rest on enter (`rest: "long"`), undead paralysis and strength drain, Turn Undead, mimic disguise/ambush, spell targeting against an unplaced NPC (`mimic`), pressure-plate dart traps, and speaking spells.

**The Ossuary Threats:**
- **Ossuary Ghoul (`ghoul`) & Crypt Shadow (`shadow`):** Lurk among the side bone-niches and attack when the party crosses the middle of the crypt — unless spotted first (Perception DC 15), turned with Turn Undead, or blasted with radiant light.
- **Reliquary Mimic (`mimic`):** The gilded chest in the far alcove is a **Mimic**. It sits completely still until touched, struck, or tested with flame. A careful look without touching it (Investigation or Nature DC 15) notices faint saliva glistening along the brass seam and a slow rise of the lid.
- **Pressure-Plate Dart Ward (`ossuary-dart-flagstone`):** A sunken limestone flagstone five feet in front of the alcove fires old iron darts from the carved wall (Perception/Investigation DC 15 to spot, Thieves' Tools DC 15 to wedge; springing it forces Dex save DC 15 or 2d4 piercing damage).

**The True Relic & Reward:**
- Behind the cracked oak-leaf relief beside the mimic's alcove (`valtor-oath-chronicle`, Investigation or Perception DC 15) lies the real cache: 25 gp in gold crowns, a **Silver Oath-Medallion**, and a corked **Potion of Healing (greater)** awarded on leaving.

**Speak with Animals.** Under *Speak with Animals*, small crypt bats hanging near the vaulted ceiling squeak urgently: *"Cold claws hide behind the broken stone box, a cold flat shadow clings to the left wall, and the shiny box at the end has teeth!"*

**Speak with Dead.** Under *Speak with Dead*, the intact skull of the ancient crypt-keeper in the center niche whispers up to five solemn answers warning about the hungry chest in the alcove and the dart flagstone before it.

## Transitions

- To [[encounter:trial-complete]] when the party finishes exploring the ossuary and climbs back up to the trial camp.
- To [[encounter:the-old-watchtower]] when the party retreats back up the stair to the watchtower.
