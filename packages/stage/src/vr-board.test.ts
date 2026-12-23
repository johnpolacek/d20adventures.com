import assert from "node:assert/strict"
import test from "node:test"
import { hitTestVRBoard, layoutVRBoard, wrapText } from "./vr-board"

test("wrapText breaks long lines and adds ellipsis when truncated", () => {
  const lines = wrapText("One two three four five six seven eight nine ten", 14, 2)
  assert.equal(lines.length, 2)
  assert.ok(lines[0].length <= 14)
  assert.ok(lines[1].endsWith("…"))
})

test("layoutVRBoard places buttons inside canvas bounds and hitTestVRBoard hits them", () => {
  const layout = layoutVRBoard({
    eyebrow: "Round 1 · Owlbear Confrontation",
    title: "What does Thalbern do?",
    badge: "Target: Owlbear",
    body: "The owlbear rears back and shrieks across the clearing.",
    footer: "Trigger: Pick · A/X: Confirm",
    primaryId: "suggest:0",
    buttons: [
      { id: "suggest:0", label: "Loose an arrow at the owlbear", variant: "primary" },
      { id: "suggest:1", label: "Hold your ground and watch its flank" },
      { id: "voice:start", label: "Speak Action" },
      { id: "disabled", label: "Unavailable", disabled: true },
    ],
  })

  assert.equal(layout.buttons.length, 4)
  for (const btn of layout.buttons) {
    assert.ok(btn.rect.x >= 0 && btn.rect.x + btn.rect.w <= layout.width)
    assert.ok(btn.rect.y >= 0 && btn.rect.y + btn.rect.h <= layout.height)
  }

  // Hit center of first button (converting canvas px to Three.js plane UV where v=1 is top)
  const b0 = layout.buttons[0]
  const u0 = (b0.rect.x + b0.rect.w / 2) / layout.width
  const v0 = 1 - (b0.rect.y + b0.rect.h / 2) / layout.height
  assert.equal(hitTestVRBoard(layout, u0, v0), "suggest:0")

  // Disabled button returns null
  const b3 = layout.buttons[3]
  const u3 = (b3.rect.x + b3.rect.w / 2) / layout.width
  const v3 = 1 - (b3.rect.y + b3.rect.h / 2) / layout.height
  assert.equal(hitTestVRBoard(layout, u3, v3), null)

  // Empty area near top returns null
  assert.equal(hitTestVRBoard(layout, 0.5, 0.98), null)
})
