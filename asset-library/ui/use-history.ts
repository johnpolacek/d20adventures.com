"use client"

import { useCallback, useEffect, useRef, useState } from "react"

// Undo and redo for an editable value. Changes made while a pointer is down (a gizmo drag, pose, or slider) coalesce
// into one step shortly after release; changes from keyboard or number inputs coalesce into one step after a brief pause.

export const HISTORY_LIMIT = 100
// How long a keyboard/input change waits for the next before closing as one step.
export const HISTORY_PAUSE_MS = 500
// How long a change waits after pointer release, for any state updated by release itself.
export const HISTORY_RELEASE_MS = 120

export interface HistoryStack<T> {
  past: T[]
  present: T | null
  future: T[]
}

export interface HistoryCounts {
  undo: number
  redo: number
}

export function valuesAlike<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a)
    const kb = Object.keys(b)
    if (ka.length === kb.length && ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))) {
      return true
    }
    return JSON.stringify(a) === JSON.stringify(b)
  }
  return false
}

export function createHistory<T>(initial: T | null = null): HistoryStack<T> {
  return { past: [], present: initial, future: [] }
}

export function commitHistory<T>(stack: HistoryStack<T>, next: T, limit = HISTORY_LIMIT): HistoryStack<T> {
  if (stack.present === null) return { past: [], present: next, future: [] }
  if (valuesAlike(next, stack.present)) return stack
  const keep = limit > 1 ? stack.past.slice(1 - limit) : []
  return {
    past: [...keep, stack.present],
    present: next,
    future: [],
  }
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0 || stack.present === null) return stack
  const back = stack.past[stack.past.length - 1]
  return {
    past: stack.past.slice(0, -1),
    present: back,
    future: [...stack.future, stack.present],
  }
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0 || stack.present === null) return stack
  const forward = stack.future[stack.future.length - 1]
  return {
    past: [...stack.past, stack.present],
    present: forward,
    future: stack.future.slice(0, -1),
  }
}

export interface ShortcutEventLike {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  defaultPrevented?: boolean
  target?: { closest?: (selector: string) => unknown } | null
}

/** Recognizes ⌘Z / Ctrl+Z (undo) and ⇧⌘Z / ⇧Ctrl+Z / Ctrl+Y (redo), preserving native undo in text inputs. */
export function isHistoryShortcut(e: ShortcutEventLike): "undo" | "redo" | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.defaultPrevented) return null
  const key = e.key.toLowerCase()
  const again = key === "y" && e.ctrlKey
  if (key !== "z" && !again) return null
  if (e.target?.closest?.("textarea, input:not([type=range]):not([type=checkbox]), [contenteditable]")) return null
  return again || e.shiftKey ? "redo" : "undo"
}

export interface HistorySessionOptions {
  limit?: number
  pauseMs?: number
  releaseMs?: number
  schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>
  cancel?: (id: ReturnType<typeof setTimeout> | undefined) => void
  onChange?: (counts: HistoryCounts) => void
}

export interface HistorySession<T> {
  sync: (now: T | null) => void
  pointerDown: () => void
  pointerUp: () => void
  settle: () => void
  undo: () => T | null
  redo: () => T | null
  reset: (initial?: T | null) => void
  counts: () => HistoryCounts
  dispose: () => void
}

