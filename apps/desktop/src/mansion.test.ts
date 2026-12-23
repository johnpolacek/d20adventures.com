import assert from "node:assert/strict"
import { test } from "node:test"
import { roomChanges } from "@d20/gm-core/story/room-changes"
import { absentGuards, mansionChanges, staffPresent, watchComes, watchStands } from "./mansion"

test("the room snapshot cannot reveal another room's journal or a later search", () => {
  const encounterId = "the-wine-cellar"
  const locked = { encounterId, order: 3, ...roomChanges(encounterId, {
    secrets: { "the-wine-cellar:hidden-alcove-latch": "found" },
    locks: { "the-wine-cellar:vault-lock": "locked" },
    traps: { "the-wine-cellar:vault-lightning-ward": "hidden" },
    props: { "other:drawer": { open: true } },
  }) }
  const opened = { encounterId, order: 4, ...roomChanges(encounterId, {
    props: { "the-wine-cellar:bottle-latch": { pulled: true }, "the-wine-cellar:drakovan-vault-door": { open: true } },
  }) }
  const turns = [locked, opened]
  assert.equal(mansionChanges(locked, turns), "hidden-alcove-latch:found")
  assert.equal(mansionChanges(opened, turns), "bottle-latch:pulled,drakovan-vault-door:open")
  assert.equal(mansionChanges({ encounterId, order: 1 }, turns), "")
  assert.equal(staffPresent(locked), false)
  const here = { id: "cellar-staff-here", text: "They enter." }
  assert.equal(staffPresent({ ...opened, sceneFacts: [here] }), true)
  assert.equal(staffPresent({ ...opened, sceneFacts: [here, { id: "cellar-staff-gone", text: "Alarm." }] }), false)
})

test("the watch comes on as the quarrel ends, or a round sooner once a hero has drawn blood", () => {
  assert.equal(watchComes(true, "the-dragonbone-inn", "watch-intervened"), true)
  assert.equal(watchComes(true, "the-dragonbone-inn", "compromise"), false)
  assert.equal(watchComes(false, undefined, undefined), false)
  assert.equal(watchStands(undefined), false)
  assert.equal(watchStands({ sceneFacts: [{ id: "weapons-drawn", text: "Steel is out." }] }), false)
  assert.equal(watchStands({ sceneFacts: [{ id: "watch-here", text: "The watch rings the hero." }] }), true)
})

test("Astrid's room survives a return, its niche waits for its own fact", () => {
  const turn = (order: number, id?: string) => ({ encounterId: "the-rangers-quarters", order, sceneFacts: id ? [{ id, text: id }] : [] })
  const turns = [turn(1), turn(2, "ranger-door-open"), turn(4), turn(5, "ranger-niche-open")]
  assert.equal(mansionChanges(turns[0], turns), "")
  assert.equal(mansionChanges(turns[2], turns), "ranger-door-open")
  assert.equal(mansionChanges(turns[3], turns), "ranger-door-open,ranger-niche-open")
})

test("the watchhouse pallet covers the drain on turns before discovery", () => {
  const encounterId = "kordavos-watchhouse-cell"
  const before = { encounterId, order: 1 }
  const found = { encounterId, order: 2, ...roomChanges(encounterId, {
    secrets: { "kordavos-watchhouse-cell:loose-drain-grate": "found" },
  }) }
  assert.equal(mansionChanges(found, [before, found]), "loose-drain-grate:found")
  assert.equal(mansionChanges(before, [before, found]), "")
})

test("Warehouse 14 shows the Oath Stone only after the padlock gives way", () => {
  const encounterId = "mystery-cargo"
  const turn = (order: number, status: "locked" | "unlocked" | "broken") => ({
    encounterId, order, ...roomChanges(encounterId, { locks: { "mystery-cargo:chained-crate-padlock": status } }),
  })
  const before = turn(1, "locked")
  for (const status of ["unlocked", "broken"] as const) {
    const after = turn(2, status)
    assert.equal(mansionChanges(before, [before, after]), "")
    assert.equal(mansionChanges(after, [before, after]), "chained-crate-padlock:" + status)
  }
})

test("Warehouse 14 shows only the guards the game put there", () => {
  const round = (...ids: string[]) => ({ characters: ["scarface-alaric", ...ids].map(id => ({ id })) })
  const reinhard = "npcs-1749163978757"
  const silas = "npcs-1749181492795"
  assert.deepEqual(absentGuards([round("warehouse-thug")]), [reinhard, silas])
  assert.deepEqual(absentGuards([round(reinhard, silas)]), ["warehouse-thug", "thug-b", "thug-c"])
  // One who fell in an earlier round was here, so he is down and not absent.
  assert.deepEqual(absentGuards([round(reinhard, silas), round(silas)]), ["warehouse-thug", "thug-b", "thug-c"])
})

test("the pier snapshots only visible changes, including a last search on the way out", () => {
  const locked = roomChanges("the-crate", { locks: { "the-crate:crate-iron-lock": "locked" } })
  const secrets = { "the-crate:crate-shipping-tally": "found", "other:secret": "found" } as const
  const found = roomChanges("the-crate", { secrets })
  for (const status of ["unlocked", "broken"] as const) {
    const state = { secrets, locks: { "the-crate:crate-iron-lock": status } }
    const opened = roomChanges("the-crate", state)
    assert.deepEqual(opened.roomChanges, ["crate-iron-lock:" + status, "crate-shipping-tally:found"])
    for (const end of ["the-end", "return-to-the-city"]) assert.deepEqual(roomChanges(end, state, "the-crate"), opened)
    assert.deepEqual(roomChanges("the-end", state, "the-escape"), {})
  }
  assert.deepEqual(locked, {})
  assert.deepEqual(found.roomChanges, ["crate-shipping-tally:found"])
})
