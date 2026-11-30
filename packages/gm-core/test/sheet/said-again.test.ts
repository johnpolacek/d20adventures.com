import assert from "node:assert/strict"
import { test } from "node:test"
import type { StoryBeat } from "../../src/story/beats"
import { withoutSaidAgain } from "../../src/story/clean"

const line = (speaker: string, text: string, step: "npc" | "round" = "npc"): StoryBeat => ({ kind: "line", by: { step }, speaker, text })
const offer = "It holds old pieces, the kind that cause a stir in the wrong hands. Find where it went and tell us."

test("a line a character said before is not said again", () => {
  const out = withoutSaidAgain([line("eamon", offer, "round"), line("bram", offer, "round")], [line("eamon", offer)])
  assert.deepEqual(
    out.map((b) => (b.kind === "line" ? b.speaker : "")),
    ["bram"]
  )
})

test("a line that begins with one said before keeps what is new", () => {
  const [out] = withoutSaidAgain([line("eamon", `${offer}  Ten gold now as earnest.`, "round")], [line("eamon", offer)])
  assert.equal(out.kind === "line" && out.text, "Ten gold now as earnest.")
})

test("other beats and new lines pass untouched", () => {
  const action: StoryBeat = { kind: "action", by: { step: "round" }, actor: "eamon", text: offer }
  const fresh = line("eamon", "Start at the Silver Serpent.", "round")
  assert.deepEqual(withoutSaidAgain([action, fresh], [line("eamon", offer)]), [action, fresh])
})
