import type { Recovery, StoryBeat } from "@d20/gm-core/story/beats"

type Person = { id: string; name: string; type: string; hitPoints: number }
export type Mend = Omit<Recovery, "kind"> & {
  kind: Recovery["kind"] | "potion" | "spell"
  label: string
  binds?: boolean
}

// Only a rules result can start a recovery. Ignore the GM's prose and keep NPC numbers private.
export function mendings(beats: readonly StoryBeat[], people: readonly Person[]): Mend[] {
  const result: Mend[] = []
  const who = (id: string) => people.find(c => c.id === id)
  for (const b of beats) {
    if ((b.kind === "action" || b.kind === "feature") && b.recovery) {
      const r = b.recovery
      const by = b.kind === "action" ? who(b.actor)?.name : undefined
      const label = r.kind === "rescue" ? by ? "Bound by " + by : "Rescued"
        : r.kind === "stable" ? "Stabilized" : r.kind === "wake" ? "Conscious again"
        : r.kind === "long" ? "Long Rest" : "Short Rest"
      result.push({ ...r, label, binds: !!by || r.kind === "short" || r.kind === "stable" })
      continue
    }
    if (b.kind !== "roll" && b.kind !== "feature") continue
    if (b.kind === "roll") {
      for (const target of b.stabilized ?? []) {
        const by = who(b.character)?.name
        result.push({ target, from: 0, to: 0, kind: "stable", label: by ? "Stabilized by " + by : "Stabilized", binds: true })
      }
      const fate = b.deathSave?.fate
      if (fate === "stable") result.push({ target: b.character, from: 0, to: 0, kind: "stable", label: "Stabilized" })
      if (fate === "revived") result.push({ target: b.character, from: 0, to: 1, kind: "wake", label: "Back on your own" })
    }
    for (const h of b.harm ?? []) {
      if (h.kind !== "healing") continue
      const to = who(h.target)?.hitPoints
      const gain = h.restored ?? h.amount
      if (to === undefined || gain <= 0 || !to) continue
      result.push({ target: h.target, from: Math.max(0, to - gain), to, kind: b.kind === "feature" && b.drank ? "potion" : "spell", label: b.kind === "roll" ? b.check : b.name })
    }
  }
  return result.filter(r => who(r.target)?.type === "pc")
}

export function wrapsAfter(beats: readonly StoryBeat[], wrapped: Set<string>) {
  for (const b of beats) {
    if (b.kind === "roll") for (const id of b.stabilized ?? []) wrapped.add(id)
    if (b.kind !== "action" && b.kind !== "feature") continue
    const r = b.recovery
    if (r?.kind === "long") wrapped.delete(r.target)
    if (r && (r.kind === "stable" || r.kind === "short" || r.kind === "rescue" && b.kind === "action")) wrapped.add(r.target)
  }
  return wrapped
}

export function contact(m: Mend) {
  if (m.kind === "rescue" && m.binds) return 5.95
  if (m.binds) return 2.35
  return m.kind === "potion" ? 1.1 : 0.65
}

export function recoveredAt(m: Mend, elapsed: number) {
  if (elapsed < 0) return m.from
  const gains = m.gains
  if (!gains?.length) return m.to
  const count = Math.floor(elapsed / 0.55) + 1
  return Math.min(m.to, m.to - gains.slice(count).reduce((n, gain) => n + gain, 0))
}

// The same curve as The Mending study. A single hit point gives a small, quick light.
export function healingGlow(m: Mend, elapsed: number) {
  if (m.kind !== "spell" && m.kind !== "rescue" && m.kind !== "potion") return 0
  const power = Math.min(1, Math.log1p(m.to - m.from) / Math.log(71))
  const rise = 0.3 + 0.9 * power
  const hold = 0.9 * power * power
  const fall = 0.5 + 2 * power
  const k = Math.max(0, Math.min(1, 1 + elapsed / rise, 1 - (elapsed - hold) / fall))
  return 2.5 * power * k * k * (3 - 2 * k)
}
