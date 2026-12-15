import { magicItemById } from "@d20/srd/magic-items"
import { spellById } from "@d20/srd/spells"
import { itemName } from "../items"
import { sameSide } from "../sides"
import { between, type Point } from "../space"
import { withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * Phase 2.2 SRD 5.2.1 Spells: Locks/Traps, Detection/Identification, Surfaces, Dialogue, and Mind/Scrying (19 spells).
 *
 * Strictly verified against SRD 5.2.1:
 * - Arcane Lock (p. 110): cannot be unlocked by any nonmagical means (no 2014 +10 DC); designated openers + password within 5 ft (1 min).
 * - Knock (p. 143): unlocks mundane lock/bars, suppresses Arcane Lock for 10 min, emits 300-ft audible knock.
 * - Alarm (p. 107), Find Traps (p. 131), Arcanist's Magic Aura (p. 110).
 * - Detect Magic (p. 123), Identify (p. 142), Detect Evil and Good (p. 123), Detect Poison and Disease (p. 123),
 *   Purify Food and Drink (p. 157), Locate Creature (p. 145), Locate Object (p. 145), Locate Animals or Plants (p. 144).
 * - Create or Destroy Water (p. 121), Speak with Animals (p. 164), Speak with Dead (p. 164), Speak with Plants (p. 164),
 *   Detect Thoughts (p. 123), Scrying (p. 160).
 */

const posOf = (c: Castee): Point | undefined => (c as { position?: Point }).position
const withinFeet = (a: Castee, b: Castee, maxFt: number): boolean => {
  const pa = posOf(a)
  const pb = posOf(b)
  return !pa || !pb || between(pa, pb) <= maxFt + 0.5
}

const isDivinationHidden = (c: Castee): boolean =>
  !!c.spellEffects?.some((e) => e.spell === "nondetection" || e.spell === "mind-blank" || e.spell === "sequester")

const DETECT_EVIL_GOOD_TYPES = new Set(["aberration", "celestial", "elemental", "fey", "fiend", "undead"])

/** Arcane Lock (L2, p. 110): seals a door/window/gate/container/hatch; cannot be unlocked by any nonmagical means. */
export const arcaneLockSpell: SpellRules = {
  spells: ["arcane-lock"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(
      `${cast.caster.name} seals the touched door or container with Arcane Lock (cannot be unlocked by any nonmagical means; opens only for designated creatures, spoken password within 5 ft for 1 min, Knock, or Dispel Magic).`
    )
  },
}

/** Knock (L2, p. 143): unlocks one mundane lock/bar or suppresses Arcane Lock for 10 minutes; loud knock audible to 300 ft. */
export const knockSpell: SpellRules = {
  spells: ["knock"],
  cast: (cast) => {
    cast.facts.push(
      `${cast.caster.name} casts Knock — a loud knock audible up to 300 feet away rings out as one lock or mundane bar unlocks (or an Arcane Lock is suppressed for 10 minutes).`
    )
  },
}

/** Alarm (L1, Ritual, 8 hr, p. 107): wards a door, window, or up to 20-ft Cube; alerts caster (audible or mental) on non-designated entry. */
export const alarmSpell: SpellRules = {
  spells: ["alarm"],
  choice: { values: ["mental", "audible"] as const, field: "spellChoice", words: "Alarm mode: mental (ping within 1 mile) or audible (hand bell within 60 ft)" },
  held: { byCaster: true },
  stays: {
    area: () => ({ shape: "cube", size: 20 }),
    when: ["enter"],
    touches: ({ round, area, creature }) => {
      const caster = round.find(area.by)
      if (!caster || creature.id === caster.id || sameSide(caster, creature)) return
      const mode = area.effect.choice ?? "mental"
      round.tell(
        caster.id,
        area.spell.name,
        mode === "audible"
          ? `Alarm rings loudly (audible within 60 ft) as ${creature.name} enters the warded area!`
          : `Mental Alarm pings ${caster.name} as ${creature.name} enters the warded area!`
      )
    },
  },
}

/** Find Traps (L2, Instant, 120 ft, p. 131): senses presence and general nature of any trap in LOS within 120 ft (not exact location). */
export const findTrapsSpell: SpellRules = {
  spells: ["find-traps"],
  cast: (cast) => {
    cast.facts.push(
      `${cast.caster.name} scans within 120 feet of line of sight with Find Traps (revealing the presence and general nature of any magical or mechanical trap, though not its exact location).`
    )
  },
}

/** Arcanist's Magic Aura (L2, 24 hr, p. 110): applies Mask (creature type) or False Aura (school/nonmagical) read by detection spells. */
export const arcanistsMagicAuraSpell: SpellRules = {
  spells: ["arcanists-magic-aura"],
  choice: {
    values: ["nonmagical", "abjuration", "conjuration", "divination", "enchantment", "evocation", "illusion", "necromancy", "transmutation", "mask"] as const,
    field: "spellChoice",
    words: "False Aura school/nonmagical or Mask effect for Arcanist's Magic Aura",
  },
  held: { rested: (effect) => effect },
  cast: (cast) => {
    const mode = cast.choice ?? "nonmagical"
    cast.facts.push(`${cast.caster.name} places Arcanist's Magic Aura (${mode}) for 24 hours, altering how Divination spells read the target.`)
  },
}

/** Detect Magic (L1, Ritual, Conc 10 min, 30 ft, p. 123): scans magic items, active spells/areas, and schools within 30 ft. */
export const detectMagicSpell: SpellRules = {
  spells: ["detect-magic"],
  held: { byCaster: true },
  cast: (cast) => {
    const findings: string[] = []
    for (const other of cast.everyone()) {
      if (other.dead || isDivinationHidden(other) || !withinFeet(cast.caster, other, 30)) continue
      const falseAura = other.spellEffects?.find((e) => e.spell === "arcanists-magic-aura")?.choice
      if (falseAura === "nonmagical") continue
      if (falseAura && falseAura !== "mask") {
        findings.push(`${other.name} radiates ${falseAura} magic`)
      }
      for (const eff of other.spellEffects ?? []) {
        if (eff.spell === "detect-magic" || eff.spell === "arcanists-magic-aura") continue
        const sp = spellById.get(eff.spell)
        if (sp) findings.push(`${other.name} bears ${sp.name} (${sp.school})`)
      }
      for (const owned of other.sheet?.items ?? []) {
        const mi = magicItemById.get(owned.id)
        if (mi) findings.push(`${other.name} carries ${itemName(owned)} (${mi.rarity} magic item)`)
      }
    }
    cast.facts.push(
      findings.length
        ? `${cast.caster.name}'s Detect Magic senses within 30 feet: ${findings.join("; ")}.`
        : `${cast.caster.name} casts Detect Magic (30-ft aura sense active for 10 min; no creature-borne magical auras currently detected within 30 ft).`
    )
  },
}

/** Identify (L1, Ritual, 1 min, Touch, p. 142): reveals full properties/charges/attunement of a magic item or active spells on a creature. */
export const identifySpell: SpellRules = {
  spells: ["identify"],
  cast: (cast) => {
    const reports: string[] = []
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target) continue
      const active = (target.spellEffects ?? []).map((e) => spellById.get(e.spell)?.name ?? e.spell)
      const items = (target.sheet?.items ?? []).map((owned) => {
        const mi = magicItemById.get(owned.id)
        return `${itemName(owned)}${mi?.attunement ? " (requires Attunement)" : ""}`
      })
      if (active.length) reports.push(`${target.name} is affected by: ${active.join(", ")}`)
      if (items.length) reports.push(`${target.name}'s magic items identified: ${items.join(", ")}`)
    }
    cast.facts.push(
      reports.length
        ? `${cast.caster.name} casts Identify: ${reports.join("; ")}.`
        : `${cast.caster.name} casts Identify, learning the touched object's full magical properties, activation, charges, and attunement requirements.`
    )
  },
}

