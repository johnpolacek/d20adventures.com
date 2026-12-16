---
id: "the-sunken-barrow"
type: "encounter"
title: "The Sunken Barrow"
settingId: "rules-lab"
adventureId: "hazards-and-monsters"
location: "sunken-barrow"
sectionTitle: "Trial One: Barrow & Snare"
objective: "Explore the mossy barrow hollow, handle the snare and lurking beasts, and proceed to the river cove or ridge watchtower."
lighting: "dim"
npcs:
  - id: "giant-wolf-spider"
    behavior: "Crouches among the mossy oak roots framing the barrow mouth. Strikes if a hero pushes through the webs or reaches for the cairn alcove; retreats into a narrow root fissure if wounded below half hit points or driven back by torchlight."
    initialInitiative: 1
  - id: "stirge"
    behavior: "Hangs upside down beneath the mossy lintel stone and flutters down to feed once the webs are disturbed; flees into the canopy if swatted away or burned."
    initialInitiative: 0
traps:
  - id: "barrow-root-snare"
    label: "Rusted Poacher's Root Snare"
    hidden: true
    detectDc: 13
    detectSkills: ["perception", "investigation"]
    disarmDc: 13
    trigger: "enter"
    springOnFailedDisarm: false
    effect:
      save: "dex"
      dc: 13
      damage:
        dice: "1d4"
        type: "piercing"
        halfOnSuccess: false
secrets:
  - id: "barrow-oath-alcove"
    label: "Scout's Cairn Alcove"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsLoot:
      - id: "barrow-oath-silver"
        copper: 800
      - id: "barrow-horn"
        pack:
          id: "stag-cloak-pin"
          kind: "custom"
          name: "Silver Stag Cloak-Pin"
          description: "A tarnished silver stag-antler pin recovered from a border scout's cairn."
          valueCp: 1200
      - id: "barrow-river-sketch"
        pack:
          id: "river-cove-sketch"
          kind: "custom"
          name: "Faded River Cove Sketch"
          description: "A weathered charcoal sketch on oiled parchment marking a half-sunken boathouse upriver."
          valueCp: 0
      - id: "potions-of-healing"
        variant: "Potion of Healing"
    summary: "Behind a loose stag-rune flagstone lies a dry niche holding 8 gp in silver, a Silver Stag Cloak-Pin, a corked Potion of Healing, and a faded river sketch marking the reed cove boathouse."
hotspots:
  - id: "stag-rune-lintel"
    kind: "prop"
    label: "Carved Stag-Rune Lintel"
    prompt: "Inspect the weathered stag-rune lintel, mossy threshold, and cairn doorway carefully"
    note: "A leaning stone lintel carved with a faded stag rune above the cobwebbed barrow doorway; loose flagstones and tangled roots rim the threshold."
    at: [1.5, -2.5]
    radius: 2.0
    height: 1.8
  - id: "trail-to-cove"
    kind: "exit"
    label: "Reed Trail to the Cove"
    prompt: "Leave the sunken barrow and follow the damp trail down toward the reed cove boathouse"
    note: "A narrow deer trail winds downhill toward the river reeds."
    to: "the-reed-cove-cache"
    at: [-1.6, -12.0]
    radius: 2.4
    height: 1.8
---

## Intro

A bowshot off the deer trail, tangled oak roots cradle a half-sunken barrow of mossy stones. Silver-grey webs curtain the low doorway, and something dry clicks softly in the dark beneath the lintel.

Moonlight catches a faded stag rune carved into the leaning lintel above the fern-choked approach to the doorway.

## GM Notes

Tier 1 rules-coverage encounter exercising hidden entry traps, dim lighting, stealth/perception, beast morale, and secret alcove loot.

**The Den & Its Threats:**
- A **Giant Wolf Spider** (`giant-wolf-spider`) crouches in the root-shadow beside the lintel, and a single **Stirge** (`stirge`) clings to the stone overhang above.
- **Root Snare (`barrow-root-snare`):** A rusted wire snare is stretched low across the threshold (Perception or Investigation DC 13 to spot; disarm DC 13; springing it forces Dex save DC 13 or 1d4 piercing damage).
- **Fighting:** Both are level-1 threats. If the spider drops below half hit points or is driven back with fire, it darts into a narrow root fissure and the stirge flutters away.
- **Avoiding / Calming:** Waving a lit torch at the webs (Intimidation DC 12), sneaking along the side boulders (Stealth DC 13), or soothing the spider with *Speak with Animals* lets the party inspect the barrow safely.

**The Cairn Alcove (`barrow-oath-alcove`):**
- Behind a loose stag-rune flagstone (Perception or Investigation DC 14) sits 8 gp in silver, a **Silver Stag Cloak-Pin**, a **Potion of Healing**, and a charcoal sketch pointing downriver to the reed cove boathouse.

## Transitions

- To [[encounter:the-reed-cove-cache]] when the party leaves the barrow and follows the trail down toward the flooded reed cove.
- To [[encounter:the-old-watchtower]] when the party climbs straight up the pine ridge toward the ruined watchtower instead.
