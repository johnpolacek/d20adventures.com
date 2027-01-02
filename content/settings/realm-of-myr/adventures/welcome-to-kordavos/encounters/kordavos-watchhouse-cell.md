---
moduleOrder: 51
sceneTitle: "The Watchhouse Cell"
sectionTitle: "The Lower Districts"
objective: "Get out of the watchhouse cell, by fine, talk or wits."
id: "kordavos-watchhouse-cell"
type: "encounter"
title: "Kordavos Watchhouse Cell"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "kordavos-watchhouse"
landmark: "kordavos/lower-districts"
mode: "exploration"
jail: true
lighting: "dim"
settableFlags: ["watchhouse.foundDrain"]
factionEffects: ["city-watch"]
transitionRules:
  - to: "welcome-to-the-lower-districts"
    requires:
      all:
        - flag: "watchhouse.foundDrain"
        - flag: "docks.completed"
variants:
  - when:
      notFlag: "docks.completed"
    gmNotes: "**Act 1 Drain Escape (active world state):** The party has not yet finished the docks investigation. The loose sewer drain grate opens into a damp back alley beside the Dragonbone Inn (`the-dragonbone-inn`), NOT the Lower Districts — never skip the docks Act."
  - when:
      flag: "docks.completed"
    gmNotes: "**Act 2 Drain Escape (active world state):** The loose sewer drain grate opens into a drainage culvert leading straight into the Lower Districts (`welcome-to-the-lower-districts`)."
hotspots:
  - id: "cellDoor"
    at: [-0.27, -0.1]
    radius: 1.35
    height: 1.09
    kind: "exit"
    label: "Iron Cell Door"
    prompt: "Examine the iron-barred cell door, bargain with Captain Toma Kral for release, or test its brass tumbler lock"
    note: "Paying bail, talking Toma Kral down, picking the watchhouse lock (Thieves' Tools DC 15), or using Toma's cell key returns the party to where they were arrested (or back toward the Dragonbone Inn)."
    to: "the-dragonbone-inn"
  # One grate with two ways out. Only one is ever offered: the inn before the docks are done, the Lower Districts after.
  - id: "drainGrate"
    at: [-2.84, 4.47]
    radius: 1.15
    height: 0.12
    kind: "exit"
    label: "Loose Sewer Drain Grate"
    prompt: "Lift the rusted drain grate and drop into the hidden sewer tunnel"
    note: "A rusted iron grate wedged over a narrow drainage culvert leading out to the alley behind the Dragonbone Inn."
    to: "the-dragonbone-inn"
    hidden: true
    requires:
      all:
        - flag: "watchhouse.foundDrain"
        - notFlag: "docks.completed"
  - id: "drainGrate"
    at: [-2.84, 4.47]
    radius: 1.15
    height: 0.12
    kind: "exit"
    label: "Loose Sewer Drain Grate"
    prompt: "Lift the rusted drain grate and drop into the hidden sewer tunnel"
    note: "A rusted iron grate wedged over a narrow drainage culvert leading straight into the Lower Districts."
    to: "welcome-to-the-lower-districts"
    hidden: true
    requires:
      all:
        - flag: "watchhouse.foundDrain"
        - flag: "docks.completed"
npcs:
  - id: "captain-toma-kral"
    side: "none"
    waits: true
    behavior: "Sits at the watch desk just beyond the bars filling out arrest tallies by lantern light. Blunt and tired, but fair: releases the party cleanly for the posted fine/bail (5 gp petty, 25 gp major), listens to a sharp Persuasion/Deception appeal (DC 15 petty / DC 18 major), and refuses blatant insults. Keeps the iron ring of cell keys hooked to his belt."
locks:
  - id: "cell-door-lock"
    label: "Watchhouse Cell Door Lock"
    hotspotId: "cellDoor"
    dc: 15
    keyItemId: "watchhouse-cell-key"
    witnessedBy: ["captain-toma-kral"]
    note: "Heavy brass watchhouse lock; opens to concealed Thieves' Tools DC 15 or Toma Kral's cell key."
pockets:
  - id: "watchhouse-cell-key"
    npcId: "captain-toma-kral"
    name: "Watchhouse Cell Key"
    kind: "key"
    keyForLockId: "cell-door-lock"
    dc: 14
    severity: "major"
    note: "A heavy iron cell key hanging from Captain Toma Kral's belt ring."
