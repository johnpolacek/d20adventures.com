"use client"

import type { Aware, AwareFloor, Fight, TargetFacts } from "@d20/gm-core/sheet/awareness"
import type { ReachableEdge } from "@d20/gm-core/sheet/floor-move"
import { useEffect, useRef, useState } from "react"

/** A fight as one hero sees it, and the edge of the floor their movement still reaches, in the engine's feet. */
export type Tactics = Fight & { reach?: readonly ReachableEdge[] }

// What of a character the lens reads, as a string, so a turn rebuilt with nothing changed is not read again. A sheet
// is told by which object it is, and the rest by value.
const sheets = new WeakMap<object, number>()
let nextSheet = 1
const sheetId = (sheet: object | undefined) => {
  if (!sheet) return 0
  if (!sheets.has(sheet)) sheets.set(sheet, nextSheet++)
  return sheets.get(sheet)
}
const told = (c: Aware) =>
  JSON.stringify([
    c.id,
    c.name,
    c.type,
    c.position,
    c.hitPoints,
    c.healthPercent,
    c.dead,
    c.fled,
    c.actionUsed,
    c.bonusActionUsed,
    c.movementUsed,
    c.concentration,
    c.conditions,
    c.turnEffects,
    c.spellEffects,
    c.statBlock,
    sheetId(c.sheet),
  ])

/**
 * The Tactics Lens's reading of a fight (@d20/gm-core/sheet/awareness), for the hero `viewerId` among `characters`,
 * everyone in the scene as the story has told them so far. Null with no viewer, while `on` is false, and while the
 * rules load: they come in their own chunk on first use, so a scene with no fight does not carry them.
 *
 * The turn, distances, odds and cover are read at once. The walk up to each foe, and the edge of the hero's movement,
 * are the floor's slower sums, so they are read only while `walks` asks for them (the lens is up, or someone is looked
 * at), one foe at a time between frames, each answer filling in as it comes.
 */
export function useTactics(characters: readonly Aware[], viewerId: string | null | undefined, floor: AwareFloor | null | undefined, options: { on: boolean; walks: boolean }): Tactics | null {
  const key = options.on && viewerId ? `${viewerId}|${characters.map(told).join("|")}` : ""
  // The characters as of the key, so the effects below run when what they read changes and not on every render.
  const present = useRef(characters)
  const seenKey = useRef("")
  if (seenKey.current !== key) {
    seenKey.current = key
    present.current = characters
  }
  const [read, setRead] = useState<{ key: string; floor: AwareFloor | null; tactics: Tactics } | null>(null)
  const at = floor ?? null
  useEffect(() => {
    if (!key) {
      setRead(null)
      return
    }
    let live = true
    const everyone = present.current
    const viewer = everyone.find((c) => c.id === viewerId)
    if (!viewer) {
      setRead(null)
      return
    }
    import("@d20/gm-core/sheet/awareness")
      .then(({ fightFacts }) => {
        if (!live) return
        try {
          setRead({ key, floor: at, tactics: fightFacts({ viewer, present: everyone, ...(at ? { floor: at } : {}), walks: false }) })
        } catch (error) {
          console.error("[tactics] reading the fight failed", error)
          setRead(null)
        }
      })
      .catch(() => live && setRead(null))
    return () => {
      live = false
    }
  }, [key, at, viewerId])

  const fresh = read && read.key === key && read.floor === at ? read : null
  const pending = fresh?.tactics.targets.find((t) => t.pending)?.id
  const wantsReach = Boolean(fresh && at && options.walks && !fresh.tactics.reach && fresh.tactics.turn.left > 0)
  useEffect(() => {
    if (!fresh || !options.walks || !at || (!pending && !wantsReach)) return
    let live = true
    // After the frame that asked, so the lens opens before the floor is searched.
    const timer = setTimeout(() => {
      void Promise.all([import("@d20/gm-core/sheet/awareness"), import("@d20/gm-core/sheet/floor-move")]).then(([{ targetFacts }, { reachableArea }]) => {
        if (!live) return
        const everyone = present.current
        const viewer = everyone.find((c) => c.id === viewerId)
        if (!viewer) return
        const patch = (change: (tactics: Tactics) => Tactics) => setRead((was) => (was && was.key === key && was.floor === at ? { ...was, tactics: change(was.tactics) } : was))
        try {
          if (pending) {
            const target = everyone.find((c) => c.id === pending)
            const walked: TargetFacts | undefined = target && targetFacts(viewer, target, everyone, at, fresh.tactics.turn)
            patch((tactics) => ({ ...tactics, targets: tactics.targets.map((t) => (t.id === pending ? (walked ?? { ...t, pending: undefined }) : t)) }))
          } else {
            const others = everyone.filter((c) => c.id !== viewer.id)
            const area = reachableArea(at, viewer as Parameters<typeof reachableArea>[1], fresh.tactics.turn.left, others as Parameters<typeof reachableArea>[3], { fight: true })
            patch((tactics) => ({ ...tactics, reach: area.outline }))
          }
        } catch (error) {
          console.error("[tactics] reading the floor failed", error)
          patch((tactics) => ({ ...tactics, reach: tactics.reach ?? [], targets: tactics.targets.map((t) => (t.id === pending ? { ...t, pending: undefined } : t)) }))
        }
      })
    }, 30)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [fresh, options.walks, at, pending, wantsReach, key, viewerId])

  return fresh?.tactics ?? null
}
