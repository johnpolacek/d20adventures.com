import { spellById } from "@d20/srd/spells"
import { blockOf } from "../sheet/blocks"
import { spellsOf } from "../sheet/spells"
import type { LineBeat, StoryBeat, StoryBy } from "./beats"
import { phraseFor, type Tradition, TRADITIONS } from "./spell-phrases"

type Caster = { id: string } & Parameters<typeof spellsOf>[0]

// Whose tongue this caster says a spell in. A hero's is that of the class that gave them the spell. A creature's comes
// from its stat block: a druid's own, a prayer for one who casts by Wisdom, and otherwise the arcane. None for one
// whose Spellcasting is "requiring no spell components", such as an imp.
function traditionOf(caster: Caster, spellId: string): Tradition | undefined {
  if (caster.sheet) return TRADITIONS[spellsOf(caster).find((known) => known.spell.id === spellId)?.sourceClass ?? caster.sheet.class] ?? "arcane"
  const block = blockOf(caster)
  const casting = [...(block?.actions ?? []), ...(block?.bonusActions ?? [])].filter((action) => action.spellcasting)
  if (casting.some((action) => action.text?.includes("requiring no spell components"))) return undefined
  if (block?.id === "druid") return "wood"
  return casting.some((action) => action.spellcasting?.ability === "wis") ? "prayer" : "arcane"
}

/** The words this caster says for a spell, or none when it has no Verbal component or the caster needs no words. */
export function spellWordsOf(caster: Caster, spellId: string, components: { verbal: boolean } | undefined = spellById.get(spellId)?.components): string | undefined {
  const tradition = components?.verbal ? traditionOf(caster, spellId) : undefined
  return tradition && phraseFor(tradition, spellId)
}

/**
 * The caster's words as a line of theirs, told just before the spell. `components` are the cast's own, where a choice
 * shaped them (Subtle Spell has none to say). A hero whose player gave them words this round, in `story`, says only those.
 */
export function spokenCast(
  by: StoryBy,
  caster: Caster,
  spell: { id: string; components?: { verbal: boolean } },
  story: readonly StoryBeat[] = []
): LineBeat[] {
  const text = spellWordsOf(caster, spell.id, spell.components)
  if (!text || story.some((beat) => beat.kind === "line" && beat.by.step === "reply" && beat.speaker === caster.id && !beat.spell)) return []
  return [{ kind: "line", by, speaker: caster.id, text, spell: spell.id }]
}