/** Detect Evil and Good (L1, Conc 10 min, 30 ft, p. 123): senses Aberration/Celestial/Elemental/Fey/Fiend/Undead and Hallow within 30 ft. */
export const detectEvilAndGoodSpell: SpellRules = {
  spells: ["detect-evil-and-good"],
  held: { byCaster: true },
  cast: (cast) => {
    const sensed: string[] = []
    for (const other of cast.everyone()) {
      if (other.id === cast.caster.id || other.dead || isDivinationHidden(other) || !withinFeet(cast.caster, other, 30)) continue
      const ctype = creatureTypeOf(other)
      if (DETECT_EVIL_GOOD_TYPES.has(ctype)) sensed.push(`${other.name} (${ctype})`)
      if (other.spellEffects?.some((e) => e.spell === "hallow")) sensed.push(`Hallow area near ${other.name}`)
    }
    cast.facts.push(
      sensed.length
        ? `${cast.caster.name}'s Detect Evil and Good senses within 30 feet: ${sensed.join(", ")}.`
        : `${cast.caster.name} casts Detect Evil and Good (no Aberrations, Celestials, Elementals, Fey, Fiends, Undead, or Hallow detected within 30 ft).`
    )
  },
}

/** Detect Poison and Disease (L1, Ritual, Conc 10 min, 30 ft, p. 123): senses poisons, venomous creatures, and magical contagions within 30 ft. */
export const detectPoisonAndDiseaseSpell: SpellRules = {
  spells: ["detect-poison-and-disease"],
  held: { byCaster: true },
  cast: (cast) => {
    const sensed: string[] = []
    for (const other of cast.everyone()) {
      if (other.dead || !withinFeet(cast.caster, other, 30)) continue
      if (other.conditions?.some((c) => c.id === "poisoned")) sensed.push(`${other.name} (Poisoned)`)
      if (other.spellEffects?.some((e) => e.spell === "contagion")) sensed.push(`${other.name} (Contagion)`)
      if (other.sheet?.coated && Object.keys(other.sheet.coated).length > 0) sensed.push(`${other.name} (poison-coated weapon)`)
    }
    cast.facts.push(
      sensed.length
        ? `${cast.caster.name}'s Detect Poison and Disease senses within 30 feet: ${sensed.join(", ")}.`
        : `${cast.caster.name} casts Detect Poison and Disease (sensing poisons, venomous creatures, and contagions within 30 ft).`
    )
  },
}

