import assert from "node:assert/strict"
import { test } from "node:test"
import type * as THREE from "three"
import { VRLoadingSanctuary } from "./vr-loading"

// A headset session and the renderer that draws it, with what became of each.
function headset(run: (h: { room: VRLoadingSanctuary; renderer: THREE.WebGLRenderer; freed: () => number; over: () => boolean; left: () => number; leave: () => void }) => Promise<void> | void) {
  const page = Object.getOwnPropertyDescriptor(globalThis, "document")
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) } })
  let freed = 0
  let over = false
  let left = 0
  const ends = new Set<() => void>()
  const session = {
    addEventListener: (_: string, fn: () => void) => ends.add(fn),
    removeEventListener: (_: string, fn: () => void) => ends.delete(fn),
    end: async () => {
      over = true
      for (const fn of [...ends]) fn()
    },
  }
  const renderer = {
    domElement: { width: 1, height: 1, remove() {} },
    setAnimationLoop() {},
    dispose() {},
    forceContextLoss() {
      freed++
    },
  } as unknown as THREE.WebGLRenderer
  const room = new VRLoadingSanctuary(renderer, session as unknown as XRSession, "The Inn", "Loading", () => left++)
  return Promise.resolve(run({ room, renderer, freed: () => freed, over: () => over, left: () => left, leave: () => void session.end() })).finally(() => {
    if (page) Object.defineProperty(globalThis, "document", page)
    else Reflect.deleteProperty(globalThis, "document")
  })
}

test("a scene called off while it was built leaves the headset running for the next one", () =>
  headset(({ room, renderer, freed, over }) => {
    assert.equal(room.lend(), renderer)
    room.giveBack()
    assert.ok(room.active)
    assert.equal(room.lend(), renderer)
    room.handOn()
    assert.equal(over(), false)
    assert.equal(freed(), 0, "the stage that took it frees it")
  }))

test("a scene that cannot be built lets the player out, and frees the renderer once the session is over", () =>
  headset(async ({ room, freed, over }) => {
    room.lend()
    room.giveBack()
    room.dispose()
    assert.equal(over(), true)
    await new Promise((r) => setTimeout(r, 0))
    assert.equal(freed(), 1)
    room.dispose()
    assert.equal(freed(), 1)
  }))

test("a player who takes the headset off mid-build keeps the scene being built with its renderer", () =>
  headset(({ room, freed, left, leave }) => {
    room.lend()
    leave()
    assert.equal(left(), 1)
    assert.equal(room.active, false)
    assert.equal(freed(), 0)
    // Called off after all, it goes with nothing left to use it.
    room.giveBack()
    assert.equal(freed(), 1)
  }))
