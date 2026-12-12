import { spellById } from "@d20/srd/spells"
import { between, type Point } from "../space"
import { endConcentration, spellEnded } from "../spell-effects"
import { type CastContext, type SpellRules, type StaysRules, spellRule } from "../spell-rules"

/**
 * Light, Darkness, and Sight spells by SRD 5.2.1:
 * - Darkness (level 2): 15-ft-radius Sphere of magical Darkness (Darkvision can't see through it); dispels overlapping
 *   magical Bright/Dim Light created by a spell of level 2 or lower (Light, Dancing Lights).
 * - Daylight (level 3): 60-ft-radius Sphere of sunlight (Bright Light, plus 60 ft Dim Light); dispels overlapping
 *   magical Darkness created by a spell of level 3 or lower (Darkness).
 * - Darkvision (level 2): willing creature touched gains Darkvision 150 ft. for 8 hours.
 * - See Invisibility (level 2): caster sees Invisible creatures and objects as if visible for 1 hour.
 * - Light (cantrip): object touched sheds 20-ft Bright Light and 20-ft Dim Light for 1 hour; follows the holder and
 *   ends if cast again.
 */

type Positioned = { position?: Point }

const overlaps = (a: Point | undefined, radiusA: number, b: Point | undefined, radiusB: number): boolean => !a || !b || between(a, b) <= radiusA + radiusB + 1e-6

export function dispelMatching(
  cast: CastContext,
  radius: number,
  maxLevel: number,
  matches: (spellId: string, stays: StaysRules | undefined) => { radius: number } | undefined
) {
  const origin = cast.at ?? (cast.caster as Positioned).position
  let characters = [...cast.everyone()]
  for (const holder of [...characters]) {
    for (const effect of holder.spellEffects ?? []) {
      if (effect.by !== holder.id) continue
      const other = spellById.get(effect.spell)
      const stays = spellRule(effect.spell)?.stays
      if (!other) continue
      const hit = matches(other.id, stays)
      if (!hit) continue
      const level = effect.amount ?? other.level
      if (level > maxLevel) continue
      const otherPoint = stays?.light?.follows ? ((holder as Positioned).position ?? effect.at) : (effect.at ?? (holder as Positioned).position)
      if (!overlaps(origin, radius, otherPoint, hit.radius)) continue
      if (holder.concentration?.spell === other.id) {
        characters = endConcentration(characters, holder.id).characters
      } else {
        characters = characters.map((c) => (c.id === holder.id ? spellEnded(c, (id) => id === other.id) : c))
      }
      cast.facts.push(`${cast.spell.name} dispels ${holder.name}'s ${other.name}.`)
    }
  }
  for (const updated of characters) cast.put(updated)
}

/** Darkness: magical Darkness fills a 15-ft-radius Sphere; dispels overlapping level 2 or lower magical light. */
export const darkness: SpellRules = {
  spells: ["darkness"],
  held: { byCaster: true },
  stays: { obscures: "magical-darkness", area: () => ({ shape: "sphere", size: 15 }) },
  cast: (cast) => {
    dispelMatching(cast, 15, 2, (id, stays) => {
      if (stays?.light) return { radius: stays.light.dim }
      if (id === "dancing-lights") return { radius: 10 }
      return undefined
    })
  },
}

/** Daylight: sunlight fills a 60-ft-radius Sphere (+60 ft Dim Light); dispels overlapping level 3 or lower magical Darkness. */
export const daylight: SpellRules = {
  spells: ["daylight"],
  held: { byCaster: true },
  stays: { area: () => ({ shape: "sphere", size: 60 }), light: { bright: 60, dim: 120, sunlight: true } },
  cast: (cast) => {
    dispelMatching(cast, 60, 3, (_id, stays) => {
      if (stays?.obscures === "magical-darkness") return { radius: stays.area?.(2)?.size ?? 15 }
      return undefined
    })
  },
}

/** Darkvision: willing creature touched gains Darkvision with a range of 150 feet (read by ../sight). */
export const darkvisionSpell: SpellRules = {
  spells: ["darkvision"],
  held: {},
}

/** See Invisibility: caster sees Invisible creatures and objects as if visible (read by ../sight). */
export const seeInvisibility: SpellRules = {
  spells: ["see-invisibility"],
  held: { byCaster: true },
}

/** Light: touched object sheds 20-ft Bright Light and 20-ft Dim Light; moves with the caster and ends if cast again. */
export const lightSpell: SpellRules = {
  spells: ["light"],
  held: { byCaster: true },
  stays: { area: () => ({ shape: "sphere", size: 20 }), light: { bright: 20, dim: 40, follows: true } },
}

export const lightSpells: readonly SpellRules[] = [darkness, daylight, darkvisionSpell, seeInvisibility, lightSpell]
