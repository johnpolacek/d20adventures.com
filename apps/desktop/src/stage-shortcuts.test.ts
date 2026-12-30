import assert from "node:assert/strict"
import test from "node:test"
import { resolveStageShortcut, type ShortcutContext } from "./stage-shortcuts"

const base = (over: Partial<ShortcutContext> = {}): ShortcutContext => ({
  key: "",
  open: null,
  hidden: false,
  hasMap: true,
  hasPack: true,
  reading: false,
  paused: false,
  canContinueRoll: false,
  shotCount: 4,
  ...over,
})

test("resolveStageShortcut ignores modifier chords and defaultPrevented Escape", () => {
  assert.equal(resolveStageShortcut(base({ key: "j", metaKey: true })), null)
  assert.equal(resolveStageShortcut(base({ key: "h", ctrlKey: true })), null)
  assert.equal(resolveStageShortcut(base({ key: "ArrowLeft", altKey: true, reading: true })), null)
  assert.equal(resolveStageShortcut(base({ key: "Escape", defaultPrevented: true })), null)
  assert.deepEqual(resolveStageShortcut(base({ key: "Escape" })), { kind: "escape" })
})

test("resolveStageShortcut toggles panels, shortcuts sheet, and photo mode cleanly", () => {
  assert.deepEqual(resolveStageShortcut(base({ key: "?" })), { kind: "toggle-panel", panel: "shortcuts" })
  assert.deepEqual(resolveStageShortcut(base({ key: "?", open: "journal" })), { kind: "toggle-panel", panel: "shortcuts" })
  assert.deepEqual(resolveStageShortcut(base({ key: "h" })), { kind: "toggle-hidden" })
  assert.equal(resolveStageShortcut(base({ key: "h", open: "journal" })), null)
  assert.deepEqual(resolveStageShortcut(base({ key: "j" })), { kind: "toggle-panel", panel: "journal" })
  assert.deepEqual(resolveStageShortcut(base({ key: "m" })), { kind: "toggle-panel", panel: "map" })
  assert.equal(resolveStageShortcut(base({ key: "m", hasMap: false })), null)
  assert.deepEqual(resolveStageShortcut(base({ key: "i" })), { kind: "toggle-panel", panel: "pack" })
  assert.equal(resolveStageShortcut(base({ key: "i", hasPack: false })), null)
  // Hidden HUD (photo mode) suppresses panel/playback keys but still allows H, ?, and Escape
  assert.equal(resolveStageShortcut(base({ key: "j", hidden: true })), null)
  assert.deepEqual(resolveStageShortcut(base({ key: "h", hidden: true })), { kind: "toggle-hidden" })
  assert.deepEqual(resolveStageShortcut(base({ key: "Escape", hidden: true })), { kind: "escape" })
})

test("resolveStageShortcut handles Space, arrows, and camera shots without double-firing buttons", () => {
  // Space advances the story or resumes a paused paragraph.
  assert.deepEqual(resolveStageShortcut(base({ key: " ", reading: true, paused: false })), { kind: "advance" })
  assert.deepEqual(resolveStageShortcut(base({ key: " ", reading: true, paused: true })), { kind: "toggle-pause" })
  // Focused button owns Space
  assert.equal(resolveStageShortcut(base({ key: " ", reading: true, onButton: true })), null)
  // Held roll verdict advances on Space
  assert.deepEqual(resolveStageShortcut(base({ key: " ", canContinueRoll: true })), { kind: "leave-roll" })
  // Arrow keys step paragraphs while reading
  assert.deepEqual(resolveStageShortcut(base({ key: "ArrowLeft", reading: true })), { kind: "step-back" })
  assert.deepEqual(resolveStageShortcut(base({ key: "ArrowRight", reading: true })), { kind: "step-next" })
  assert.equal(resolveStageShortcut(base({ key: "ArrowRight", reading: false })), null)
  // Camera shots 1..shotCount only when no panel is open
  assert.deepEqual(resolveStageShortcut(base({ key: "2" })), { kind: "shot", index: 1 })
  assert.equal(resolveStageShortcut(base({ key: "5" })), null)
  assert.equal(resolveStageShortcut(base({ key: "2", open: "journal" })), null)
})

test("resolveStageShortcut raises the Tactics Lens with T only in a fight and under no panel", () => {
  assert.deepEqual(resolveStageShortcut(base({ key: "t", fight: true })), { kind: "toggle-tactics" })
  assert.deepEqual(resolveStageShortcut(base({ key: "T", fight: true })), { kind: "toggle-tactics" })
  assert.equal(resolveStageShortcut(base({ key: "t" })), null)
  assert.equal(resolveStageShortcut(base({ key: "t", fight: true, open: "journal" })), null)
  assert.equal(resolveStageShortcut(base({ key: "t", fight: true, hidden: true })), null)
  // The ways a hero goes by pointing answer only while they may move.
  for (const [key, kind] of [["v", "toggle-move"], ["f", "toggle-jump"], ["g", "toggle-sneak"]] as const) {
    assert.deepEqual(resolveStageShortcut(base({ key, canStep: true })), { kind })
    assert.equal(resolveStageShortcut(base({ key })), null)
  }
})