/** Purify Food and Drink (L1, Ritual, 10 ft, 5-ft Sphere, p. 157): removes poison and rot from nonmagical food and drink. */
export const purifyFoodAndDrinkSpell: SpellRules = {
  spells: ["purify-food-and-drink"],
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Purify Food and Drink, cleansing all nonmagical food and drink in a 5-foot-radius Sphere of poison and rot.`)
  },
}

/** Locate Creature (L4, Conc 1 hr, 1,000 ft, p. 145): senses direction to a familiar creature within 1,000 ft (blocked by Nondetection / running water). */
export const locateCreatureSpell: SpellRules = {
  spells: ["locate-creature"],
  held: { byCaster: true },
  cast: (cast) => {
    const found: string[] = []
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (isDivinationHidden(target)) {
        found.push(`${target.name} is shielded from Divination`)
      } else if (withinFeet(cast.caster, target, 1000)) {
        found.push(`${target.name} is located within 1,000 feet`)
      }
    }
    cast.facts.push(
      found.length
        ? `${cast.caster.name} casts Locate Creature: ${found.join("; ")}.`
        : `${cast.caster.name} casts Locate Creature (senses the direction of the named familiar creature within 1,000 ft unless blocked by running water or Nondetection).`
    )
  },
}

/** Locate Object (L2, Conc 10 min, 1,000 ft, p. 145): senses direction to a familiar or nearest object of a kind within 1,000 ft (blocked by lead). */
export const locateObjectSpell: SpellRules = {
  spells: ["locate-object"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Locate Object (senses direction to the described object within 1,000 ft unless blocked by lead).`)
  },
}

/** Locate Animals or Plants (L2, Ritual, 5 miles, p. 144): learns direction and distance to the closest Beast or Plant of a kind within 5 miles. */
export const locateAnimalsOrPlantsSpell: SpellRules = {
  spells: ["locate-animals-or-plants"],
  cast: (cast) => {
    const matches = cast.everyone().filter((c) => !c.dead && ["beast", "plant"].includes(creatureTypeOf(c)))
    cast.facts.push(
      matches.length
        ? `${cast.caster.name} casts Locate Animals or Plants (nearby: ${matches.map((m) => m.name).join(", ")}).`
        : `${cast.caster.name} casts Locate Animals or Plants, learning direction and distance to the nearest matching Beast or Plant within 5 miles.`
    )
  },
}

