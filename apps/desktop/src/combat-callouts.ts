// Extracts crisp floating combat callouts ("-14 fire", "CRIT -22", "+9", "Miss", "Blocked", "Saved", "Burning")
// strictly from resolved @d20/gm-core RollBeat and FeatureBeat records. Zero combat math, zero prose parsing.

import type { FeatureBeat, RollBeat, StoryBeat } from "@d20/gm-core/story/beats"
import { rolledSpellId } from "@d20/gm-core/story/spell-visual"
import { conditionWord } from "@d20/gm-core/utils/condition-label"
import { calloutToneForCondition, calloutToneForDamage, type CalloutTone } from "@d20/ui/stage/combat-callouts"
import type { StagedEffectEntry } from "./stage-choreographer"

export interface StagedCallout {
  /** Stable deduplication key for this turn/paragraph/beat/slot. */
  key: string
  /** Character id from the beat (mapped to a stage cast id by the caller). */
  target: string
  text: string
  tag?: string
  tone: CalloutTone
  kind: "number" | "badge" | "status"
  /** Optional staged effect key so the callout pops on the exact contact/impact frame. */
  effectKey?: string
  /** Sentence index inside the paragraph for standalone (non-effect-linked) callouts. */
  s: number
}

const PHYSICAL_TYPES = new Set(["slashing", "piercing", "bludgeoning"])

function formatDamage(amount: number, type?: string): { text: string; tone: CalloutTone } {
  const clean = type?.trim().toLowerCase()
  const tone = calloutToneForDamage(clean)
  if (clean && !PHYSICAL_TYPES.has(clean)) {
    return { text: `-${amount} ${clean}`, tone }
  }
  return { text: `-${amount}`, tone }
}

function primaryDamageType(damage: NonNullable<NonNullable<RollBeat["attack"]>["damage"]> | undefined): string | undefined {
  if (!damage?.length) return undefined
  // Prefer an elemental/magical damage type when mixed (e.g. sword + fire/radiant smite).
  const elemental = damage.find((d) => d.total > 0 && !PHYSICAL_TYPES.has(d.type.trim().toLowerCase()))
  return elemental?.type ?? damage.find((d) => d.total > 0)?.type ?? damage[0]?.type
}

function findMatchingEffect(
  entries: readonly (StagedEffectEntry & { s: number })[] | undefined,
  predicate: (entry: StagedEffectEntry) => boolean
): string | undefined {
  if (!entries?.length) return undefined
  return entries.find((e) => e.effect && predicate(e))?.key
}

type TurnCharacter = {
  id: string
  sheet?: { shield?: boolean }
  spellEffects?: readonly { spell: string }[]
}

/**
 * Reads every paragraph's resolved combat beats and groups floating callouts by paragraph index.
 * Callouts whose attack/spell plays a Stage effect carry `effectKey` so `StagePlay` fires them
 * in sync with the impact frame; standalone beats (heals, saves, conditions) fire at sentence `s`.
 */
