import assert from "node:assert/strict"
import { test } from "node:test"
import { crossingAt, crossingOf, openBeside, topBetween } from "./crossings"

const sill = { sy: 0, ey: 0, top: 1.05, far: 0.79, method: "climb" }

test("a rail is climbed at leisure and vaulted in a fight, and a window is climbed through", () => {
  const rail = { ...sill, open: true }
  assert.equal(crossingOf(rail, 1.82, false), "Climb Over")
  assert.equal(crossingOf(rail, 1.82, true), "Vault")
  assert.equal(crossingOf({ ...rail, method: "vault" }, 1.82, false), "Vault")
  assert.equal(crossingOf(sill, 1.82, true), "Climb Over")
  assert.equal(crossingOf({ ...sill, method: "vault" }, 1.82, true), "Climb Over")
})

test("the set says how high a rail stands, and a window's frame leaves no room to vault", () => {
  const [from, to] = [{ x: 0, z: -0.4 }, { x: 0, z: 0.4 }]
  const rail = (_x: number, y: number, z: number) => Math.abs(z) < 0.1 && y < 1
  const window = (x: number, y: number, z: number) => Math.abs(z) < 0.1 && (y < 1 || Math.abs(x) > 0.31)
  assert.equal(topBetween((_x, z) => (Math.abs(z) < 0.1 ? 1 : 0), from, to, 0), 1)
  assert.equal(topBetween(() => 0, from, to, 0), undefined)
  assert.equal(openBeside(rail, from, to, 1), true)
  assert.equal(openBeside(window, from, to, 1), false)
})

test("a ladder, a wall, a leap and a sill over a small hero's head are crossed as before", () => {
  assert.equal(crossingOf({ ...sill, top: undefined, ey: 3 }, 1.82, false), null)
  assert.equal(crossingOf({ ...sill, top: 2.2 }, 1.82, true), null)
  assert.equal(crossingOf({ ...sill, far: 3 }, 1.82, true), null)
  assert.equal(crossingOf({ ...sill, method: "jump" }, 1.82, true), null)
  assert.equal(crossingOf(sill, 0.95, true), null)
  assert.equal(crossingOf({ ...sill, open: true }, 1.06, true), "Climb Over")
})

test("a figure leaves and lands on the ground at each end, and is held to the sill between", () => {
  const way = { sy: 0.2, ey: 0.5, top: 1.3 }
  const own = { top: 1.1, reach: 0.36 }
  for (const clip of ["Vault", "Climb Over"] as const) {
    assert.equal(crossingAt(clip, 0, way, own).y, 0.2)
    assert.ok(Math.abs(crossingAt(clip, 1, way, own).y - 0.5) < 1e-9)
    assert.ok(Math.abs(crossingAt(clip, 0.4, way, own).y - 0.2) < 1e-9)
    assert.ok(Math.abs(crossingAt(clip, 0.1, way, own).ahead) < 1e-9)
  }
})

test("someone small starts clear of the wall and lands clear of it", () => {
  const at = (share: number) => crossingAt("Climb Over", share, { sy: 0, ey: 0, top: 1 }, { top: 0.6, reach: 0.2 }).ahead
  assert.ok(Math.abs(at(0) + 0.16) < 1e-9)
  assert.ok(Math.abs(at(0.4)) < 1e-9)
  assert.ok(Math.abs(at(1) - 0.16) < 1e-9)
})
