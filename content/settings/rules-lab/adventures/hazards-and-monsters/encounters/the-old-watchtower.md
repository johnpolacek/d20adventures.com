---
id: "the-old-watchtower"
type: "encounter"
title: "The Old Watchtower"
settingId: "rules-lab"
adventureId: "hazards-and-monsters"
location: "ruined-watchtower"
sectionTitle: "Trial Three: Watchtower & Wolf Den"
objective: "Deal with the wolves, inspect the footlocker and dressed hearthstone, then descend to the ossuary or finish the trial."
lighting: "dim"
npcs:
  - id: "dire-wolf"
    behavior: "Stands framed inside the cracked watchtower arch, low growl rumbling in its chest as a warning. Fights with Pack Tactics beside the timber wolf if provoked, and retreats into the ridge pines if wounded below half hit points or calmed with meat, fire, or magic."
    initialInitiative: 1
  - id: "wolf"
    behavior: "Circles to flank beside the scarred dire wolf and retreats with it whenever the dire wolf backs off or falls."
    initialInitiative: 0
locks:
  - id: "watch-captain-footlocker"
    label: "Rusted Roadwarden Footlocker"
    dc: 14
    forceDc: 15
    note: "A rusted iron-bound footlocker tucked beneath the collapsed stair; opens to Thieves' Tools DC 14 or Athletics DC 15."
secrets:
  - id: "watchtower-hearth-cache"
    label: "Loose Hearthstone Niche"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsLoot:
      - id: "watchtower-silver-marks"
        copper: 1000
      - id: "watchtower-signet"
        pack:
          id: "roadwarden-signet"
          kind: "custom"
          name: "Roadwarden Signet Ring"
          description: "A weathered bronze signet ring stamped with a watchtower and compass star."
          valueCp: 1500
    summary: "Behind a loose blackened hearthstone sit 10 gp in silver marks, a Roadwarden Signet Ring, and a water-spotted watch log noting a forgotten ossuary beneath the hill."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
tagOptions:
  - id: "dwarf-stonework-niche"
    label: "Read the Dressed Hearthstone"
    requires:
      species: ["dwarf"]
    prompt: "Tap the dressed hearthstones with a knuckle to locate the hollow mortar seam"
    note: "A Dwarf's Stonecunning immediately spots the ill-fitting hearthstone hiding the watchtower cache without needing a Perception check."
---

## Intro

A steep pine track climbs to a moss-choked stone watchtower half-swallowed by the ridge. Beyond its cracked archway lies a dim hearth chamber littered with fallen timber, rusted ironwork, and clean-gnawed deer bones.

From the shadow of the collapsed stair, a massive silver-backed dire wolf rises to its feet with a notched ear laid flat, a lean grey timber wolf stepping silently to its flank.

## GM Notes

Tier 1–2 rules-coverage encounter exercising Pack Tactics, species-gated `tagOptions` (Dwarf Stonecunning), untrapped locks (`watch-captain-footlocker`), *Speak with Animals*, and *Speak with Dead*.

**The Wolves:**
- A **Scarred Dire Wolf** (`dire-wolf`) and a **Timber Wolf** (`wolf`) have claimed the dry tower base as a den.
- **Peaceful / Clever Solutions:** The wolves warn before biting. Tossing rations (Animal Handling DC 12), waving a lit torch firmly (Intimidation DC 13), or sneaking along the broken outer wall (Stealth DC 14) lets the party inspect the tower without bloodshed.
- **Combat:** If provoked, the wolves fight using Pack Tactics until the dire wolf drops below half hit points, at which point both slip away into the ridge pines.

**The Footlocker & Secret Cache:**
- Beneath the collapsed stair sits a rusted **Roadwarden Footlocker** (`watch-captain-footlocker`, Thieves' Tools DC 14 or Athletics DC 15; **not trapped** — plain rusted iron with no needles, wires, or wards) holding dry woolen cloaks, oil flasks, and a corked **Potion of Healing** (awarded on leaving if opened).
- Checking the blackened hearth (`watchtower-hearth-cache`, Perception or Investigation DC 14, or automatically spotted by a Dwarf via Stonecunning) uncovers 10 gp in silver marks, a **Roadwarden Signet Ring**, and a faded watch log naming the limestone ossuary below the ridge.

**Speak with Animals.** Under *Speak with Animals*, the Scarred Dire Wolf rumbles *"Leave meat, keep your iron, and take the shiny dead-box — we only want the dry stones"*, and warns that cold dead things stir in the bone cellar beneath the hill.

**Speak with Dead.** Beneath the rubble beside the footlocker rests the weathered skull of an old roadwarden. Under *Speak with Dead*, it whispers up to five terse memories: *"Watched the ridge road for thirty winters"*, *"The ossuary stair lies beneath the old chapel stones"*, *"The gilded chest in the far alcove is alive and hungry"*, and *"Bring radiant fire against the bone niches."*

## Transitions

- To [[encounter:the-valtor-ossuary]] when the party leaves the watchtower and descends the old stone stair into the subterranean ossuary.
- To [[encounter:trial-complete]] when the party finishes testing the watchtower and returns to the trial camp.
