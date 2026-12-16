import { hasFled, isDead } from "@d20/gm-core/utils/turn-actors"
import type { FigureCondition, Stage } from "@d20/stage"
import { castIdFor } from "./scenes"

type Character = {
  id: string
  name: string
  dead?: true
  fled?: true
  conditions?: readonly { id: string; spell?: string }[]
  turnEffects?: readonly { id: string }[]
  spellEffects?: readonly { spell: string; choice?: string; away?: true }[]
}

// Only marks borne by the character count. A caster concentrating on Bless may have blessed someone else.
export function figureConditions(c: Character): FigureCondition[] {
  if (isDead(c) || hasFled(c)) return []
  const marks = new Set<FigureCondition>()
  for (const { id, spell } of c.conditions ?? []) {
    if (id === "invisible" || id === "poisoned" || id === "stunned" || id === "petrified") marks.add(id)
    if (id === "restrained" && spell === "freezing-sphere") marks.add("frozen")
  }
  if (c.turnEffects?.some((effect) => effect.id === "burning")) marks.add("burning")
  for (const { spell, choice } of c.spellEffects ?? []) {
    if (spell === "bless") marks.add("blessed")
    if (spell === "ray-of-frost") marks.add("frozen")
    if (spell === "heat-metal" && choice === "burning") marks.add("burning")
    if (spell === "faerie-fire" || spell === "shining-smite" || spell === "starry-wisp") marks.delete("invisible")
  }
  return [...marks]
}

// Replace the whole snapshot, including slots vacated by an exit or a rewind.
export function syncFigureConditions(stage: Pick<Stage, "cast" | "setConditions">, characters: readonly Character[]) {
  const byCast = new Map<string, FigureCondition[]>()
  for (const c of characters) {
    const id = castIdFor(stage.cast, c)
    if (id) byCast.set(id, figureConditions(c))
  }
  for (const { id } of stage.cast) stage.setConditions(id, byCast.get(id) ?? [])
}
