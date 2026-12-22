import { spellDirection } from "@d20/gm-core/story/spell-visual"
import { FIREBALL_RADIUS } from "@d20/stage/fireball"
import type { LastingMagic, Stage } from "@d20/stage"
import { effectFields, type EffectCard } from "./effects"
import type { Fields } from "./types"

// The preview starts with a facing pair from each shipped encounter.
export const combatScenes = [
  { id: "stones", name: "Old Standing Stones", staging: "the-midnight-summons/meeting-at-the-stones", caster: "wollandora", target: "thalbern" },
  { id: "cabin", name: "Riverboat cabin", staging: "covert-cargo/battle-on-the-boat", caster: "lyra", target: "npcs-1749163978757" },
  { id: "forest", name: "Valkarr Forest Trail", staging: "the-midnight-summons/owlbear-confrontation", caster: "thalbern", target: "owlbear" },
] as const
export type CombatScene = (typeof combatScenes)[number]
export const combatScene = (id?: string) => combatScenes.find((s) => s.id === id) ?? combatScenes[0]
export const combatOutcome = (outcome?: string) => (outcome === "crit" || outcome === "miss" || outcome === "block" || outcome === "ward" || outcome === "fall" ? outcome : "hit")
export type CombatOutcome = ReturnType<typeof combatOutcome>

export function readAim(value?: string): AimPoint | undefined {
  if (!value) return
  const parts = value.split(",")
  if (parts.length !== 2 || parts.some(s => !s.trim() || !Number.isFinite(Number(s)) || Math.abs(Number(s)) > 100)) return
  return [Number(parts[0]), Number(parts[1])]
}

export function combatFields(card: EffectCard, scene: CombatScene, reverse: boolean, outcome: CombatOutcome,
  options: { split?: boolean; fixed?: boolean; aim?: AimPoint; tier?: string } = {}): Fields {
  return {
    ...effectFields(card, card.element),
    view: "combat",
    scene: scene === combatScenes[0] ? undefined : scene.id,
    swap: reverse ? "1" : undefined,
    outcome: outcome === "hit" ? undefined : outcome,
    split: options.split && card.darts && scene.id === "cabin" ? "1" : undefined,
    camera: options.fixed ? "fixed" : undefined,
    aim: options.aim && canAim(card) ? options.aim.map(n => n.toFixed(2)).join(",") : undefined,
    tier: options.tier && ["ultra", "high", "mobile"].includes(options.tier) ? options.tier : undefined,
  }
}

export type AimPoint = [number, number]
export const secondTarget = "npcs-1749181492795" // Silas, opposite Lyra in the cabin
export const canAim = (card: EffectCard) => {
  const aim = spellDirection(card.spell)?.aim
  return aim === "point" || aim === "direction"
}

export function previewAim(stage: Pick<Stage, "castAt">, caster: string, target: string, fraction = 0.76): AimPoint {
  const a = stage.castAt(caster), b = stage.castAt(target)
  return [a.x + (b.x - a.x) * fraction, a.z + (b.z - a.z) * fraction]
}

export function previewMagic(stage: Pick<Stage, "castAt">, card: EffectCard, caster: string, target: string, point?: AimPoint): LastingMagic[] {
  const d = spellDirection(card.spell)
  if (!card.spell || !card.signature || !card.element || !d?.lingering) return []
  const spec: LastingMagic = { key: card.spell, kind: d.lingering, element: card.element, mark: card.signature.mark }
  if (spec.kind === "wall") {
    const [x, z] = point ?? previewAim(stage, caster, target, 0.5)
    const a = stage.castAt(caster), b = stage.castAt(target)
    // Turn the short demonstration wall partway toward the two-shot.
    const angle = Math.atan2(b.z - a.z, b.x - a.x) + 0.74
    const half = Math.min(1.9, Math.hypot(b.z - a.z, b.x - a.x) * 0.53)
    const dx = half * Math.cos(angle), dz = half * Math.sin(angle)
    return [{ ...spec, at: [x - dx, z - dz], to: [x + dx, z + dz] }]
  }
  if (d.aim === "point") return [{ ...spec, at: point ?? previewAim(stage, caster, target), radius: spec.kind === "field" ? 1.6 : undefined }]
  return [{ ...spec, bearer: d.aim === "self" ? caster : target }]
}

type PreviewStage = Pick<Stage, "effect"> & Partial<Pick<Stage, "setMagic" | "setDown" | "castAt">>
export function castPreview(
  stage: PreviewStage, card: EffectCard, caster: string, target: string, outcome: CombatOutcome,
  options: { point?: AimPoint; split?: boolean; cinematic?: boolean; magic?: LastingMagic[] } = {}
) {
  const direction = spellDirection(card.spell)
  const to = direction?.aim === "self" ? undefined : options.point ?? target
  const darts = card.darts ? Array.from({ length: card.darts }, (_, i) => options.split && i % 2 ? secondTarget : target) : undefined
  const miss = outcome === "miss" || outcome === "block" || outcome === "ward"
  // This two-person demonstration supplies a hit for each participant
  // caught in the blast. In play the GM supplies the actual damage list.
  const point = options.point
  const castAt = stage.castAt?.bind(stage)
  const victims = card.spell === "fireball" && point && castAt && !miss
    ? [caster, target].filter(id => {
        const { x, z } = castAt(id)
        return Math.hypot(x - point[0], z - point[1]) <= FIREBALL_RADIUS
      })
    : undefined
  if (outcome === "fall") stage.setDown?.(target, false, true)
  return stage.effect(card.kind, caster, to, card.element, {
    signature: card.signature,
    victims,
    using: card.name,
    darts,
    miss,
    blocked: outcome === "ward" ? "ward" : outcome === "block",
    cinematic: options.cinematic,
    gentle: !!direction && !direction.harmful && outcome === "hit",
    outcome: outcome === "crit" ? "crit" : undefined,
    onRelease: () => stage.setMagic?.(options.magic ?? []),
    onContact: id => {
      if (!miss && outcome === "fall" && id === target) stage.setDown?.(target, true)
    },
  })
}
