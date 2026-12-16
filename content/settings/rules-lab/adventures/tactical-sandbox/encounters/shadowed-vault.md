---
id: "shadowed-vault"
type: "encounter"
title: "The Shadowed Vault"
settingId: "rules-lab"
adventureId: "tactical-sandbox"
sectionTitle: "Wing C: Darkness, Stealth & Arcane Lock"
objective: "Slip past or neutralize the patrolling sentry in pitch darkness, handle the warded vault door, and return to the courtyard."
lighting: "dark"
npcs:
  - id: "bandit-sentry"
    proactive: true
    behavior: "Patrols between the central stone pillars with a shuttered lantern, challenging anyone spotted outside cover and firing from behind masonry if stealth breaks."
    initialInitiative: 1
locks:
  - id: "vault-iron-door"
    label: "Warded Vault Iron Door"
    dc: 15
    forceDc: 18
    note: "A heavy iron vault door reinforced with a mechanical tumbler (Thieves' Tools DC 15) and subject to Arcane Lock / Knock tests (SRD 5.2.1 Arcane Lock cannot be unlocked nonmagically without password, Knock, or Dispel Magic)."
traps:
  - id: "vault-glyph-ward"
    label: "Explosive Rune Threshold Ward"
    hidden: true
    detectDc: 15
    detectSkills: ["investigation"]
    disarmDc: 15
    trigger: "tamper"
    springOnFailedDisarm: false
    effect:
      save: "dex"
      dc: 15
      damage:
        dice: "3d8"
        type: "fire"
        halfOnSuccess: true
secrets:
  - id: "vault-cipher-ledger"
    label: "Hidden Password Plaque"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "vault-gold"
        copper: 3000
      - id: "vault-plaque"
        pack:
          id: "vault-password-plaque"
          kind: "custom"
          name: "Etched Brass Password Plaque"
          description: "A small brass slip etched with the spoken Arcane Lock pass-phrase: 'Iron Keeps Silence.'"
          valueCp: 0
    summary: "Behind a loose pillar molding lies 30 gp and a brass plaque etched with the Arcane Lock password 'Iron Keeps Silence.'"
onLeave:
  - to: "courtyard-hub"
    set:
      sandbox.vaultOpened: true
---

## Intro

No torchlight reaches the sunken gallery below the courtyard. Thick stone pillars and recessed alcoves break the pitch-dark hall, while far down the corridor a hooded lantern bobs slowly past a heavy iron vault door faintly etched with abjuration chalk.

## GM Notes

Dedicated SRD 5.2.1 **Vision/Darkness, Mundane & Magical Light Sources, SRD Hide Action, Stealth Sightlines & Arcane Lock / Knock** encounter (pp. 11, 96–99, 110, 143, 183–187):
- **Darkness & Light:** Ambient lighting is `dark` (Heavily Obscured → Blinded without Darkvision or an active light source). Rowan carries a Hooded Lantern + Oil + Torches + Tinderbox; Sera carries *Light* and *Detect Magic*.
- **Stealth & Hide Action:** Recessed alcoves (`obscured: true`) and stone pillars give Three-Quarters/Total Cover for the SRD DC 15 DEX (Stealth) Hide action (granting the Invisible condition while hidden).
- **Warded Door & Trap:** The vault door (`vault-iron-door`) is guarded by a hidden Explosive Rune (`vault-glyph-ward`, Investigation DC 15 or *Detect Magic* / *Dispel Magic*). If sealed with *Arcane Lock*, SRD 5.2.1 forbids nonmagical picking — it opens via spoken password (`"Iron Keeps Silence"`), *Knock* (suppresses 10 min, 300-ft knock alerting the sentry), or *Dispel Magic*.

## Transitions

- To [[encounter:courtyard-hub]] when the heroes open the vault or withdraw back up the dark corridor to the courtyard.
