---
moduleOrder: 3
sceneTitle: "Off the Dark Trail"
sectionTitle: "Journey to the Standing Stones"
objective: "Explore the mossy Valkaran barrow hollow off the trail, then continue to the Old Standing Stones."
id: "the-sunken-barrow"
type: "encounter"
title: "The Sunken Barrow"
settingId: "realm-of-myr"
location: "sunken-barrow"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/tree-line"
lighting: "dim"
npcs:
  - id: "giant-wolf-spider"
    behavior: "Crouches among the mossy oak roots framing the barrow mouth. Strikes if Thalbern pushes through the webs or reaches for the cairn alcove; retreats into a narrow root fissure if wounded below half hit points or driven back by torchlight."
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
    label: "Valkaran Scout's Cairn Alcove"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsLoot:
      - id: "barrow-oath-silver"
        copper: 800
      - id: "barrow-horn"
        pack:
          id: "valkaran-stag-brooch"
          kind: "custom"
          name: "Silver Stag Cloak-Pin"
          description: "A tarnished Valkaran stag-antler pin from an old border scout's cairn, prized by traditionalists in Kordavos."
          valueCp: 1200
      - id: "barrow-river-sketch"
        pack:
          id: "mordava-river-sketch"
          kind: "custom"
          name: "Faded Mordava River Sketch"
          description: "A weathered charcoal sketch on oiled parchment marking smuggling coves and the hidden pier three miles above Kordavos."
          valueCp: 0
      - id: "potions-of-healing"
        variant: "Potion of Healing"
    summary: "Behind a loose stag-rune flagstone lies a dry niche holding 8 gp in old Valkaran silver marks, a Silver Stag Cloak-Pin, a corked Potion of Healing in a leather satchel, and a faded charcoal river sketch of smuggling coves and the hidden pier three miles above Kordavos."
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/broken-silence-2.png"
hotspots:
  - id: "stag-rune-lintel"
    kind: "prop"
    label: "Carved Stag-Rune Lintel"
    prompt: "Inspect the weathered Valkaran stag-rune lintel, mossy threshold, and cairn doorway carefully"
    note: "A leaning Valkaran lintel carved with a faded stag rune above the cobwebbed barrow doorway; loose flagstones and tangled roots rim the threshold."
    at: [1.5, -2.5]
    radius: 2.0
    height: 1.8
  - id: "trail-to-stones"
    kind: "exit"
    label: "Deer Trail to the Stones"
    prompt: "Withdraw from the sunken barrow and follow the deer trail on to the Old Standing Stones"
    note: "The narrow deer trail climbs back out of the mossy hollow toward the Old Standing Stones."
    to: "meeting-at-the-stones"
    at: [-1.6, -12.0]
    radius: 2.4
    height: 1.8
---

## Intro

A bowshot off the deer trail, tangled oak roots cradle a half-sunken barrow of mossy Valkaran stones. Silver-grey webs curtain the low doorway, and something dry clicks softly in the dark beneath the lintel.

{actor: thalbern} Moonlight catches a faded stag rune carved into the leaning lintel above the fern-choked approach to the doorway.

## GM Notes

This is an optional off-path exploration encounter for Thalbern before he reaches the Old Standing Stones.

**The Den & Its Threats:**
- A **Giant Wolf Spider** crouches in the root-shadow beside the lintel, and a single **Stirge** clings to the stone overhang above.
- **Fighting:** Both are level-1 threats tuned for a solo ranger. If the spider drops below half HP or faces an open flame, it bolts down a narrow root crack.
- **Sneaking / Avoiding:** Thalbern can slip past the webs on Stealth DC 14, smoke the beasts out with a torch or tinderbox (Survival DC 12), or simply back out and return to the main trail at any time.
- **The Snare (`barrow-root-snare`):** A hidden rusted poacher's wire snare sits across the mossy approach (Perception or Investigation DC 13 to spot, Sleight of Hand DC 13 with a knife or careful fingers to cut; springing it forces Dex save DC 13 or 1d4 piercing damage). Do not describe the wire snare until Thalbern detects or springs it.

**The Cairn & Reward:**
- Searching the carved stag-rune stone and loose flagstones (`barrow-oath-alcove`, Perception or Investigation DC 14) reveals a dry burial niche holding 8 gp in old Valkaran silver marks, a **Silver Stag Cloak-Pin**, a corked **Potion of Healing** tucked in a weathered Valkaran leather satchel, and a **Faded Mordava River Sketch** marking smuggling coves and the hidden pier three miles above Kordavos. Only grant these rewards if Thalbern uncovers the niche.

**Speak with Animals.** Under *Speak with Animals*, the Giant Wolf Spider hisses from the roots that *"two-legs smelled of metal and bitter wine when they hurried past the water tonight"* and warns *"no webs broken, no bites — toss a morsel and take your shiny stones."*

**Speak with Dead.** Beneath the mossy flagstones rest the dry bones of an old Valkaran border scout. Under *Speak with Dead*, the skull whispers up to five spare lines: *"Kept watch on the Mordava fork"*, *"House Drakovan traded our stones for southern gold"*, and *"Trust the druid of the stones, never a black-waxed seal."*

If Thalbern falls to 0 hit points here, Wollandora's woodland magic reaches him in time and drives the beasts off (`timely-rescue`).

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Under *Speak with Animals*, the giant wolf spider can be bribed with dried meat (Animal Handling DC 13) to stay in its alcove. **Sneak / Avoid Fight:** Skirt the sunken slab along the mossy rim (Stealth DC 14) to inspect the cairn or withdraw to the trail without waking the spider or stirge. **Fight:** Clear the vermin by steel or torchlight to search the barrow unhurriedly.

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern finishes exploring the barrow or withdraws back onto the trail toward the Old Standing Stones.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora drives off the beasts and tends his wounds.
