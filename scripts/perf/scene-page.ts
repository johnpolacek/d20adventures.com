// The page `pnpm perf scenes` opens. It builds one encounter's stage after another, as the game does
// (packages/ui/src/stage/use-stage.ts), and times each. It is bundled on its own, so another session's edits and the dev
// server's slowness do not reach a run.
import type { Stage } from "@d20/stage"
import { type PaceStats, watchLoad } from "@d20/stage/frame-pace"

export type SceneMark = { state: "loading" | "ready" | "failed"; error?: string; waitMs?: number; load?: PaceStats }

const page = window as unknown as { __mark: SceneMark; __stage?: Stage; __open: (key: string) => void; __leave: () => void; __kept: () => boolean }

async function open(key: string) {
  page.__stage?.dispose()
  page.__stage = undefined
  document.body.innerHTML = '<div id="stage"></div>'
  const [{ createStage }, { SETS, STAGINGS }, { builtPlay, playedLook }] = await Promise.all([import("@d20/stage"), import("@d20/stage/sets"), import("../../asset-library/play")])
  const staging = (await STAGINGS[key]()) as { set: string }
  const set = await SETS[staging.set]()
  // The code is here and the scene is known, as when a player walks from one scene to the next.
  const from = performance.now()
  const stop = watchLoad()
  const look = playedLook(staging.set)
  const built = look ? await builtPlay(set, staging, look, { tier: "balanced" }) : null
  const stage = await createStage({
    container: document.getElementById("stage")!,
    set: built?.set ?? set,
    staging: built?.staging ?? staging,
    tier: "balanced",
    flags: { ...built?.flags },
    dress: built ? (s) => built.dress(s) : undefined,
  })
  page.__stage = stage
  await stage.firstFrame
  page.__mark = { state: "ready", waitMs: Math.round(performance.now() - from), load: stop() }
}

// Closes the scene as the game does on the way to the next one. Nothing should hold on to it after that.
let left: WeakRef<Stage> | undefined
page.__leave = () => {
  left = page.__stage && new WeakRef(page.__stage)
  page.__stage?.dispose()
  page.__stage = undefined
  document.body.innerHTML = ""
}
page.__kept = () => left?.deref() !== undefined

page.__open = (key) => {
  page.__mark = { state: "loading" }
  open(key).catch((error: unknown) => {
    page.__mark = { state: "failed", error: error instanceof Error ? error.message : String(error) }
  })
}