/** Create or Destroy Water (L1, 30 ft, p. 121): creates 10 gal / 30-ft rain (extinguishing open flames & wetting surfaces) or destroys water/fog in 30-ft Cube. */
export const createOrDestroyWaterSpell: SpellRules = {
  spells: ["create-or-destroy-water"],
  choice: { values: ["create", "destroy"] as const, field: "spellChoice", words: "Create Water (10 gal / rain dousing flames) or Destroy Water (destroys 10 gal / 30-ft fog)" },
  cast: (cast) => {
    const extra = Math.max(0, cast.slot - 1)
    const gallons = 10 + extra * 10
    const cube = 30 + extra * 5
    const mode = cast.choice ?? "create"
    cast.facts.push(
      mode === "destroy"
        ? `${cast.caster.name} casts Destroy Water, evaporating up to ${gallons} gallons of water or dispersing fog in a ${cube}-foot Cube.`
        : `${cast.caster.name} casts Create Water, conjuring ${gallons} gallons of clean water or rain in a ${cube}-foot Cube (extinguishing exposed flames and wetting surfaces).`
    )
  },
}

/** Speak with Animals (L1, Ritual, 10 min, p. 164): comprehend and verbally communicate with Beasts and use Influence checks with them. */
export const speakWithAnimalsSpell: SpellRules = {
  spells: ["speak-with-animals"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Speak with Animals (can converse with and use Influence checks on Beasts for 10 minutes).`)
  },
}

/** Speak with Dead (L3, 10 min, p. 164): animates a corpse with a mouth for up to 5 questions; same corpse cannot be targeted again for 10 days. */
export const speakWithDeadSpell: SpellRules = {
  spells: ["speak-with-dead"],
  held: { byCaster: true, amount: () => 5 },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Speak with Dead (corpse answers up to 5 questions; 10-day cooldown begins for this corpse).`)
  },
}

/** Speak with Plants (L3, 10 min, 30-ft Emanation, p. 164): imbues plants with communication and clears or creates plant Difficult Terrain. */
export const speakWithPlantsSpell: SpellRules = {
  spells: ["speak-with-plants"],
  choice: { values: ["clear-terrain", "difficult-terrain", "commune"] as const, field: "spellChoice", words: "Speak with Plants mode: clear-terrain, difficult-terrain, or commune" },
  held: { byCaster: true },
  stays: { area: () => ({ shape: "emanation", size: 30 }) },
  cast: (cast) => {
    const mode = cast.choice ?? "commune"
    cast.facts.push(
      mode === "difficult-terrain"
        ? `${cast.caster.name} casts Speak with Plants, turning natural vegetation in a 30-foot Emanation into Difficult Terrain for 10 minutes.`
        : mode === "clear-terrain"
          ? `${cast.caster.name} casts Speak with Plants, parting plant Difficult Terrain into normal terrain within a 30-foot Emanation.`
          : `${cast.caster.name} casts Speak with Plants, conversing with plants within 30 feet for 10 minutes.`
    )
  },
}

