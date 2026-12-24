import assert from "node:assert/strict"
import test from "node:test"
import { hitTestVRBoard, layoutVRBoard } from "@d20/stage/vr-board"
import { buildVRBoard, type VRPlayInput } from "./vr-play"

const controls: VRPlayInput = {
  tab: "controls",
  adventureTitle: "Welcome to Kordavos",
  sceneTitle: "Wine cellar",
  cameraMode: "fixed",
  reading: false,
  paragraphIndex: 0,
  paragraphCount: 0,
  mode: null,
  voice: { supported: false, listening: false, transcript: "", error: null },
  party: [],
  chatEnabled: true,
  journalEntries: [],
  journalIndex: 0,
  narratorOn: true,
  narratorAvailable: true,
  soundOn: true,
  views: [{ id: "cellar", label: "Cellar" }],
}

test("the tabletop toggle fits alongside every life-size control, including Leave VR", () => {
  for (const cameraMode of ["fixed", "director"] as const) {
    const board = buildVRBoard({ ...controls, cameraMode })
    const layout = layoutVRBoard(board)
    assert.deepEqual(layout.buttons.map(b => b.id), ["ctrl:tabletop", "ctrl:camera", "ctrl:narrator", "ctrl:sound", "vr:leave"])
    for (const { rect: r, id } of layout.buttons) {
      assert.ok(r.y >= layout.bodyY + layout.bodyLines.length * 30)
      assert.ok(r.y + r.h < layout.footerY)
      assert.equal(hitTestVRBoard(layout, (r.x + r.w / 2) / layout.width, 1 - (r.y + r.h / 2) / layout.height), id)
    }
  }
})

test("tabletop offers a return to life size and carries the new stick hints across tabs", () => {
  const input = { ...controls, cameraMode: "tabletop" } as const
  const board = buildVRBoard(input)
  assert.equal(board.buttons[0].label, "Return to Life Size")
  assert.match(board.footer!, /pans/)
  assert.equal(buildVRBoard({ ...input, tab: "journal" }).footer, board.footer)
})

test("every view of the scene is on the panel, a screenful at a time", () => {
  for (const count of [1, 6, 8]) {
    const views = Array.from({ length: count }, (_, i) => ({ id: `v${i}`, label: `View ${i}` }))
    const seen = new Set<string>()
    for (const viewPage of [0, 1]) {
      const layout = layoutVRBoard(buildVRBoard({ ...controls, tab: "views", views, viewPage }))
      for (const b of layout.buttons) if (b.id.startsWith("view:")) seen.add(b.id)
      assert.equal(layout.buttons.some(b => b.id === "views:more"), count > 6)
      assert.ok(layout.buttons.at(-1)!.rect.y < layout.footerY)
    }
    assert.equal(seen.size, count)
  }
})

test("a hero with no suggested moves and no microphone still has moves to choose", () => {
  const hold = { ...controls, tab: "play", mode: { kind: "hold", prompt: "What does Thalbern do?" }, basicMoves: true, canRetrySuggestions: true } as const
  for (const combatRound of [undefined, 1]) {
    const ids = buildVRBoard({ ...hold, combatRound }).buttons.map(b => b.id)
    assert.deepEqual(ids, ["move:0", "move:1", "move:2", "suggest:retry"])
    assert.equal(buildVRBoard({ ...hold, combatRound, problem: "The action was not taken." }).badge, "The action was not taken.")
  }
})

test("parchment follows the active hero on every tabletop tab and stays out of life size", () => {
  const party = [
    { id: "1", name: "Branka", role: "Fighter", hp: "18/20 HP", ac: 16 },
    { id: "2", name: "Mira", role: "Cleric", hp: "12/12 HP", ac: 13, active: true, conditions: ["Blessed"] },
  ]
  const input = { ...controls, cameraMode: "tabletop", party } as const
  for (const tab of ["play", "journal", "party", "controls"] as const) {
    const { sheet } = buildVRBoard({ ...input, tab })
    assert.equal(sheet?.name, "Mira")
    assert.equal(sheet?.hp, "12/12 HP")
    assert.equal(sheet?.ac, 13)
    assert.deepEqual(sheet?.conditions, ["Blessed"])
  }
  assert.equal(buildVRBoard({ ...input, party: party.slice(0, 1) }).sheet?.name, "Branka")
  assert.equal(buildVRBoard({ ...input, cameraMode: "fixed" }).sheet, undefined)
})
