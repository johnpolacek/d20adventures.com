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
    disarmTool: "thieves-tools"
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
    summary: "Behind a loose flagstone carved with a worn stag rune lies a dry burial niche holding 8 gp in old Valkaran silver marks, a Silver Stag Cloak-Pin, and a faded charcoal map tracing smuggling coves along the Mordava."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/broken-silence-2.png"
---

## Intro

A bowshot off the deer trail, tangled oak roots cradle a half-sunken barrow of mossy Valkaran stones. Silver-grey webs curtain the low doorway, and something dry clicks softly in the dark beneath the lintel.

{actor: thalbern} Moonlight catches a faded stag rune carved into the leaning lintel — and the rusted wire of an old poacher's snare strung low across the fern lip.

## GM Notes

This is an optional off-path exploration encounter for Thalbern before he reaches the Old Standing Stones.

**The Den & Its Threats:**
- A **Giant Wolf Spider** crouches in the root-shadow beside the lintel, and a single **Stirge** clings to the stone overhang above.
- **Fighting:** Both are level-1 threats tuned for a solo ranger. If the spider drops below half HP or faces an open flame, it bolts down a narrow root crack.
- **Sneaking / Avoiding:** Thalbern can slip past the webs on Stealth DC 14, smoke the beasts out with a torch or tinderbox (Survival DC 12), or simply back out and return to the main trail at any time.
- **The Snare (`barrow-root-snare`):** An old rusted poacher's wire snare sits across the mossy approach (Perception/Survival DC 13 to spot, Thieves' Tools or careful knife work DC 13 to cut; springing it forces Dex save DC 13 or 1d4 piercing damage).

**The Cairn & Reward:**
- Inside the dry hollow, a weathered Valkaran leather satchel holds a corked **Potion of Healing** (awarded on leaving if Thalbern searches the barrow).
- Searching the carved stag-rune stone (`barrow-oath-alcove`, Perception or Investigation DC 14) reveals 8 gp in old Valkaran silver marks, a **Silver Stag Cloak-Pin**, and a faded river sketch marking the hidden pier three miles above Kordavos.

**Speak with Animals.** Under *Speak with Animals*, the Giant Wolf Spider hisses from the roots that *"two-legs smelled of metal and bitter wine when they hurried past the water tonight"* and warns *"no webs broken, no bites — toss a morsel and take your shiny stones."*

**Speak with Dead.** Beneath the mossy flagstones rest the dry bones of an old Valkaran border scout. Under *Speak with Dead*, the skull whispers up to five spare lines: *"Kept watch on the Mordava fork"*, *"House Drakovan traded our stones for southern gold"*, and *"Trust the druid of the stones, never a black-waxed seal."*

If Thalbern falls to 0 hit points here, Wollandora's woodland magic reaches him in time and drives the beasts off (`timely-rescue`).

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Under *Speak with Animals*, the giant wolf spider can be bribed with dried meat (Animal Handling DC 13) to stay in its alcove. **Sneak / Avoid Fight:** Skirt the sunken slab along the mossy rim (Stealth DC 14) to inspect the cairn or withdraw to the trail without waking the spider or stirge. **Fight:** Clear the vermin by steel or torchlight to search the barrow unhurriedly.

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern finishes exploring the barrow or withdraws back onto the trail toward the Old Standing Stones.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora drives off the beasts and tends his wounds.
