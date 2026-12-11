"use client"

import type { InScene } from "@d20/gm-core/sheet/attack-roll"
import type { Examine } from "@d20/gm-core/sheet/examine"
import { useEffect, useState } from "react"

// What the plate shows of one the rules cannot read: nothing, and it still opens.
const BARE: Examine = { immunities: [], resistances: [], vulnerabilities: [], marks: [], odds: [] }

/**
 * A creature examined (@d20/gm-core/sheet/examine): its Armor Class, what it shrugs off, what afflicts it, and the
 * odds the hero looking has against it. `characters` is everyone in the scene as the turn holds them. The rules data
 * loads on first use, in its own chunk, so a page where no one is examined does not carry it. Null with no one to
 * examine, and while it loads.
 */
export function useExamine(characters: readonly InScene[], targetId: string | null | undefined, viewerId?: string | null): Examine | null {
  const [seen, setSeen] = useState<{ id: string; view: Examine } | null>(null)
  // Only read while someone is examined, so an idle stage does no work here.
  const key = targetId ? JSON.stringify([targetId, viewerId ?? null, characters]) : ""
  useEffect(() => {
    if (!key) {
      setSeen(null)
      return
    }
    let live = true
    const [target, viewer, present] = JSON.parse(key) as [string, string | null, InScene[]]
    const examined = present.find((character) => character.id === target)
    if (!examined) {
      setSeen(null)
      return
    }
    import("@d20/gm-core/sheet/examine")
      .then(({ examineOf }) => {
        if (!live) return
        try {
          setSeen({ id: target, view: examineOf({ target: examined, viewer: present.find((character) => character.id === viewer), present }) })
        } catch {
          setSeen({ id: target, view: BARE })
        }
      })
      .catch(() => {
        if (live) setSeen({ id: target, view: BARE })
      })
    return () => {
      live = false
    }
  }, [key])
  // The last reading stays up while the next one is worked out, as long as it is of the same creature.
  return seen && seen.id === targetId ? seen.view : null
}
