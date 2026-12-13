// Separate builds load on request. Both sides share the encounter's id, marks, cameras and shots.
import type { Look } from "./looks"

interface Alternative {
  dressing?: object
  look: Look
}
interface Choice {
  id: string
  label: string
  currentLabel: string
  // Keep bookmarks to a build that has since become the default.
  previousId?: string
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
const forest: Choice = {
  id: "fable",
  label: "Fable 5.2",
  currentLabel: "Astra 6.3",
  previousId: "moonveil",
  description: "Valkarr Forest Trail at midnight",
  load: async () => ({ look: (await import("./looks-earlier")).VALKARR_FABLE }),
}

export function alternativeFor(set: string): Choice | undefined {
  if (set === "realm-of-myr/thalberns-forest-home")
    return {
      id: "astra-6.3",
      label: "Astra 6.3",
      currentLabel: "Fable 5.2",
      description: "Morning at Thalbern’s forest home",
      load: () => import("./alternatives/forest-home"),
    }
  if (set === "realm-of-myr/old-standing-stones")
    return {
      id: "astra-6.3",
      label: "Astra 6.3",
      currentLabel: "Fable 5.2",
      description: "The Old Standing Stones at midnight",
      load: () => import("./alternatives/standing-stones"),
    }
  if (set === "realm-of-myr/valkarr-forest-trail") return forest
  if (set === "realm-of-myr/dragonbone-inn") return dusk
  if (set === "realm-of-myr/dragonbone-inn-morning") return { ...dusk, label: "Astra 6.3 · dusk" }
}
