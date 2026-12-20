import { storyParagraphs } from "@d20/gm-core/story/render"
import assert from "node:assert/strict"
import { test } from "node:test"
import { forAdventure, journalSeen, journalUnread, livePanel, partyMenu, readJournal, recentStory, replyKey, stageSeconds } from "./stage-play-state"

test("the closing lines at the stones keep the clock from before the overnight rest, even on replay", () => {
  const talk = { _id: "t4", order: 4, previousClockSeconds: 1320 }
  const stones = { _id: "t5", order: 5, previousClockSeconds: 1380 }
  const home = { _id: "t6", order: 6, previousClockSeconds: 1440 }
  const turns = [home, stones, talk]
  assert.equal(stageSeconds([talk, stones], stones, stones._id, 1440), 1440)
  assert.equal(stageSeconds(turns, stones, home._id, 30900), 1440)
  assert.equal(stageSeconds(turns, talk, home._id, 30900), 1380)
  assert.equal(stageSeconds(turns, home, home._id, 30900), 30900)
})

test("older saves use the authored sky for past scenes and keep the live clock", () => {
  const stones = { _id: "t5", order: 5 }
  const home = { _id: "t6", order: 6 }
  const turns = [stones, home]
  assert.equal(stageSeconds(turns, stones, home._id, 30900), 0)
  assert.equal(stageSeconds(turns, home, home._id, 30900), 30900)
})

test("Hero goes straight to the lone hero, and another hero or a traveling companion makes it Party", () => {
  const hero = { id: "thalbern", type: "pc" }
  const npc = { id: "scout", type: "npc", side: "party" }
  const solo = { label: "Hero", solo: hero, members: [hero] }
  assert.deepEqual(partyMenu([npc, hero]), solo)
  for (const controlledBy of ["ai", "human"]) {
    const other = { id: "branka", type: "pc", controlledBy }
    assert.deepEqual(partyMenu([hero, other, npc]), { label: "Party", solo: undefined, members: [hero, other] })
  }
  const scout = { id: npc.id, name: "Scout", active: true, joinedAtEncounterId: "gate" }
  assert.deepEqual(partyMenu([hero, npc], { companions: { scout } }), { label: "Party", solo: undefined, members: [hero, npc] })
  assert.deepEqual(partyMenu([hero, npc], { companions: { scout: { ...scout, active: false } } }), solo)
  assert.deepEqual(partyMenu([hero, npc], { companions: { scout: { ...scout, departed: true } } }), solo)
})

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

test("the journal's tabs are unread when a fact, objective or found entry is new since the tab was open", () => {
  const first = journalSeen({
    quests: { objective: { title: "Gate", text: "Get in." }, facts: [{ id: "milestone:gate" }] },
    lore: [{ id: "history:old" }, { id: "places:locked:1", locked: true }],
  })
  // What is there on load counts as read.
  let read = readJournal(null, first, null)
  assert.deepEqual(journalUnread(first, read), { quests: false, lore: false })
  assert.equal(journalUnread(first, null).quests, false)
  // A new fact and a place found, with the journal closed.
  const next = journalSeen({
    quests: { objective: { title: "Gate", text: "Get in." }, facts: [{ id: "milestone:gate" }, { id: "flag:gate.paid" }] },
    lore: [{ id: "history:old" }, { id: "places:city/gate" }],
  })
  assert.equal(readJournal(read, next, null), read)
  assert.deepEqual(journalUnread(next, read), { quests: true, lore: true })
  // Opening Quests reads the quests only.
  read = readJournal(read, next, "quests")
  assert.deepEqual(journalUnread(next, read), { quests: false, lore: true })
  read = readJournal(read, next, "lore")
  assert.deepEqual(journalUnread(next, read), { quests: false, lore: false })
  assert.equal(readJournal(read, next, "lore"), read)
  // A new objective alone marks the quests.
  const moved = journalSeen({ quests: { objective: { title: "Square", text: "Settle it." }, facts: [{ id: "milestone:gate" }, { id: "flag:gate.paid" }] }, lore: [] })
  assert.equal(journalUnread(moved, read).quests, true)
})

test("the dock keeps the spoken exchange and final narration, excluding other scenes, raw replies and unrelated beats", () => {
  const paragraphs = storyParagraphs([
    { kind: "narration", by: { step: "round" }, text: "Back at the pier." },
    { kind: "action", by: { step: "intro" }, actor: "silas", text: "Silas steps forward." },
    { kind: "line", by: { step: "intro" }, speaker: "silas", text: "Well?" },
    { kind: "line", by: { step: "intro" }, speaker: "silas", text: "Is it real?" },
    { kind: "line", by: { step: "intro" }, speaker: "aelar", text: "The lid stays shut." },
    { kind: "reply", by: { step: "reply", character: "poppen" }, character: "poppen", text: "I hide." },
    { kind: "narration", by: { step: "round" }, text: "Only magic can tell." },
    { kind: "line", by: { step: "npc", for: "poppen" }, speaker: "guard", text: "Who goes there?" },
  ])
  assert.deepEqual(recentStory(paragraphs, [true, true, true, true, true, false], 1), [
    { text: "Silas steps forward.", speaker: undefined },
    { text: '"Well? Is it real?"', speaker: "silas" },
    { text: '"The lid stays shut."', speaker: "aelar" },
    { text: "Only magic can tell.", speaker: undefined },
  ])
  assert.deepEqual(recentStory([], undefined), [])
})
