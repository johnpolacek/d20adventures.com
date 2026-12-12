import { damageTaken, defensesOf, rollDamage } from "../attack"
import { placedOf, type Point, within } from "../space"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"

/**
 * Spells that change later attack rolls or carry combat riders in words their data does not type,
 * plus Ice Knife's 5-foot Cold explosion around its target.
 */
export const attackRiders: SpellRules[] = [
  // "The next attack roll made against it before the end of your next turn has Advantage."
  { spells: ["guiding-bolt"], held: { attacked: "advantage", once: true } },
  // Faerie Fire: "For the duration, objects and affected creatures shed Dim Light in a 10-foot radius and can't benefit
  // from the Invisible condition. Attack rolls against an affected creature or object have Advantage if the attacker can see it."
  {
    spells: ["faerie-fire"],
    held: {
      attackedFrom: (attacker) => ((attacker.conditions ?? []).some((entry) => entry.id === "blinded") ? undefined : "advantage"),
      revealsInvisible: true,
      light: { bright: 0, dim: 10 },
    },
  },
  // Shining Smite: "Until the spell ends, the target sheds Bright Light in a 5-foot radius, attack rolls against it
  // have Advantage, and it can't benefit from the Invisible condition."
  { spells: ["shining-smite"], held: { attacked: "advantage", revealsInvisible: true, light: { bright: 5, dim: 5 } } },
  // "It has Disadvantage on the next attack roll it makes before the end of its next turn."
  { spells: ["vicious-mockery"], held: { attacks: "disadvantage", once: true, turns: 1 } },
  // Blur: "any creature has Disadvantage on attack rolls against you." Blindsight and Truesight are not read.
  { spells: ["blur"], held: { attacked: "disadvantage" } },
  // Chill Touch: "On a hit, the target takes 1d10 Necrotic damage, and it can't regain Hit Points until the end of your next turn."
  { spells: ["chill-touch"], held: { noHealing: true, turns: 1 } },
  // Shocking Grasp: "On a hit, the target takes 1d8 Lightning damage, and it can't make Opportunity Attacks until the start of its next turn."
  { spells: ["shocking-grasp"], held: { noOpportunityAttacks: true, turns: 1 } },
  // Ray of Frost: "On a hit, it takes 1d8 Cold damage, and its Speed is reduced by 10 feet until the start of your next turn."
  { spells: ["ray-of-frost"], held: { speedBonus: -10, turns: 1 } },
  // Starry Wisp: "On a hit, the target takes 1d8 Radiant damage, and until the end of your next turn, it emits Dim Light
  // in a 10-foot radius and can't benefit from the Invisible condition."
  { spells: ["starry-wisp"], held: { revealsInvisible: true, light: { bright: 0, dim: 10 }, turns: 1 } },
  // Ice Knife: "Hit or miss, the shard then explodes. The target and each creature within 5 feet of it must succeed on
  // a Dexterity saving throw or take 2d6 Cold damage (+1d6 per slot level above 1)."
  {
    spells: ["ice-knife"],
    savedAtCast: () => false,
    cast: (cast) => {
      const primaryId = cast.targets[0]
      if (!primaryId) return
      const primary = cast.find(primaryId) as (Castee & { position?: Point }) | undefined
      if (!primary) return
      const center = placedOf(primary)
      const blastIds = center
        ? cast
            .everyone()
            .filter((other) => {
              if (other.dead) return false
              if (other.id === primary.id) return true
              const placed = placedOf(other as Castee & { position?: Point })
              return !!placed && within(center, placed, 5)
            })
            .map((other) => other.id)
        : cast.namedTargets.filter((id) => !cast.find(id)?.dead)
      if (!blastIds.length) return
      const dice = `${1 + cast.slot}d6`
      const rolled = rollDamage([{ dice, type: "cold" }], cast.roll)
      for (const id of blastIds) {
        const target = cast.find(id)
        if (!target || target.dead) continue
        const full = damageTaken(rolled, defensesOf(target))
        const thrown = cast.save(target, "dex", { damage: full })
        const verdict = `${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the saving throw against ${cast.caster.name}'s ${cast.spell.name} (${thrown.total} against DC ${cast.casting.saveDc})`
        if (!thrown.success) {
          const dealt = cast.hurt(id, rolled)
          cast.facts.push(`${verdict} and takes ${dealt?.amount ?? 0} cold damage. ${cast.standing(cast.find(id) ?? target, dealt?.fate)}`.trim())
        } else {
          cast.facts.push(`${verdict} and takes no damage.`)
        }
      }
    },
  },
]