/** Detect Thoughts (L2, Conc 1 min, 30 ft, p. 123): Sense Thoughts / Read Surface Thoughts, or Deep Probe (WIS save; target knows on probe). */
export const detectThoughtsSpell: SpellRules = {
  spells: ["detect-thoughts"],
  choice: { values: ["surface", "probe"] as const, field: "spellChoice", words: "Detect Thoughts mode: surface (no save) or probe (WIS save to delve deeper)" },
  held: { byCaster: true },
  again: { takes: "action", reach: 30 },
  savedAtCast: () => false,
  cast: (cast) => {
    const mode = cast.choice ?? "surface"
    if (mode !== "probe" || !cast.targets.length) {
      cast.facts.push(`${cast.caster.name} casts Detect Thoughts (sensing thinking creatures and reading surface thoughts within 30 feet).`)
      return
    }
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (isDivinationHidden(target)) {
        cast.facts.push(`${target.name}'s mind is shielded from Detect Thoughts.`)
        continue
      }
      const thrown = cast.save(target, "wis", {})
      cast.facts.push(
        thrown.success
          ? `${target.name} SUCCEEDS on the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against Detect Thoughts' deep probe — the spell ends and ${target.name} knows ${cast.caster.name} probed their mind.`
          : `${target.name} FAILS the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against Detect Thoughts — ${cast.caster.name} gains deep insight into their reasoning, emotions, and motivations (${target.name} knows their mind is probed).`
      )
    }
  },
  usedAgain: (cast) => {
    const mode = cast.choice ?? "surface"
    if (mode !== "probe") {
      cast.facts.push(`${cast.caster.name} shifts Detect Thoughts to read another creature's surface thoughts within 30 feet.`)
      return
    }
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const thrown = cast.save(target, "wis", {})
      cast.facts.push(
        thrown.success
          ? `${target.name} SUCCEEDS on the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against Detect Thoughts' probe, ending the spell.`
          : `${target.name} FAILS the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against Detect Thoughts' deep probe.`
      )
    }
  },
}

const SCRYING_MODIFIERS: Readonly<Record<string, number>> = {
  secondhand: 5,
  firsthand: 0,
  familiar: -5,
  likeness: -2,
  possession: -4,
  bodypart: -10,
}

/**
 * Scrying (L5, 10 min cast, Conc 10 min, p. 160): WIS save modified by familiarity/connection
 * (secondhand +5, firsthand 0, familiar -5, likeness -2, possession -4, bodypart -10);
 * on failure creates an Invisible sensor within 10 ft of target; on success target is immune for 24 hours.
 */
export const scryingSpell: SpellRules = {
  spells: ["scrying"],
  choice: {
    values: ["secondhand", "firsthand", "familiar", "likeness", "possession", "bodypart"] as const,
    field: "spellChoice",
    words: "Scrying familiarity/connection: secondhand (+5), firsthand (0), familiar (-5), likeness (-2), possession (-4), or bodypart (-10)",
  },
  held: { byCaster: true },
  savedAtCast: () => false,
  cast: (cast) => {
    const modKey = cast.choice ?? "firsthand"
    const saveMod = SCRYING_MODIFIERS[modKey] ?? 0
    if (!cast.targets.length) {
      cast.facts.push(`${cast.caster.name} casts Scrying on a known location, creating an Invisible sensory orb for 10 minutes.`)
      return
    }
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (isDivinationHidden(target)) {
        cast.facts.push(`${target.name} is shielded from Scrying by Divination protection.`)
        continue
      }
      const thrown = cast.save(target, "wis", {})
      const adjustedTotal = thrown.total + saveMod
      const success = adjustedTotal >= thrown.dc
      cast.facts.push(
        success
          ? `${target.name} SUCCEEDS on the Wisdom save (${adjustedTotal} vs DC ${thrown.dc}, ${modKey} mod ${saveMod >= 0 ? `+${saveMod}` : saveMod}) against Scrying and cannot be targeted again for 24 hours.`
          : `${target.name} FAILS the Wisdom save (${adjustedTotal} vs DC ${thrown.dc}, ${modKey} mod ${saveMod >= 0 ? `+${saveMod}` : saveMod}) against Scrying — an Invisible sensory orb forms within 10 feet of ${target.name} for 10 minutes.`
      )
    }
  },
}

export const explorationDivinationSpells: readonly SpellRules[] = [
  arcaneLockSpell,
  knockSpell,
  alarmSpell,
  findTrapsSpell,
  arcanistsMagicAuraSpell,
  detectMagicSpell,
  identifySpell,
  detectEvilAndGoodSpell,
  detectPoisonAndDiseaseSpell,
  purifyFoodAndDrinkSpell,
  locateCreatureSpell,
  locateObjectSpell,
  locateAnimalsOrPlantsSpell,
  createOrDestroyWaterSpell,
  speakWithAnimalsSpell,
  speakWithDeadSpell,
  speakWithPlantsSpell,
  detectThoughtsSpell,
  scryingSpell,
]
