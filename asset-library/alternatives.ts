// Separate builds load on request. Both sides share the encounter's id, marks, cameras and shots.
import type { Stage } from "@d20/stage"
import type { Look } from "./looks"

interface Alternative {
  dressing: object
  look: Look
  dress?: (stage: Stage) => Promise<() => void>
}
interface Choice {
  id: string
  label: string
  currentLabel: string
  description: string
  load: () => Promise<Alternative>
}

const dusk: Choice = {
  id: "codex",
  label: "Astra 6.3",
  currentLabel: "Fable 5.2",
  description: "Dragonbone Inn at dusk",
  load: () => import("./alternatives/dragonbone-inn-codex.json").then((m) => m.default),
}
const moonveil: Choice = {
  id: "moonveil",
  label: "Astra 6.3",
  currentLabel: "Fable 5.2",
  description: "Moonveil · Valkarr Forest Trail at midnight",
  load: () => import("./alternatives/moonveil"),
}

export function alternativeFor(set: string): Choice | undefined {
  if (set === "realm-of-myr/valkarr-forest-trail") return moonveil
  if (set === "realm-of-myr/dragonbone-inn") return dusk
  if (set === "realm-of-myr/dragonbone-inn-morning") return { ...dusk, label: "Astra 6.3 · dusk" }
}

// The library and /dev/stage use the same rigged figures, light and dressing for a live alternative.
export async function buildAlternative(set: unknown, staging: unknown, alternative: Alternative) {
  const { builtPlay } = await import("./play")
  const built = await builtPlay(set, staging ?? {}, alternative.look)
  return {
    ...built,
    staging: staging ? built.staging : null,
    async dress(stage: Stage) {
      const unlight = await built.dress(stage)
      const remove = await alternative.dress?.(stage)
      return () => {
        remove?.()
        unlight()
      }
    },
  }
}
