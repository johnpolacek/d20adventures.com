import assert from "node:assert/strict"
import { test } from "node:test"
import type { StoryBeat } from "../../src/story/beats"
import { cleanStoryMetered, cleanStoryWithStats, type StoryCleanStats, type StoryScene, withoutSaidAgain } from "../../src/story/clean"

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

const testScene: StoryScene = {
  cast: [
    { id: "thalbern", name: "Thalbern", type: "pc" },
    { id: "lyra", name: "Lyra", type: "pc" },
    { id: "bram", name: "Bram", type: "npc" },
    { id: "owlbear", name: "Owlbear", type: "npc", silent: true },
    { id: "thaddeus", name: "Thaddeus", type: "npc", down: true },
  ],
  places: [{ id: "bar", label: "The Bar" }],
}

test("cleanStoryWithStats counts PC line hijacks outside a hero's own reply", () => {
  // Round-end step trying to speak for a living PC (direct line + quoted action) -> 2 pcLineHijacks, 0 lines emitted.
  const round = cleanStoryWithStats(
    [
      { kind: "line", who: "thalbern", to: "bram", text: "We should go now." },
      { kind: "action", who: "lyra", to: "bram", text: 'Lyra nods. "Count me in."' },
      { kind: "line", who: "bram", to: "thalbern", text: "Two silver a bed." },
    ],
    testScene,
    { step: "round" }
  )
  assert.deepEqual(round.stats, { pcLineHijacks: 2, stageDrops: 0 })
  assert.deepEqual(
    round.beats.filter((b) => b.kind === "line").map((b) => (b.kind === "line" ? b.speaker : "")),
    ["bram"]
  )

  // A hero speaking in their own reply is allowed (0 hijacks); speaking for another hero is a hijack.
  const reply = cleanStoryWithStats(
    [
      { kind: "line", who: "thalbern", text: "Two beds, please." },
      { kind: "line", who: "lyra", text: "And ale." },
    ],
    testScene,
    { step: "reply", character: "thalbern" }
  )
  assert.deepEqual(reply.stats, { pcLineHijacks: 1, stageDrops: 0 })
  assert.deepEqual(
    reply.beats.map((b) => (b.kind === "line" ? b.speaker : "")),
    ["thalbern"]
  )
})

test("cleanStoryWithStats counts dropped stage references and disallowed speakers separately from PC hijacks", () => {
  const res = cleanStoryWithStats(
    [
      { kind: "narration", place: "secret-cellar", text: "Dust drifts across the floor." },
      { kind: "action", who: "ghost", to: "nobody", text: "A shadow moves." },
      { kind: "action", who: "bram", from: "rooftop", text: "Bram enters." },
      { kind: "line", who: "owlbear", text: "Leave my forest!" },
      { kind: "line", who: "thaddeus", text: "Gasp." },
      { kind: "action", text: "Something crashes." },
    ],
    testScene,
    { step: "npc", character: "bram" }
  )
  // 1 bad place + 2 bad ids (who=ghost, to=nobody) + 1 bad from + 1 silent line + 1 down line + 1 action missing who = 7
  assert.deepEqual(res.stats, {
    pcLineHijacks: 0,
    stageDrops: 7,
    drops: [
      'unknown place "secret-cellar"',
      'unknown who "ghost"',
      'unknown to "nobody"',
      'unknown from "rooftop"',
      'silent speaker "owlbear"',
      'down speaker "thaddeus"',
      "action missing who",
    ],
  })
})

test("cleanStoryMetered forwards stats to meter.storyClean without side effects when omitted", () => {
  const seen: StoryCleanStats[] = []
  const beats = cleanStoryMetered(
    [{ kind: "line", who: "thalbern", text: "I surrender!" }],
    testScene,
    { step: "npc", character: "bram" },
    { storyClean: (stats) => seen.push(stats) }
  )
  assert.deepEqual(beats, [])
  assert.deepEqual(seen, [{ pcLineHijacks: 1, stageDrops: 0 }])
})