/** Framework-free batched history controller used by `useHistory` and unit tests. */
export function createHistorySession<T>(initial: T | null = null, opts: HistorySessionOptions = {}): HistorySession<T> {
  const limit = opts.limit ?? HISTORY_LIMIT
  const pauseMs = opts.pauseMs ?? HISTORY_PAUSE_MS
  const releaseMs = opts.releaseMs ?? HISTORY_RELEASE_MS
  const schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms))
  const cancel = opts.cancel ?? ((id) => clearTimeout(id))

  let stack = createHistory<T>(initial)
  let current: T | null = initial
  let timer: ReturnType<typeof setTimeout> | undefined
  let pressed = false
  let releasing = false

  const counts = (): HistoryCounts => ({ undo: stack.past.length, redo: stack.future.length })
  const notify = () => opts.onChange?.(counts())

  const clearTimer = () => {
    if (timer !== undefined) {
      cancel(timer)
      timer = undefined
    }
  }

  const settle = () => {
    clearTimer()
    releasing = false
    if (current === null) return
    const next = commitHistory(stack, current, limit)
    if (next === stack) return
    stack = next
    notify()
  }

  const sync = (now: T | null) => {
    current = now
    if (now === null) {
      clearTimer()
      return
    }
    if (stack.present === null) {
      clearTimer()
      stack = createHistory(now)
      notify()
      return
    }
    if (valuesAlike(now, stack.present)) {
      clearTimer()
      return
    }
    if (pressed) return
    clearTimer()
    timer = schedule(settle, releasing ? releaseMs : pauseMs)
  }

  const pointerDown = () => {
    releasing = false
    settle()
    pressed = true
  }

  const pointerUp = () => {
    if (!pressed) return
    pressed = false
    releasing = true
    clearTimer()
    timer = schedule(settle, releaseMs)
  }

  const undo = (): T | null => {
    if (pressed) return null
    settle()
    const next = undoHistory(stack)
    if (next === stack || next.present === null) return null
    stack = next
    current = next.present
    notify()
    return next.present
  }

  const redo = (): T | null => {
    if (pressed) return null
    settle()
    const next = redoHistory(stack)
    if (next === stack || next.present === null) return null
    stack = next
    current = next.present
    notify()
    return next.present
  }

  const reset = (nextInitial: T | null = null) => {
    clearTimer()
    pressed = false
    releasing = false
    current = nextInitial
    stack = createHistory(nextInitial)
    notify()
  }

  return { sync, pointerDown, pointerUp, settle, undo, redo, reset, counts, dispose: clearTimer }
}

export interface UseHistoryOptions {
  /** When false, ignores updates and detaches pointer/keyboard listeners. Defaults to true. */
  enabled?: boolean
  /** Changing this key clears past/future and re-baselines history cleanly. */
  resetKey?: string | number | null
  limit?: number
}

/**
 * `now` is the current editable value (or null while inactive/loading). `restore` applies an undone or redone snapshot.
 */
export function useHistory<T>(now: T | null, restore: (step: T) => void, options: UseHistoryOptions = {}) {
  const { enabled = true, resetKey = null, limit = HISTORY_LIMIT } = options
  const restoreRef = useRef(restore)
  restoreRef.current = restore

  const [steps, setSteps] = useState<HistoryCounts>({ undo: 0, redo: 0 })
  const sessionRef = useRef<HistorySession<T> | null>(null)
  if (!sessionRef.current) {
    sessionRef.current = createHistorySession<T>(enabled ? now : null, {
      limit,
      onChange: (next) => setSteps((prev) => (prev.undo === next.undo && prev.redo === next.redo ? prev : next)),
    })
  }

  const lastResetKey = useRef(resetKey)
  useEffect(() => {
    const session = sessionRef.current!
    if (lastResetKey.current !== resetKey) {
      lastResetKey.current = resetKey
      session.reset(enabled ? now : null)
      return
    }
    if (!enabled) {
      session.reset(null)
      return
    }
    session.sync(now)
  }, [now, enabled, resetKey])

  useEffect(() => {
    if (!enabled) return
    const session = sessionRef.current!
    const down = () => session.pointerDown()
    const up = () => session.pointerUp()
    document.addEventListener("pointerdown", down, true)
    document.addEventListener("pointerup", up, true)
    document.addEventListener("pointercancel", up, true)
    window.addEventListener("blur", up)
    return () => {
      session.dispose()
      document.removeEventListener("pointerdown", down, true)
      document.removeEventListener("pointerup", up, true)
      document.removeEventListener("pointercancel", up, true)
      window.removeEventListener("blur", up)
    }
  }, [enabled])

  const undo = useCallback(() => {
    if (!enabled) return
    const back = sessionRef.current?.undo()
    if (back !== null && back !== undefined) restoreRef.current(back)
  }, [enabled])

  const redo = useCallback(() => {
    if (!enabled) return
    const forward = sessionRef.current?.redo()
    if (forward !== null && forward !== undefined) restoreRef.current(forward)
  }, [enabled])

  const reset = useCallback((initial: T | null = null) => {
    sessionRef.current?.reset(initial)
  }, [])

  // ⌘Z and ⇧⌘Z, or Ctrl+Z / Ctrl+Y, anywhere while enabled. Text inputs keep their own native undo.
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      const action = isHistoryShortcut({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        defaultPrevented: e.defaultPrevented,
        target: e.target as HTMLElement | null,
      })
      if (!action) return
      e.preventDefault()
      if (action === "redo") redo()
      else undo()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [enabled, undo, redo])

  return { undo, redo, reset, canUndo: steps.undo > 0, canRedo: steps.redo > 0 }
}
