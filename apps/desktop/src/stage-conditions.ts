import { hiddenEntry } from "@d20/gm-core/sheet/conditions"
import { hasFled, isDead } from "@d20/gm-core/utils/turn-actors"
import { metres } from "@d20/gm-core/sheet/space"
import { spellDirection, spellSignature } from "@d20/gm-core/story/spell-visual"
import type { FigureCondition, LastingMagic, Stage } from "@d20/stage"
import { castIdFor } from "./scenes"

type Character = {
  id: string
  name: string
  dead?: true
  fled?: true
  conditions?: readonly { id: string; spell?: string; feature?: string }[]
  turnEffects?: readonly { id: string }[]
  position?: { x: number; y: number }
  master?: { id: string; spell: string; summoned?: true; dismissed?: true }
  spellEffects?: readonly { spell: string; choice?: string; away?: true; by?: string; expiresAtSeconds?: number; at?: { x: number; y: number }; to?: { x: number; y: number } }[]
}

// Only marks borne by the character count. A caster concentrating on Bless may have blessed someone else.
// Hiding uses the Invisible condition under SRD 5.2.1 without making the figure magically invisible,
// so only invisibility from a spell or class feature wears the veil shader.
export function figureConditions(c: Character): FigureCondition[] {
  if (isDead(c) || hasFled(c)) return []
  const marks = new Set<FigureCondition>()
  for (const entry of c.conditions ?? []) {
    const { id, spell } = entry
    if (id === "invisible") {
      if (!hiddenEntry(entry)) marks.add("invisible")
    } else if (id === "poisoned" || id === "stunned" || id === "petrified") {
      marks.add(id)
    }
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

// Rebuild only from the spell state the reader has reached. Rewinding,
// concentration loss and dismissal all remove entries without a wall clock.
export function activeMagic(cast: readonly { id: string }[], characters: readonly Character[], now = 0): LastingMagic[] {
  const result: LastingMagic[] = []
  const point = ({ x, y }: { x: number; y: number }): [number, number] => [metres(x), metres(y)]
  const summoned = new Set<string>()
  for (const c of characters) {
    const m = c.master
    if (!m?.summoned || m.dismissed || isDead(c) || hasFled(c) || figureConditions(c).includes("invisible")) continue
    const cue = spellSignature(m.spell)
    if (!cue) continue
    const bearer = castIdFor(cast, c)
    if (!bearer && !c.position) continue
    summoned.add(m.id + ":" + m.spell)
    result.push({
      key: "summon:" + c.id, kind: "summon", element: cue.element, mark: cue.mark,
      ...(bearer ? { bearer } : { at: point(c.position!) }),
    })
  }
  for (const c of characters) {
    const bearer = castIdFor(cast, c)
    for (const e of c.spellEffects ?? []) {
      if (e.expiresAtSeconds !== undefined && e.expiresAtSeconds <= now) continue
      const cue = spellSignature(e.spell)
      const direction = spellDirection(e.spell)
      const kind = direction?.lingering
      if (!cue || !kind || e.away || summoned.has(e.by + ":" + e.spell)) continue
      if (!e.at && (!bearer || isDead(c) || hasFled(c) || figureConditions(c).includes("invisible"))) continue
      if (kind === "wall" && !(e.at && e.to)) continue
      result.push({
        key: [c.id, e.by, e.spell].join(":"), kind, element: cue.element, mark: cue.mark,
        ...(e.at ? { at: point(e.at), to: e.to && point(e.to) } : { bearer }),
        ...(kind === "field" && direction.radius ? { radius: metres(direction.radius) } : {}),
      })
    }
  }
  return result
}
