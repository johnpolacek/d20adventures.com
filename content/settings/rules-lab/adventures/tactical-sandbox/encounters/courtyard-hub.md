---
id: "courtyard-hub"
type: "encounter"
title: "The Proving Courtyard"
settingId: "rules-lab"
adventureId: "tactical-sandbox"
sectionTitle: "Hub: Staging & Split-Party Routes"
objective: "Equip, test mounted movement or heavy load hauling, then enter any of the three tactical wings — together or split — and regroup to conclude."
lighting: "bright"
npcs:
  - id: "warhorse"
    side: "party"
    waits: true
    behavior: "Stands saddled by the mounting block, ready to serve as a trained controlled mount (Dash, Disengage, Dodge) for any hero who mounts up."
props:
  - id: "iron-supply-crate"
    label: "320-lb Iron Supply Crate"
    kind: "chest"
    armorClass: 19
    hitPoints: 40
    note: "A bolted iron supply crate weighing 320 lb — above a STR 18 hero's 270 lb Carrying Capacity, requiring Push/Drag/Lift (Speed capped at 5 ft) unless shared or lightened."
hotspots:
  - id: "cistern-stair"
    kind: "exit"
    label: "Flooded Cistern Stair"
    prompt: "Descend the wet stone stair into the Submerged Cistern"
    note: "Steps descend into chest-deep and then deep swimming water."
    to: "submerged-cistern"
    at: [-6, -4]
  - id: "ridge-gate"
    kind: "exit"
    label: "Parapet Ridge Gate"
    prompt: "Ride or march through the north gate onto the Parapet Ridge"
    note: "Wide stone archway leading to the two-tier cliffside parapet."
    to: "parapet-ridge"
    at: [0, -8]
  - id: "vault-passage"
    kind: "exit"
    label: "Shadowed Vault Passage"
    prompt: "Slip down the unlit corridor toward the Shadowed Vault"
    note: "Pitch-dark limestone gallery leading to the warded vault."
    to: "shadowed-vault"
    at: [6, -4]
transitionRules:
  - to: "sandbox-complete"
    focus: true
---

## Intro

A wide flagstone courtyard opens before three stone archways: a wet stair dropping toward the Submerged Cistern on the left, a broad gate opening onto the sunlit Parapet Ridge straight ahead, and an unlit limestone passage sloping down to the Shadowed Vault on the right.

Beside the mounting block stands a barded **Trained Warhorse**, and near the center flagstones sits a banded **320-lb Iron Supply Crate** stamped for heavy-haul drills.

## GM Notes

Hub encounter for the Level 5 Tactical Sandbox. Exercises:
- **Split-Party Exploration & Regrouping:** Heroes may leave together or split across the Submerged Cistern, Parapet Ridge, and Shadowed Vault, then reunite here before taking the `focus: true` exit to `sandbox-complete`.
- **Carrying Capacity & Push/Drag/Lift (SRD 5.2.1 p. 12/178):** The iron supply crate weighs 320 lb (above STR 18's 270 lb carry limit, within 540 lb push/drag/lift → Speed capped at 5 ft while moving it alone).
- **Mounted Movement (SRD 5.2.1 pp. 15–16):** Mounting or dismounting the trained warhorse within 5 ft costs half the rider's Speed; controlled mounts share Initiative and take Dash, Disengage, or Dodge.

## Transitions

- To [[encounter:submerged-cistern]] when one or more heroes descend the wet stair into the flooded cistern.
- To [[encounter:parapet-ridge]] when one or more heroes ride or march out onto the cliffside parapet ridge.
- To [[encounter:shadowed-vault]] when one or more heroes slip down the unlit corridor into the shadowed vault.
- To [[encounter:sandbox-complete]] when the full party regroups in the courtyard to conclude the tactical drill.
