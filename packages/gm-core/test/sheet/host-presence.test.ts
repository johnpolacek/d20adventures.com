import assert from "node:assert/strict"
import test from "node:test"
import { computeClockOffset, HOST_ONLINE_MS, hostOnline, hostSeenOnline } from "../../src/host/table"

test("hostSeenOnline and hostOnline respect HOST_ONLINE_MS and skewed clocks via offset", () => {
  const serverNow = 1_700_000_000_000
  const freshSeen = serverNow - 20_000
  const staleSeen = serverNow - HOST_ONLINE_MS - 1

  assert.equal(hostSeenOnline(null, serverNow), false)
  assert.equal(hostSeenOnline(undefined, serverNow), false)
  assert.equal(hostSeenOnline(freshSeen, serverNow), true)
  assert.equal(hostSeenOnline(staleSeen, serverNow), false)
  assert.equal(hostOnline({ host: { seenAt: freshSeen } }, serverNow), true)
  assert.equal(hostOnline({ host: {} }, serverNow), false)

  // Client clock 5 minutes ahead of server would wrongly look offline without offset, and online with offset.
  const clientAhead = serverNow + 5 * 60_000
  assert.equal(hostSeenOnline(freshSeen, clientAhead), false)
  const offset = computeClockOffset(serverNow, clientAhead - 40, clientAhead + 40)
  assert.equal(offset, -5 * 60_000)
  assert.equal(hostSeenOnline(freshSeen, clientAhead + offset), true)
})

test("computeClockOffset cancels symmetric half-RTT and guards non-finite inputs", () => {
  assert.equal(computeClockOffset(10_000, 9_900, 10_100), 0)
  assert.equal(computeClockOffset(10_500, 9_950, 10_050), 500)
  assert.equal(computeClockOffset(Number.NaN, 100, 200), 0)
})
