import { spellEnded } from "../spell-effects"
import type { SpellRules } from "../spell-rules"

/**
 * Lasting boons whose words their data does not type. Beacon of Hope: Advantage on Wisdom saves and Death Saving Throws,
 * and each die of healing counts its most. Magic Weapon is the weapon's: its bonus adds to weapon attacks and damage
 * and not to spell attacks, +2 with a level 3 to 5 slot and +3 with level 6 or higher, ending any previous casting by
 * the same caster. Pass without Trace's aura is not measured. Warding Bond's is in ./wards.
 */
export const boons: SpellRules[] = [
  { spells: ["beacon-of-hope"], held: { saveAdvantage: ["wis", "death"], healsMost: true } },
  {
    spells: ["magic-weapon"],
    held: { weapon: true, unmeasured: true, amount: (slot) => (slot >= 6 ? 3 : slot >= 3 ? 2 : 1) },
    cast: (cast) => {
      for (const other of cast.everyone()) {
        if (cast.targets.includes(other.id) || !other.spellEffects?.some((effect) => effect.spell === "magic-weapon" && effect.by === cast.caster.id)) continue
        cast.put(spellEnded(other, (id) => id === "magic-weapon"))
        cast.facts.push(`${cast.caster.name} casts Magic Weapon again, and it ends on ${other.name}.`)
      }
    },
  },
  { spells: ["pass-without-trace"], held: { unmeasured: true } },
]
