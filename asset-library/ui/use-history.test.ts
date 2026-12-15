import assert from "node:assert/strict"
import { test } from "node:test"
import {
  commitHistory,
  createHistory,
  createHistorySession,
  HISTORY_PAUSE_MS,
  HISTORY_RELEASE_MS,
  isHistoryShortcut,
  redoHistory,
  undoHistory,
  valuesAlike,
} from "./use-history"

interface Transform {
  position: [number, number, number]
  rotationDeg: [number, number, number]
  scale: [number, number, number]
}

const makeTransform = (x: number, ry = 0, s = 1): Transform => ({
  position: [x, 0, 0],
  rotationDeg: [0, ry, 0],
  scale: [s, s, s],
})

function fakeClock() {
  let now = 0
  let nextId = 1
  const pending = new Map<number, { at: number; fn: () => void }>()
  return {
    schedule: (fn: () => void, ms: number) => {
      const id = nextId++
      pending.set(id, { at: now + ms, fn })
      return id as unknown as ReturnType<typeof setTimeout>
    },
    cancel: (id: ReturnType<typeof setTimeout> | undefined) => {
      if (id !== undefined) pending.delete(id as unknown as number)
    },
    advance: (ms: number) => {
      now += ms
      while (true) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)
        if (!due.length) break
        const [id, task] = due[0]
        pending.delete(id)
        task.fn()
      }
    },
  }
}

test("pure stack helpers commit, deduplicate, undo, redo, clear future, and cap limit", () => {
  const a = makeTransform(0)
  const b = makeTransform(0.1)
  const c = makeTransform(0.2)
  const d = makeTransform(0.3)

  assert.equal(valuesAlike(a, makeTransform(0)), true)
  assert.equal(valuesAlike(a, b), false)

  let stack = createHistory<Transform>(null)
  stack = commitHistory(stack, a)
  assert.deepEqual(stack.past, [])
  assert.deepEqual(stack.present, a)

  // Committing an identical value is a no-op.
  const same = commitHistory(stack, makeTransform(0))
  assert.equal(same, stack)

  stack = commitHistory(stack, b, 2)
  stack = commitHistory(stack, c, 2)
  assert.equal(stack.past.length, 2)
  assert.deepEqual(stack.present, c)

  // Cap at limit = 2 drops oldest entry (a).
  stack = commitHistory(stack, d, 2)
  assert.equal(stack.past.length, 2)
  assert.deepEqual(stack.past, [b, c])

  stack = undoHistory(stack)
  assert.deepEqual(stack.present, c)
  assert.deepEqual(stack.future, [d])

  stack = redoHistory(stack)
  assert.deepEqual(stack.present, d)
  assert.deepEqual(stack.future, [])

  // New commit after undo clears future.
  stack = undoHistory(stack)
  stack = commitHistory(stack, makeTransform(0.5), 10)
  assert.deepEqual(stack.future, [])
})

test("session coalesces pointer drags into one undo step on release (+120ms)", () => {
  const clock = fakeClock()
  const changes: { undo: number; redo: number }[] = []
  const session = createHistorySession<Transform>(makeTransform(0), {
    schedule: clock.schedule,
    cancel: clock.cancel,
    onChange: (c) => changes.push(c),
  })

  session.pointerDown()
  for (let i = 1; i <= 10; i++) session.sync(makeTransform(i * 0.05))
  // Mid-drag: nothing committed and undo is blocked.
  assert.deepEqual(session.counts(), { undo: 0, redo: 0 })
  assert.equal(session.undo(), null)

  session.pointerUp()
  clock.advance(HISTORY_RELEASE_MS - 10)
  assert.deepEqual(session.counts(), { undo: 0, redo: 0 })

  clock.advance(10)
  assert.deepEqual(session.counts(), { undo: 1, redo: 0 })

  const back = session.undo()
  assert.deepEqual(back, makeTransform(0))
  assert.deepEqual(session.counts(), { undo: 0, redo: 1 })

  const forward = session.redo()
  assert.deepEqual(forward, makeTransform(0.5))
  assert.deepEqual(session.counts(), { undo: 1, redo: 0 })
  assert.ok(changes.length >= 3)

  // State updates that flush asynchronously right after pointerUp still settle on releaseMs (120ms), not pauseMs (500ms).
  session.pointerDown()
  session.pointerUp()
  session.sync(makeTransform(0.75))
  clock.advance(HISTORY_RELEASE_MS)
  assert.deepEqual(session.counts(), { undo: 2, redo: 0 })
})

test("session coalesces rapid keyboard nudges into one step after 500ms pause and resets cleanly", () => {
  const clock = fakeClock()
  const session = createHistorySession<Transform>(makeTransform(0), {
    schedule: clock.schedule,
    cancel: clock.cancel,
  })

  session.sync(makeTransform(0.01))
  clock.advance(200)
  session.sync(makeTransform(0.02))
  clock.advance(200)
  session.sync(makeTransform(0.03))
  assert.deepEqual(session.counts(), { undo: 0, redo: 0 })

  clock.advance(HISTORY_PAUSE_MS)
  assert.deepEqual(session.counts(), { undo: 1, redo: 0 })

  // Pending edit settles immediately if undo is invoked before the pause finishes.
  session.sync(makeTransform(0.04))
  clock.advance(100)
  const undone = session.undo()
  assert.deepEqual(undone, makeTransform(0.03))
  assert.deepEqual(session.counts(), { undo: 1, redo: 1 })

  // Resetting clears both stacks and re-baselines on the next non-null value without recording a step.
  session.reset(null)
  assert.deepEqual(session.counts(), { undo: 0, redo: 0 })
  session.sync(makeTransform(1.5))
  clock.advance(HISTORY_PAUSE_MS)
  assert.deepEqual(session.counts(), { undo: 0, redo: 0 })
})

test("isHistoryShortcut handles ⌘Z / ⇧⌘Z / Ctrl+Z / Ctrl+Y and ignores text inputs", () => {
  const base = { metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null }
  assert.equal(isHistoryShortcut({ ...base, key: "z", metaKey: true }), "undo")
  assert.equal(isHistoryShortcut({ ...base, key: "Z", metaKey: true, shiftKey: true }), "redo")
  assert.equal(isHistoryShortcut({ ...base, key: "z", ctrlKey: true }), "undo")
  assert.equal(isHistoryShortcut({ ...base, key: "y", ctrlKey: true }), "redo")
  assert.equal(isHistoryShortcut({ ...base, key: "z", metaKey: true, altKey: true }), null)
  assert.equal(isHistoryShortcut({ ...base, key: "z", metaKey: true, defaultPrevented: true }), null)

  // Preserves native undo inside text inputs / textareas, but allows range/checkbox inputs.
  const textTarget = { closest: (sel: string) => (sel.includes("textarea") ? {} : null) }
  assert.equal(isHistoryShortcut({ ...base, key: "z", metaKey: true, target: textTarget }), null)
})
