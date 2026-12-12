import type { SpellRules } from "../spell-rules"

/**
 * Mobility and Speed spells (SRD 5.2.1): Longstrider, Fly, Spider Climb, Jump, Expeditious Retreat.
 * Speed changes are read in ../space (`speedOf`, `climbOf`, `swimsFree`, `movementBudgetOf`) via ../late-rules.
 */

/**
 * Longstrider (SRD 5.2.1, p. 147): Action, Touch, 1 hour, no Concentration.
 * Target's Speed increases by 10 feet until the spell ends. Upcast adds 1 target per slot level above 1 (from SRD data).
 */
export const longstrider: SpellRules = {
  spells: ["longstrider"],
  held: { speedBonus: 10 },
}

/**
 * Fly (SRD 5.2.1, p. 131): Action, Touch, Concentration up to 10 minutes.
 * Target gains a 60-foot Fly Speed (crosses water free on a flat floor). Upcast adds 1 target per slot above 3.
 * Altitude, hovering, and falling if aloft when Concentration ends stay told.
 */
export const fly: SpellRules = {
  spells: ["fly"],
  held: { flySpeed: 60, hover: true },
}

/**
 * Spider Climb (SRD 5.2.1, p. 166): Action, Touch, Concentration up to 1 hour.
 * Target gains a Climb Speed equal to its Speed (climbs obstacles at no extra movement cost).
 * Moving across vertical surfaces and ceilings stays told on a flat floor.
 */
export const spiderClimb: SpellRules = {
  spells: ["spider-climb"],
  held: { climbSpeed: true },
}

/**
 * Jump (SRD 5.2.1, p. 144): Bonus Action, Touch, 1 minute, no Concentration.
 * Once on each of its turns, target can jump up to 30 feet by spending 10 feet of movement (+20 ft effective budget
 * when Speed is at least 10 ft, not doubled by Dash). Vertical height and clearing pits/gaps stay told.
 */
export const jump: SpellRules = {
  spells: ["jump"],
  held: { jumpBonus: 20 },
}

/**
 * Expeditious Retreat (SRD 5.2.1, p. 128): Bonus Action, Self, Concentration up to 10 minutes.
 * Caster takes the Dash action immediately when cast, and can take Dash again as a Bonus Action on later turns.
 */
export const expeditiousRetreat: SpellRules = {
  spells: ["expeditious-retreat"],
  held: { byCaster: true },
  again: { takes: "bonus-action", onlyLater: true },
  cast: (cast) => {
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    const without = (caster.turnEffects ?? []).filter((effect) => effect.id !== "dashed")
    cast.put({ ...caster, turnEffects: [...without, { id: "dashed", by: caster.id, turns: 1 }] })
    cast.facts.push(`${caster.name} takes the Dash action with Expeditious Retreat.`)
  },
  usedAgain: (cast) => {
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    const without = (caster.turnEffects ?? []).filter((effect) => effect.id !== "dashed")
    cast.put({ ...caster, turnEffects: [...without, { id: "dashed", by: caster.id, turns: 1 }] })
    cast.facts.push(`${caster.name} uses Expeditious Retreat as a Bonus Action to Dash.`)
  },
}

export const mobilitySpells: readonly SpellRules[] = [longstrider, fly, spiderClimb, jump, expeditiousRetreat]