secrets:
  - id: "loose-drain-grate"
    label: "Loose Sewer Drain Grate"
    hotspotId: "drainGrate"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsFlag: "watchhouse.foundDrain"
    summary: "Behind the damp straw pallet in the corner sits a rusted floor drain whose mortar has crumbled away, opening a tight sewer culvert out of the watchhouse."
traversal:
  - linkId: iron-cell-door
    lockId: cell-door-lock
    note: "Locked iron cell bars; unlocks via Thieves' Tools DC 15 or Captain Toma Kral's cell key."
  - linkId: sewer-drain-grate
    secretId: loose-drain-grate
    note: "Hidden behind the straw pallet; Small heroes crawl freely while Medium heroes squeeze through."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726439333709"
---

## Intro

Iron bars clang shut, and a single tallow lantern swings above the damp stone flaggings of the Kordavos Watchhouse holding cell.

{actor: captain-toma-kral} Beyond the bars, Captain Toma Kral drops onto his stool beside a ledger table, keys clinking at his belt.

{speaker: captain-toma-kral, delivery: dry and tired} Pay the fine, make your case, or sit till dawn. Your choice.

## GM Notes

The party was brought to the watchhouse after being caught in a witnessed crime. Any of these paths leads back out. If the heroes only wait, and nothing has moved by the end of the third round, Toma needs the cell for the next festival drunk and turns them out with a warning.

- **Pay bail / fine:** Paying the recorded fine (5 gp petty, 25 gp major) settles the ledger cleanly. Toma Kral unlocks the door and releases the party back to where they were brought in from (or toward the Dragonbone Inn if no arrest origin is recorded). Tell the walk back in a sentence and name only where they come out, for this is no way into the Lower Districts. With no fine recorded, it is five gold. Toma's ledger takes coin, not chores — he refuses offers to work off the fine with healing, clerking, or watch labor unless a hero passes the Persuasion/Deception check below to talk him into releasing them with a warning.
- **Talk down, intimidate, or bribe:** A successful Persuasion or Deception check (DC 15 petty, DC 18 major) convinces Toma to release them with a warning; an Intimidation check (e.g., invoking the governor or threatening an official complaint: DC 18 petty, DC 20 major) can rattle him into dropping the fine or letting them go with a warning, though he never pays out gold or wipes unrelated gate debt; a quiet bribe (half fine with Persuasion DC 13, or full fine) buys a blind eye. If a witness alert has already fired (e.g., Toma spotted lockpicking and called the guard), the hallway watch is already on its way — Toma orders hands off the lock rather than merely threatening to call the watch.
- **Pick the lock or lift the key:** Inspecting `cell-door-lock` shows a heavy, well-oiled brass lock — tricky but pickable (DC 15). A hero with concealed Thieves' Tools can pick `cell-door-lock` (DC 15), or lift `watchhouse-cell-key` from Toma's belt when he steps near the bars (Sleight of Hand vs Passive Perception / DC 14), then slip out when his back turns.
- **Secret escape route:** Uncovering `loose-drain-grate` (Passive Perception or Perception/Investigation DC 14) opens a hidden sewer route bypassing the watch desk altogether — surfacing in the alley behind the Dragonbone Inn (`the-dragonbone-inn`) before the docks Act is complete, or emerging straight into the Lower Districts (`welcome-to-the-lower-districts`) once `docks.completed` is true. Never mention the loose drain grate in narration unless a hero has already spotted it via Passive Perception or a successful check.

**Approaches (Talk / Sneak / Fight):** **Talk:** Negotiate with the desk turnkey, pay the fine, or bluff a release order (Persuasion or Deception DC 15 petty, DC 18 major) to walk out cleanly. **Sneak:** Pick the cell lock (Thieves' Tools DC 15) and slip past the dozing watchman (Stealth DC 14) into the alley. **Fight:** Overpowering the turnkey lets you grab your gear and bolt, though the watch will remember your faces in the city.

## Transitions

- To [[encounter:the-dragonbone-inn]] when the party pays bail, talks or bribes Captain Toma Kral into releasing them, unlocks the cell door and slips out cleanly (when no specific arrest-origin return transition is active), or escapes through the loose sewer drain grate before the docks Act is complete.
- To [[encounter:welcome-to-the-lower-districts]] when the party uncovers the loose sewer drain grate and escapes through the tunnel into the Lower Districts after the docks investigation is complete.