export function extractCombatCallouts(
  paragraphs: readonly { text: string; beats: readonly StoryBeat[] }[],
  turn: { _id: string; characters: readonly TurnCharacter[] } | undefined,
  staged: ReadonlyMap<number, readonly (StagedEffectEntry & { s: number })[]>,
  sentenceOf: (text: string, phrase: string) => number
): Map<number, StagedCallout[]> {
  const out = new Map<number, StagedCallout[]>()
  const turnId = turn?._id ?? "t"
  const push = (at: number, item: StagedCallout) => {
    const list = out.get(at)
    if (list) list.push(item)
    else out.set(at, [item])
  }

  for (let at = 0; at < paragraphs.length; at++) {
    const p = paragraphs[at]
    const effectsHere = staged.get(at)
    const effectsNext = staged.get(at + 1)
    let slot = 0

    for (let bi = 0; bi < p.beats.length; bi++) {
      const beat = p.beats[bi]
      const baseKey = `${turnId}:${at}:${bi}`

      if (beat.kind === "roll") {
        const s = 0
        const spellId = rolledSpellId(beat.spell)

        // 1. Attack roll (hit, critical hit, resisted, or miss/blocked/ward)
        if (beat.attack) {
          const target = beat.attack.target
          const match = (e: StagedEffectEntry) =>
            e.beat.actor === beat.character &&
            (e.beat.target === target || Boolean(spellId && e.spell === spellId))
          // Attack rolls often sit on the paragraph right before the narration paragraph that plays the effect,
          // or on the same paragraph as the effect.
          const effectKey = findMatchingEffect(effectsHere, match) ?? findMatchingEffect(effectsNext, match)
          const playAt = effectKey && !effectsHere?.some((e) => e.key === effectKey) ? at + 1 : at

          if (beat.success) {
            const taken =
              beat.attack.taken !== undefined
                ? beat.attack.taken
                : (beat.attack.damage?.reduce((sum, d) => sum + d.total, 0) ?? 0)
            if (taken > 0) {
              const type = primaryDamageType(beat.attack.damage)
              const formatted = formatDamage(taken, type)
              const crit = Boolean(beat.attack.critical)
              push(playAt, {
                key: `${baseKey}:atk:${slot++}`,
                target,
                text: formatted.text,
                ...(crit ? { tag: "CRIT" } : {}),
                tone: crit && formatted.tone === "damage" ? "critical" : formatted.tone,
                kind: "number",
                ...(effectKey ? { effectKey } : {}),
                s,
              })
            } else {
              push(playAt, {
                key: `${baseKey}:res:${slot++}`,
                target,
                text: "Resisted",
                tone: "saved",
                kind: "status",
                ...(effectKey ? { effectKey } : {}),
                s,
              })
            }
          } else {
            const defender = turn?.characters.find((c) => c.id === target)
            const text = defender?.spellEffects?.some((e) => e.spell === "shield")
              ? "Ward"
              : defender?.sheet?.shield
                ? "Blocked"
                : "Miss"
            push(playAt, {
              key: `${baseKey}:miss:${slot++}`,
              target,
              text,
              tone: "miss",
              kind: "status",
              ...(effectKey ? { effectKey } : {}),
              s,
            })
          }
        }

        // 2. Saving throw against a spell
        const saveEffectKey = spellId
          ? (findMatchingEffect(effectsHere, (e) => e.spell === spellId) ??
            findMatchingEffect(staged.get(at - 1), (e) => e.spell === spellId))
          : undefined
        if (beat.spell && !beat.attack && !beat.concentration && beat.success) {
          push(at, {
            key: `${baseKey}:save:${slot++}`,
            target: beat.character,
            text: "Saved",
            tone: "saved",
            kind: "status",
            ...(saveEffectKey && effectsHere?.some((e) => e.key === saveEffectKey) ? { effectKey: saveEffectKey } : {}),
            s,
          })
        }

        // 3. Harm entries on checks/saves (damage or healing)
        for (const h of beat.harm ?? []) {
          if (h.kind === "damage" && h.amount > 0) {
            const formatted = formatDamage(h.amount, h.type)
            push(at, {
              key: `${baseKey}:dmg:${slot++}`,
              target: h.target,
              text: formatted.text,
              tone: formatted.tone,
              kind: "number",
              ...(saveEffectKey && effectsHere?.some((e) => e.key === saveEffectKey) ? { effectKey: saveEffectKey } : {}),
              s,
            })
          } else if (h.kind === "healing") {
            const gain = h.restored ?? h.amount
            if (gain > 0) {
              push(at, {
                key: `${baseKey}:heal:${slot++}`,
                target: h.target,
                text: `+${gain}`,
                tone: "heal",
                kind: "number",
                s,
              })
            }
          }
        }

        // 4. Conditions applied by the roll
        for (const c of beat.conditions ?? []) {
          if (c.ends) continue
          const label = conditionWord(c.condition)
          if (!label) continue
          const effectKey = beat.attack
            ? findMatchingEffect(effectsHere, (e) => e.beat.actor === beat.character && e.beat.target === c.target)
            : saveEffectKey && effectsHere?.some((e) => e.key === saveEffectKey)
              ? saveEffectKey
              : undefined
          push(at, {
            key: `${baseKey}:cond:${slot++}`,
            target: c.target,
            text: label,
            tone: calloutToneForCondition(c.condition),
            kind: "badge",
            ...(effectKey ? { effectKey } : {}),
            s,
          })
        }
        continue
      }

      if (beat.kind === "feature") {
        const feat: FeatureBeat = beat
        const s = sentenceOf(p.text, feat.text)
        const effectKey = feat.spell
          ? findMatchingEffect(effectsHere, (e) => e.spell === feat.spell && e.beat.actor === feat.character)
          : undefined

        const healedTargets = new Set<string>()
        // Group repeated darts against the same target or emit each harm entry cleanly.
        const damageByTargetType = new Map<string, { target: string; type?: string; amount: number }>()
        for (const h of feat.harm ?? []) {
          if (h.kind === "damage" && h.amount > 0) {
            const groupKey = `${h.target}:${h.type ?? ""}`
            const existing = damageByTargetType.get(groupKey)
            if (existing) existing.amount += h.amount
            else damageByTargetType.set(groupKey, { target: h.target, type: h.type, amount: h.amount })
          } else if (h.kind === "healing") {
            const gain = h.restored ?? h.amount
            if (gain > 0) {
              healedTargets.add(h.target)
              push(at, {
                key: `${baseKey}:fheal:${slot++}`,
                target: h.target,
                text: `+${gain}`,
                tone: "heal",
                kind: "number",
                s,
              })
            }
          }
        }
        for (const dmg of damageByTargetType.values()) {
          const formatted = formatDamage(dmg.amount, dmg.type)
          push(at, {
            key: `${baseKey}:fdmg:${slot++}`,
            target: dmg.target,
            text: formatted.text,
            tone: formatted.tone,
            kind: "number",
            ...(effectKey ? { effectKey } : {}),
            s,
          })
        }

        if (feat.recovery) {
          const r = feat.recovery
          if (r.kind === "stable") {
            push(at, { key: `${baseKey}:rec:${slot++}`, target: r.target, text: "Stabilized", tone: "heal", kind: "badge", s })
          } else if (r.kind === "wake") {
            push(at, { key: `${baseKey}:rec:${slot++}`, target: r.target, text: "Conscious", tone: "heal", kind: "badge", s })
          } else if (r.to > r.from && !healedTargets.has(r.target)) {
            push(at, { key: `${baseKey}:rec:${slot++}`, target: r.target, text: `+${r.to - r.from}`, tone: "heal", kind: "number", s })
          }
        }
      }
    }
  }

  return out
}
