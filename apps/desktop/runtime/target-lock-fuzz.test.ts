import assert from "node:assert/strict"
import test from "node:test"
import { createRng } from "@d20/gm-core/utils/game-utils"
import { TargetLockTable } from "./host"

test("fuzz: TargetLockTable enforces mutual exclusion, deadlock freedom, and idempotent release under overlapping multi-key load", async () => {
  const rng = createRng(0xc0ffee42)
  const table = new TargetLockTable()
  const keyPool = ["hero:lyra", "hero:poppen", "hero:thalbern", "npc:garlan", "npc:milos", "prop:chest"]
  const activeHolders = new Map<string, number>()

  const tasks = Array.from({ length: 120 }, (_, id) => {
    const count = 1 + Math.floor(rng() * 3)
    const keys = Array.from({ length: count }, () => keyPool[Math.floor(rng() * keyPool.length)])
    const unique = [...new Set(keys)]
    const holdTicks = Math.floor(rng() * 4)
    const doubleRelease = rng() < 0.25

    return (async () => {
      const release = await table.acquire(keys)
      try {
        // Mutual exclusion: no other task may hold any of our keys right now
        for (const k of unique) {
          assert.equal(activeHolders.has(k), false, `task ${id} overlapped key ${k} with task ${activeHolders.get(k)}`)
          assert.equal(table.held(k), true)
          activeHolders.set(k, id)
        }
        // Yield across microtasks / brief timers to force interleaving
        for (let t = 0; t < holdTicks; t++) {
          await new Promise<void>((r) => (t === 0 ? queueMicrotask(r) : setTimeout(r, 1)))
        }
        for (const k of unique) {
          assert.equal(activeHolders.get(k), id, `task ${id} lost ownership of ${k} mid-critical-section`)
        }
      } finally {
        for (const k of unique) activeHolders.delete(k)
        release()
        // Accidental duplicate release must NEVER drop a newly granted waiter's lock
        if (doubleRelease) {
          await new Promise<void>((r) => queueMicrotask(r))
          release()
        }
      }
    })()
  })

  await Promise.all(tasks)

  assert.equal(activeHolders.size, 0)
  for (const k of keyPool) {
    assert.equal(table.held(k), false, `key ${k} remained held after all tasks completed`)
  }
})
