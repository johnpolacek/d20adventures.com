// Pure classification and playback-gating helpers for 3D Stage rendering failures.

export type StageErrorKind = "wasm" | "webgl" | "asset" | "unknown"

export interface StageErrorSummary {
  kind: StageErrorKind
  title: string
  body: string
  detail: string
}

function sanitizeDetail(raw: string): string {
  const firstLine = raw.replace(/\s+/g, " ").trim()
  return firstLine.length > 180 ? `${firstLine.slice(0, 177)}...` : firstLine
}

export function describeStageError(raw: string): StageErrorSummary {
  const detail = sanitizeDetail(raw)
  const lower = detail.toLowerCase()

  if (
    lower.includes("webassembly") ||
    lower.includes("wasm") ||
    lower.includes("meshopt") ||
    lower.includes("compileerror")
  ) {
    return {
      kind: "wasm",
      title: "3D scene couldn’t start",
      body: "The 3D model decoder (WebAssembly) could not initialize in this window. Your adventure state is safe — retry the 3D scene or continue in Story View with illustrated scenes.",
      detail,
    }
  }

  if (
    lower.includes("webgl") ||
    lower.includes("context lost") ||
    lower.includes("contextlost") ||
    lower.includes("shader") ||
    lower.includes("out of memory")
  ) {
    return {
      kind: "webgl",
      title: "3D graphics paused",
      body: "The graphics context was unavailable or reset. Your adventure state is safe — retry the 3D scene or continue in Story View with illustrated scenes.",
      detail,
    }
  }

  if (
    /\b404\b/.test(lower) ||
    lower.includes("load failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("network") ||
    lower.includes("timed out")
  ) {
    return {
      kind: "asset",
      title: "3D scene files couldn’t load",
      body: "Some 3D scene files didn’t finish loading. Your adventure state is safe — retry the 3D scene or continue in Story View with illustrated scenes.",
      detail,
    }
  }

  return {
    kind: "unknown",
    title: "3D scene couldn’t load",
    body: "Something interrupted the 3D stage. Your adventure state is safe — retry the 3D scene or continue in Story View with illustrated scenes.",
    detail,
  }
}

/**
 * When a 3D stage fails during active play and the player has not switched to Story View,
 * hold automatic narration advance and automatic NPC/round continuation so the story never
 * moves ahead unintentionally behind an error notice.
 */
export function isStageErrorBlocking(opts: {
  hasSave: boolean
  overlay: boolean
  stageError: string | null
  storyFallback: boolean
}): boolean {
  return opts.hasSave && !opts.overlay && Boolean(opts.stageError) && !opts.storyFallback
}

/**
 * Illustrated encounter art replaces the black canvas whenever an encounter has no 3D scene,
 * when the player chose Story View fallback, or while a 3D stage failure is active.
 */
export function shouldShowStoryBackdrop(opts: {
  hasScene: boolean
  hasSave: boolean
  stageError: string | null
  storyFallback: boolean
}): boolean {
  return opts.hasSave && (!opts.hasScene || opts.storyFallback || Boolean(opts.stageError))
}

/**
 * Spoken NPC lines fall back to the 2D dialogue Plate whenever no live 3D stage can anchor
 * floating 3D speech Bubbles.
 */
export function shouldShowDialoguePlate(opts: {
  hasScene: boolean
  hasStage: boolean
  stageError: string | null
  storyFallback: boolean
}): boolean {
  return !opts.hasScene || (!opts.hasStage && (opts.storyFallback || Boolean(opts.stageError)))
}
