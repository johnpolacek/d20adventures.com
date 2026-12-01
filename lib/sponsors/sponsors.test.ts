import assert from "node:assert/strict"
import { test } from "node:test"
import { budgetUsdOf, centsOf, checkProfile, cleanSponsorUrl, playthroughsOf, validAmount } from "./math"
import { approvedStatus, chargeSponsors, nextActive, type QueueRow } from "./queue"

const cents = (usd: number) => Math.round(usd * 100)

test("a sponsorship funds two thirds of what is paid", () => {
  assert.equal(cents(budgetUsdOf(500)), 333)
  assert.equal(cents(budgetUsdOf(2000)), 1333)
  assert.equal(cents(budgetUsdOf(10000)), 6667)
})

test("playthroughs round, and never fall below one", () => {
  assert.equal(playthroughsOf(budgetUsdOf(2000), 0.25), 53)
  assert.equal(playthroughsOf(0.01, 0.25), 1)
  assert.equal(playthroughsOf(10, 0), 1)
})

test("amounts are whole cents, $5 or more", () => {
  assert.equal(centsOf("5"), 500)
  assert.equal(centsOf("$12.50"), 1250)
  assert.equal(centsOf("12.505"), null)
  assert.equal(centsOf("-5"), null)
  assert.equal(centsOf("abc"), null)
  assert.ok(validAmount(500))
  assert.ok(!validAmount(499))
  assert.ok(!validAmount(550.5))
})

test("sponsor links are https only", () => {
  assert.equal(cleanSponsorUrl("https://example.com"), "https://example.com/")
  assert.equal(cleanSponsorUrl("  https://example.com/a?b=1 "), "https://example.com/a?b=1")
  for (const bad of ["http://example.com", "javascript:alert(1)", "example.com", "https://user:pw@example.com", "https://localhost", "ftp://example.com", "data:text/html,hi", ""]) {
    assert.equal(cleanSponsorUrl(bad), null, bad)
  }
  assert.equal(cleanSponsorUrl(`https://example.com/${"a".repeat(300)}`), null)
})

test("a profile needs a name unless anonymous, and anonymous keeps nothing", () => {
  assert.deepEqual(checkProfile({ displayName: "  ", anonymous: false }).ok, false)
  assert.deepEqual(checkProfile({ displayName: "Mira", url: "http://x.com" }).ok, false)
  assert.deepEqual(checkProfile({ displayName: "Mira", message: "x".repeat(121) }).ok, false)
  assert.deepEqual(checkProfile({ displayName: "Mira", url: "https://x.com", message: "hi", anonymous: true }), { ok: true, profile: { displayName: "", anonymous: true } })
  assert.deepEqual(checkProfile({ displayName: " Mira  Vale ", url: "https://x.com", message: " Roll well " }), {
    ok: true,
    profile: { displayName: "Mira Vale", anonymous: false, url: "https://x.com/", message: "Roll well" },
  })
})

const row = (id: string, status: QueueRow["status"], remainingUsd: number, paidAt: number): QueueRow => ({ id, status, remainingUsd, paidAt, createdAt: paidAt })

test("the active sponsor pays, and keeps the rest", () => {
  const { patches, ownerUsd } = chargeSponsors([row("a", "active", 3, 1), row("b", "queued", 5, 2)], 1, 100)
  assert.equal(ownerUsd, 0)
  assert.deepEqual(patches, [{ id: "a", remainingUsd: 2 }])
})

test("a spent sponsor is depleted, the oldest queued takes over and pays the spill", () => {
  const rows = [row("a", "active", 0.5, 1), row("c", "queued", 5, 3), row("b", "queued", 5, 2)]
  const { patches, ownerUsd } = chargeSponsors(rows, 0.75, 100)
  assert.equal(ownerUsd, 0)
  assert.deepEqual(patches, [
    { id: "a", status: "depleted", remainingUsd: 0, depletedAt: 100 },
    { id: "b", status: "active", activatedAt: 100, remainingUsd: 4.75 },
  ])
})

test("spill past the last sponsor goes to the owner's day", () => {
  const { patches, ownerUsd } = chargeSponsors([row("a", "active", 0.5, 1), row("b", "queued", 0.25, 2)], 1, 100)
  assert.equal(Math.round(ownerUsd * 100), 25)
  assert.deepEqual(
    patches.map((p) => [p.id, p.status]),
    [
      ["a", "depleted"],
      ["b", "depleted"],
    ]
  )
})

test("with no sponsors, the owner pays it all", () => {
  assert.deepEqual(chargeSponsors([row("a", "depleted", 0, 1), row("r", "refunded", 0, 2)], 0.3, 100), { patches: [], ownerUsd: 0.3 })
})

test("a queue with no active sponsor promotes the oldest first", () => {
  const { patches } = chargeSponsors([row("b", "queued", 5, 2)], 1, 100)
  assert.deepEqual(patches, [{ id: "b", status: "active", activatedAt: 100, remainingUsd: 4 }])
})

test("an approved sponsor is active only when no one else is", () => {
  assert.equal(approvedStatus([]), "active")
  assert.equal(approvedStatus([row("a", "depleted", 0, 1)]), "active")
  assert.equal(approvedStatus([row("a", "active", 1, 1)]), "queued")
  assert.equal(nextActive([row("c", "queued", 1, 3), row("b", "queued", 1, 2), row("a", "pending_review", 1, 1)]), "b")
})
