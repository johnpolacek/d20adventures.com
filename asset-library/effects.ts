import { EFFECT_KINDS, ELEMENTS, type EffectKind, type Element } from "@d20/gm-core/story/beats"
import { hasSpellVisualOverride, spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import { spells } from "@d20/srd/spells"

export const effectGroups = ["Spell Presets", "Divination", "Projectiles & Beams", "Auras & Areas", "Melee & Physical"] as const
export type EffectCard = {
  kind: EffectKind
  group: (typeof effectGroups)[number]
  name: string
  description: string
  spell?: string
  darts?: number
  element?: Element
  examples: string[]
}

const kinds: Record<EffectKind, [EffectCard["group"], string, Element?]> = {
  sense: ["Divination", "A low wave traces surfaces and leaves a hovering seal.", "arcane"],
  inspect: ["Divination", "Twin threads draw rune rings into alignment.", "arcane"],
  arrow: ["Projectiles & Beams", "An arrow, sling stone or thrown knife in flight."],
  bolt: ["Projectiles & Beams", "A bright spell flies from hand to target.", "arcane"],
  beam: ["Projectiles & Beams", "A sustained ray connects caster and target.", "lightning"],
  burst: ["Auras & Areas", "A flash expands into a ring of sparks.", "fire"],
  aura: ["Auras & Areas", "A luminous ward rises from a circle at the feet.", "radiant"],
  sparkles: ["Auras & Areas", "Motes gather and rise in a gentle spiral.", "nature"],
  mist: ["Auras & Areas", "A bank of smoke curls across the floor.", "shadow"],
  slash: ["Melee & Physical", "A sweeping cut leaves a crescent of light."],
  impact: ["Melee & Physical", "A close blow throws off sparks and debris."],
}
const presets: Readonly<Partial<Record<string, string>>> = {
  "detect-magic": "A violet pulse reveals an echo of magic.",
  identify: "Pearl and gold rings close around the object.",
  fireball: "Flame rolls out from the point of impact.",
  "ray-of-frost": "A lance of ice splinters on contact.",
  "lightning-bolt": "Forked lightning arcs across the floor.",
  "cure-wounds": "Warm stars drift up around the wounded.",
  "fog-cloud": "A pale cloud gathers around the target.",
  "magic-missile": "Three glowing darts fan out and curve toward their mark.",
}

const variants = EFFECT_KINDS.map((kind): EffectCard => {
  const [group, description, element] = kinds[kind]
  return { kind, group, description, element, name: kind[0].toUpperCase() + kind.slice(1), examples: [] }
})

// Start with every SRD spell, so a missing lookup still gets a row. Only featured spells need their own image.
export const spellCoverage = spells.map(({ id, name, school, level, projectiles }) => {
  const visual = spellVisualEffect(id)
  const base = variants.find((card) => card.kind === visual?.kind)
  const preset = presets[id]
  const card: EffectCard | undefined =
    visual && base ? { ...base, ...visual, name, spell: id, group: preset ? "Spell Presets" : base.group, description: preset ?? base.description, examples: [] } : undefined
  if (card && id === "magic-missile") card.darts = projectiles?.count
  if (card && base && !card.darts) base.examples.push(name)
  const mapping: "missing" | "explicit" | "default" = !card ? "missing" : hasSpellVisualOverride(id) ? "explicit" : "default"
  const keywords = [name, id, school, card?.kind, card?.element].join(" ").toLowerCase()
  return { id, name, school, level, card, mapping, featured: !!preset, keywords }
})
const bySpell = new Map(spellCoverage.map((entry) => [entry.id, entry]))
export const effectCards: EffectCard[] = [...Object.keys(presets).flatMap((id) => bySpell.get(id)?.card ?? []), ...variants]

export function effectImage(card: EffectCard) {
  return `/effects/${card.spell && presets[card.spell] ? card.spell : card.kind}.webp`
}

export function effectCard(effect?: string, spell?: string) {
  return (spell && bySpell.get(spell)?.card) || variants.find((c) => c.kind === effect)
}

export function effectElement(card: EffectCard, value?: string) {
  if (value === "steel" && !card.element) return undefined
  return ELEMENTS.find((e) => e === value) ?? card.element
}
export function effectQuery(card: EffectCard, element?: Element) {
  const p = new URLSearchParams({ tab: "effects", effect: card.kind, element: element ?? "steel" })
  if (card.spell) p.set("spell", card.spell)
  return p
}
