---
moduleOrder: 2
sceneTitle: "Ridge Above the Marquis Road"
sectionTitle: ""
objective: "Explore the ruined watchtower off the Marquis Road, then rejoin the highway toward Kordavos."
id: "the-old-watchtower"
type: "encounter"
title: "The Ruined Watchtower"
settingId: "realm-of-myr"
location: "ruined-watchtower"
adventureId: "the-road-to-kordavos"
lighting: "dim"
npcs:
  - id: "dire-wolf"
    behavior: "Stands square in the broken stone archway, hackles raised and amber eyes fixed on intruders. Gives one low warning snarl before attacking alongside its wolf mate; backs off peacefully if offered dried meat, calmed via Animal Handling or Speak with Animals, or driven back with fire."
    initialInitiative: 1
  - id: "wolf"
    behavior: "Crouches beside the fallen stair to flank alongside the dire wolf; retreats into the pines the moment the dire wolf backs down or falls."
    initialInitiative: 0
locks:
  - id: "watch-captain-footlocker"
    label: "Rusted Roadwarden Footlocker"
    dc: 14
    forceDc: 15
    note: "An iron-bound Valkaran roadwarden chest wedged under the fallen stair; opens to Thieves' Tools DC 14 or Athletics DC 15."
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
          id: "valkaran-roadwarden-signet"
          kind: "custom"
          name: "Valkaran Roadwarden Signet"
          description: "A weathered bronze signet ring bearing the watch-tower and wayfinder star of the old border wardens."
          valueCp: 1500
    summary: "Behind a loose blackened hearthstone sit 10 gp in old silver marks, a Valkaran Roadwarden Signet, and a water-spotted watch log warning of unmarked black-sailed barges running the Mordava before dawn."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "leave"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/the-road-to-kordavos/encounters/well-met/9e37fb3b-cf49-45f8-bc22-7d423e1b460e.png?t=1749868719243"
tagOptions:
  - id: "dwarf-stonework-niche"
    label: "Read the Dressed Valkaran Hearthstone"
    requires:
      species: ["dwarf"]
    prompt: "Tap the dressed hearthstones with a knuckle to locate the hollow mortar seam"
    note: "A Dwarf's Stonecunning immediately spots the ill-fitting hearthstone hiding the Roadwarden cache without needing a Perception check."
---

## Intro

A steep pine track off the Marquis Road climbs to a moss-choked stone watchtower half-swallowed by the ridge. Beyond its cracked archway lies a dim hearth chamber littered with fallen timber, rusted ironwork, and clean-gnawed deer bones.

From the shadow of the collapsed stair, a massive silver-backed dire wolf rises to its feet with a notched ear laid flat, a lean grey timber wolf stepping silently to its flank.

## GM Notes

This is an optional side encounter off the Marquis Road for curious travelers willing to leave Dmitri's caravan briefly before catching up further down the highway (`the-fortune-teller`).

**The Wolves:**
- A **Scarred Dire Wolf** (`dire-wolf`) and a **Timber Wolf** (`wolf`) have claimed the dry tower base as a den.
- **Peaceful / Clever Solutions:** The wolves warn before biting. Tossing rations or dried venison (Animal Handling DC 12), waving a lit torch firmly (Intimidation DC 13), or sneaking along the broken outer wall (Stealth DC 14) lets the party inspect the tower without bloodshed.
- **Combat:** If provoked, the wolves fight using Pack Tactics until the dire wolf drops below half hit points, at which point both slip away into the ridge pines.

**The Footlocker & Secret Cache:**
- Beneath the collapsed stair sits a rusted **Roadwarden Footlocker** (`watch-captain-footlocker`, Thieves' Tools DC 14 or Athletics DC 15; **not trapped** — plain rusted iron with no needles, wires, or wards) holding dry woolen cloaks, oil flasks, and a corked **Potion of Healing** (awarded on leaving if opened).
- Checking the blackened hearth (`watchtower-hearth-cache`, Perception or Investigation DC 14) uncovers 10 gp in silver marks, a **Valkaran Roadwarden Signet**, and a faded watch log describing smugglers running unmarked barges past the south wall at low tide.

**Speak with Animals.** Under *Speak with Animals*, the Scarred Dire Wolf rumbles *"Leave meat, keep your iron, and take the shiny dead-box — we only want the dry stones"*, and adds that *"silent two-legs in grey wool hoods"* paused below the ridge two nights ago, watching the Marquis Road like hawks before slipping toward Kordavos's western docks.

**Speak with Dead.** Beneath the rubble beside the footlocker rests the weathered skull of an old Valkaran roadwarden. Under *Speak with Dead*, it whispers up to five terse memories: *"Watched the Mordava road before the Empire came"*, *"Drakovan wagons always ran with tarps nailed shut"*, *"There is a smugglers' path down the river reeds below the Great Tree"*, and *"Keep steel close in Kordavos."*

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Calm the wolves with dried meat (Animal Handling DC 12 or *Speak with Animals*) or drive them back with a lit torch (Intimidation DC 13). **Sneak / Avoid Fight:** Skirt the broken outer wall (Stealth DC 14) to inspect the tower and hearth cache without provoking the pack. **Fight:** Fighting drops the wolves' morale once the dire wolf falls below half hit points, sending both into the ridge pines.

## Transitions

- To [[encounter:the-fortune-teller]] when the party finishes exploring the ruined watchtower and climbs back down to rejoin the Marquis Road toward Kordavos.
- To [[encounter:the-river-approach]] when the party follows the smugglers' river-reed path described in the faded watch log or by the roadwarden's skull straight toward the river bank outside Kordavos.
