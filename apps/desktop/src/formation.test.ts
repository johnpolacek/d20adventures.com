import assert from "node:assert/strict"
import { test } from "node:test"
import { FOLLOW_OVER, followFormation, type FormationInput, type FormationStep, NEAR, SPACING } from "./formation"

const open = () => true
const three = [
  { id: "lyra", x: 1, z: -1 },
  { id: "branka", x: -1, z: 0 },
  { id: "poppen", x: 0, z: -2 },
]
const input = (over: Partial<FormationInput> = {}): FormationInput => ({
  leaderId: "thalbern",
  leaderFrom: { x: 0, z: 0 },
  leaderTo: { x: 0, z: 8 },
  companions: three,
  occupied: [],
  isClear: open,
  ...over,
})
const far = (s: FormationStep, p: { x: number; z: number }) => Math.hypot(s.to[0] - p.x, s.to[1] - p.z)

function assertSpaced(steps: FormationStep[], others: { x: number; z: number }[]) {
  steps.forEach((s, i) => {
    for (const o of others) assert.ok(far(s, o) >= SPACING - 1e-6, `${s.id} is ${far(s, o)} m from someone`)
    for (const t of steps.slice(i + 1)) assert.ok(far(s, { x: t.to[0], z: t.to[1] }) >= SPACING - 1e-6, `${s.id} crowds ${t.id}`)
  })
}

test("in the open the party makes a wedge behind the leader, whichever way they went", () => {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const leaderTo = { x: Math.sin(a) * 8, z: Math.cos(a) * 8 }
    const steps = followFormation(input({ leaderTo }))
    assert.equal(steps.length, 3)
    assertSpaced(steps, [leaderTo])
    const sides = steps.map((s) => {
      const d = far(s, leaderTo)
      assert.ok(d >= 1.35 && d <= 2.35, `${s.id} is ${d} m off`)
      const [dx, dz] = [s.to[0] - leaderTo.x, s.to[1] - leaderTo.z]
      assert.ok(dx * Math.sin(a) + dz * Math.cos(a) < -1, "behind the leader")
      assert.deepEqual(s.face, [leaderTo.x, leaderTo.z])
      return Math.round(dx * Math.cos(a) - dz * Math.sin(a)) + 0
    })
    assert.deepEqual(sides.sort(), [-1, 0, 1], "one on each side and one at the back")
  }
})

test("a bigger party still keeps its distance", () => {
  const companions = [...three, { id: "a", x: 2, z: 0 }, { id: "b", x: -2, z: 0 }]
  const steps = followFormation(input({ companions }))
  assert.equal(steps.length, 5)
  assertSpaced(steps, [{ x: 0, z: 8 }])
})

test("they set off one behind another, each near the leader's pace", () => {
  const steps = followFormation(input())
  steps.forEach((s, i) => {
    assert.ok(s.delay >= 0.22 && s.delay <= 0.55, `delay ${s.delay}`)
    assert.ok(s.tempo >= 0.95 && s.tempo <= 1.05, `tempo ${s.tempo}`)
    if (i) assert.ok(s.delay > steps[i - 1].delay)
  })
})

test("the same party stands the same way, in whatever order it is listed", () => {
  const steps = followFormation(input())
  assert.deepEqual(followFormation(input()), steps)
  assert.deepEqual(followFormation(input({ companions: [...three].reverse() })), steps)
  assert.deepEqual(steps.map((s) => s.id), ["branka", "lyra", "poppen"])
})

test("in a narrow way no one stands in a wall, and one with no room stays put", () => {
  const isClear = (x: number) => Math.abs(x) < 0.5
  const steps = followFormation(input({ isClear }))
  assert.ok(steps.length >= 1 && steps.length < 3, `${steps.length} fit`)
  for (const s of steps) assert.ok(isClear(s.to[0]))
  assertSpaced(steps, [{ x: 0, z: 8 }])
})

test("in a room just entered they stand beside the leader, and nowhere at all when nothing is clear", () => {
  const steps = followFormation(input({ isClear: (_x, z) => z > 7.5 }))
  assert.equal(steps.length, 2)
  for (const s of steps) assert.ok(s.to[1] > 7.5)
  assert.deepEqual(followFormation(input({ isClear: () => false })), [])
})

test("no one is put on the far side of a thin wall", () => {
  // The wall runs along the leader's left, with open floor past it.
  const isClear = (x: number) => x < 0.6 || x > 1.05
  const steps = followFormation(input({ isClear }))
  assert.equal(steps.length, 3)
  for (const s of steps) assert.ok(s.to[0] < 0.6, `${s.id} is at ${s.to[0]}`)
})

test("they keep clear of everyone already there", () => {
  const occupied = [
    { id: "innkeeper", x: 0.95, z: 6.7 },
    { id: "guard", x: 0, z: 5.7 },
  ]
  const steps = followFormation(input({ occupied }))
  assert.equal(steps.length, 3)
  assertSpaced(steps, [{ x: 0, z: 8 }, ...occupied])
})

test("a companion already near and well placed stays, and the others keep clear of them", () => {
  const near = { id: "branka", x: 1, z: 6.8 }
  const steps = followFormation(input({ companions: [near, three[0]] }))
  assert.deepEqual(steps.map((s) => s.id), ["lyra"])
  assertSpaced(steps, [near, { x: 0, z: 8 }])
  assert.ok(Math.hypot(near.x, near.z - 8) < NEAR)
})

test("one the leader has walked up against makes room", () => {
  const steps = followFormation(input({ companions: [{ id: "branka", x: 0.3, z: 7.8 }] }))
  assert.equal(steps.length, 1)
  assertSpaced(steps, [{ x: 0, z: 8 }])
})

test("a companion with nowhere to go counts as standing where they are", () => {
  // Two fit in this narrow way, and Poppen, last of the three, would be left standing where one of them is to stop.
  const poppen = { id: "poppen", x: 0, z: 5 }
  const isClear = (x: number) => Math.abs(x) < 0.5
  const pair = [three[0], three[1]]
  assert.equal(followFormation(input({ companions: pair, isClear })).length, 2)
  const steps = followFormation(input({ companions: [...pair, poppen], isClear }))
  assert.ok(steps.length > 0)
  assertSpaced(steps, [poppen, { x: 0, z: 8 }])
})

test("a leader who has not moved leads no one, and is never their own companion", () => {
  assert.deepEqual(followFormation(input({ leaderTo: { x: 0, z: 0 } })), [])
  const steps = followFormation(input({ companions: [...three, { id: "thalbern", x: 0, z: 0 }], occupied: [{ id: "thalbern", x: 0, z: 0 }] }))
  assert.deepEqual(steps, followFormation(input()))
  assert.equal(FOLLOW_OVER, 2.5)
})
