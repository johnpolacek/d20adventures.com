import type { Panel } from "./stage-play-state"

export type StagePanel = Panel

export interface ShortcutContext {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
  /** True when focus is on an interactive control like a button or link (blocks Space from double-firing). */
  onButton?: boolean
  open: StagePanel | null
  hidden: boolean
  hasMap: boolean
  hasPack: boolean
  reading: boolean
  paused: boolean
  canContinueRoll: boolean
  shotCount: number
  /** A fight the Tactics Lens can read is on screen. */
  fight?: boolean
  /** A hero may move by pointing at the scene. */
  canStep?: boolean
}

export type StageShortcutAction =
  | { kind: "escape" }
  | { kind: "toggle-hidden" }
  | { kind: "toggle-panel"; panel: StagePanel }
  | { kind: "shot"; index: number }
  | { kind: "advance" }
  | { kind: "toggle-pause" }
  | { kind: "step-back" }
  | { kind: "step-next" }
  | { kind: "leave-roll" }
  | { kind: "toggle-tactics" }
  | { kind: "toggle-move" }
  | { kind: "toggle-jump" }
  | { kind: "toggle-sneak" }

export const STAGE_SHORTCUTS: readonly { keys: string; label: string }[] = [
  { keys: "Ctrl / ⌘ + Enter", label: "Send your action (Enter starts a new line)" },
  { keys: "Space", label: "Continue or resume narration" },
  { keys: "← / →", label: "Previous / next paragraph (while reading)" },
  { keys: "W A S D / Arrows", label: "Fly and strafe camera" },
  { keys: "Q / E", label: "Lower / raise camera" },
  { keys: "Z / C", label: "Orbit camera left / right" },
  { keys: "[ ] or - =", label: "Zoom / dolly camera" },
  { keys: "Shift", label: "Move camera faster" },
  { keys: "1–9", label: "Switch camera view" },
  { keys: "Alt", label: "Hold to reveal stage labels" },
  { keys: "T", label: "Tactics: distances, reach and cover (in a fight)" },
  { keys: "Click", label: "Walk there (on your turn)" },
  { keys: "V", label: "Move: look down on where you can go" },
  { keys: "F", label: "Jump: pick a spot or a window" },
  { keys: "G", label: "Sneak: move unseen" },
  { keys: "J", label: "Journal" },
  { keys: "M", label: "City map" },
  { keys: "I", label: "Inventory" },
  { keys: "H", label: "Hide UI (photo mode)" },
  { keys: "?", label: "Keyboard shortcuts" },
  { keys: "Esc", label: "Close panel or return" },
]

export function resolveStageShortcut(ctx: ShortcutContext): StageShortcutAction | null {
  if (ctx.metaKey || ctx.ctrlKey || ctx.altKey) return null

  if (ctx.key === "Escape") {
    if (ctx.defaultPrevented) return null
    return { kind: "escape" }
  }

  if (ctx.key === "?") {
    return { kind: "toggle-panel", panel: "shortcuts" }
  }

  const lower = ctx.key.toLowerCase()

  if (lower === "h" && !ctx.open) {
    return { kind: "toggle-hidden" }
  }

  if (ctx.hidden) return null

  if (lower === "j") return { kind: "toggle-panel", panel: "journal" }
  if (lower === "m" && ctx.hasMap) return { kind: "toggle-panel", panel: "map" }
  if (lower === "i" && ctx.hasPack) return { kind: "toggle-panel", panel: "pack" }

  if (ctx.open) return null

  if (ctx.key === " " && !ctx.onButton) {
    if (ctx.reading) return ctx.paused ? { kind: "toggle-pause" } : { kind: "advance" }
    if (ctx.canContinueRoll) return { kind: "leave-roll" }
    return null
  }

  if (lower === "t" && ctx.fight) return { kind: "toggle-tactics" }
  if (lower === "v" && ctx.canStep) return { kind: "toggle-move" }
  if (lower === "f" && ctx.canStep) return { kind: "toggle-jump" }
  if (lower === "g" && ctx.canStep) return { kind: "toggle-sneak" }

  if (ctx.key === "ArrowLeft" && ctx.reading) return { kind: "step-back" }
  if (ctx.key === "ArrowRight" && ctx.reading) return { kind: "step-next" }

  if (/^[1-9]$/.test(ctx.key)) {
    const index = Number(ctx.key) - 1
    if (index < ctx.shotCount) return { kind: "shot", index }
  }

  return null
}
