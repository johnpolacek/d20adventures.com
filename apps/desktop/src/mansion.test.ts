import assert from "node:assert/strict"
import { test } from "node:test"
import { roomChanges } from "@d20/gm-core/story/room-changes"
import { mansionChanges, staffPresent } from "./mansion"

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
