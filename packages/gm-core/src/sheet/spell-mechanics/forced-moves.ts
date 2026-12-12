import { spellById } from "@d20/srd/spells"
import { shovedTo } from "../floor-areas"
import { sameSide } from "../sides"
import { placedOf, type Point, within } from "../space"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"

/**
 * Spells that move a creature by force or carry their caster with no walk. A push stops at the first solid thing on
 * the floor in play and comes into the areas on its way (../floor-areas `shovedTo`, ../spell-rounds `areasForced`). A
 * teleport (`teleports`) crosses nothing, draws no Opportunity Attacks, and touches only an area it lands in.
 */

// "is pushed 10 feet away from you": the feet, from the spell's words.
const pushFeet = (description: string): number => Number(/pushed (\d+) feet away from you/.exec(description)?.[1] ?? 0)

/**
 * Thunderwave: "On a failed save, a creature takes 2d8 Thunder damage and is pushed 10 feet away from you." The
 * unsecured objects it pushes and its boom are the story's.
 */
export const thunderwave: SpellRules = {
  spells: ["thunderwave"],
  failedSave: (cast, target) => {
    const placed = (id: string) => cast.find(id) as (Castee & { position?: Point }) | undefined
    const from = placed(cast.caster.id)?.position
    const now = placed(target.id)
    const at = now?.position
    const feet = pushFeet(cast.spell.description)
    if (!from || !now || !at || now.dead || !feet) return
    cast.put({ ...now, position: shovedTo(cast.floor, cast.everyone(), at, from, feet) } as Castee)
    cast.facts.push(`${now.name} is pushed ${feet} feet away from ${cast.caster.name}.`)
  },
}

// "you teleport up to 30 feet": the feet, from the spell's words.
const MISTY_FEET = Number(/teleport up to (\d+) feet/.exec(spellById.get("misty-step")?.description ?? "")?.[1] ?? 30)

/** Misty Step: "you teleport up to 30 feet to an unoccupied space you can see." */
export const mistyStep: SpellRules = { spells: ["misty-step"], teleports: { feet: MISTY_FEET, sees: true } }

/**
 * Dimension Door: teleports the caster up to 500 feet (ignoring line of sight) and optionally brings one willing
 * creature within 5 feet along to a spot beside the destination (`cast.at` or caster's new position).
 */
export const dimensionDoor: SpellRules = {
  spells: ["dimension-door"],
  teleports: {},
  cast: (cast) => {
    const caster = cast.find(cast.caster.id) as (Castee & { position?: Point }) | undefined
    const allyId = cast.targets.find((id) => id !== cast.caster.id)
    const ally = allyId ? (cast.find(allyId) as (Castee & { position?: Point }) | undefined) : undefined
    if (!caster || !ally || ally.dead || !sameSide(caster, ally)) return
    const dest = cast.at ?? caster.position
    if (dest && ally.position && caster.position) {
      const fromCaster = placedOf(cast.caster as Castee & { position?: Point })
      const fromAlly = placedOf(ally)
      if (fromCaster && fromAlly && !within(fromCaster, fromAlly, 5)) return
      cast.put({ ...ally, position: { x: dest.x + 5, y: dest.y } } as Castee)
    }
    cast.facts.push(`${cast.caster.name} brings ${ally.name} along through Dimension Door.`)
  },
}
