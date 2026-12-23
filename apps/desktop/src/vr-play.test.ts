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
    assert.deepEqual(layout.buttons.map(b => b.id), ["ctrl:tabletop", "ctrl:camera", "ctrl:director", "ctrl:narrator", "ctrl:sound", "ctrl:nextview", "vr:leave"])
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
  assert.equal(board.buttons.some(b => b.id === "ctrl:nextview"), false)
  assert.match(board.footer!, /pans/)
  assert.equal(buildVRBoard({ ...input, tab: "journal" }).footer, board.footer)
})
