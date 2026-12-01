import assert from "node:assert/strict"
import { test } from "node:test"
import { forAdventure, livePanel, replyKey } from "./stage-play-state"

test("a reply's draft is keyed to the round in play, not a past round being read", () => {
  type T = { _id: string; actor: string }
  const actorOf = (t: T) => ({ id: t.actor })
  const live = { _id: "t5", actor: "milos" }
  const past = { _id: "t3", actor: "branka" }
  assert.equal(replyKey({ live, past }, actorOf), replyKey({ live }, actorOf))
  assert.notEqual(replyKey({ live: { _id: "t6", actor: "milos" } }, actorOf), replyKey({ live }, actorOf))
  assert.notEqual(replyKey({ live: { _id: "t5", actor: "branka" } }, actorOf), replyKey({ live }, actorOf))
})

test("a merchant or map panel with nothing left to show is closed, so the stage's keys work again", () => {
  assert.equal(livePanel("merchant", { merchant: false, map: true }), null)
  assert.equal(livePanel("map", { merchant: true, map: false }), null)
  assert.equal(livePanel("merchant", { merchant: true, map: false }), "merchant")
  assert.equal(livePanel("map", { merchant: false, map: true }), "map")
  assert.equal(livePanel("journal", { merchant: false, map: false }), "journal")
  assert.equal(livePanel(null, { merchant: false, map: false }), null)
})

test("what was read or sent in one adventure is not carried into the next", () => {
  const kept = { adventureId: "adv-1", value: 1200 }
  assert.equal(forAdventure(kept, "adv-1"), 1200)
  assert.equal(forAdventure(kept, "adv-2"), null)
  assert.equal(forAdventure(null, "adv-1"), null)
})
