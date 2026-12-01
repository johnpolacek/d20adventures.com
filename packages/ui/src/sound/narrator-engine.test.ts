import assert from "node:assert/strict"
import test from "node:test"
import { holdNarratorEngine, type NarratorClip, type NarratorEngine, narrationClips, narratorReady, onNarratorChange, setNarratorEngine, warmNarrator } from "./narrator"

const tick = () => new Promise((r) => setTimeout(r, 0))

// An engine whose sentences wait until told, and which records what was aborted.
function fakeEngine(load: () => Promise<void> = async () => {}) {
  const asked: { text: string; signal?: AbortSignal; resolve: (c: NarratorClip) => void }[] = []
  const engine: NarratorEngine = {
    load,
    say: (text, _voice, signal) =>
      new Promise<NarratorClip>((resolve, reject) => {
        asked.push({ text, signal, resolve })
        signal?.addEventListener("abort", () => reject(signal.reason))
      }),
  }
  return { engine, asked }
}

test("a sentence one paragraph lets go is kept when the next takes it up in the same turn", async () => {
  const { engine, asked } = fakeEngine()
  setNarratorEngine(engine)
  const [piece] = narrationClips("The road bends north toward the pass.", "bf_emma")
  const first = new AbortController()
  void piece.clip(first.signal).catch(() => {})
  const second = new AbortController()
  first.abort()
  void piece.clip(second.signal).catch(() => {})
  await tick()
  assert.equal(asked.length, 1)
  assert.equal(asked[0].signal?.aborted, false)
  second.abort()
  await tick()
  assert.equal(asked[0].signal?.aborted, true)
  setNarratorEngine(null)
})

test("a new engine aborts the old one's sentences, forgets its clips, and tells listeners", async () => {
  const old = fakeEngine()
  setNarratorEngine(old.engine)
  const [piece] = narrationClips("Torches gutter in the hall.", "bf_emma")
  void piece.clip().catch(() => {})
  let told = 0
  const off = onNarratorChange(() => told++)
  const next = fakeEngine()
  setNarratorEngine(next.engine)
  assert.equal(told, 1)
  assert.equal(old.asked[0].signal?.aborted, true)
  void piece.clip().catch(() => {})
  assert.equal(next.asked.length, 1)
  off()
  setNarratorEngine(null)
})

test("a load the replaced engine started does not mark the new one ready", async () => {
  let finish!: () => void
  const slow = fakeEngine(() => new Promise<void>((r) => (finish = r)))
  setNarratorEngine(slow.engine)
  warmNarrator()
  setNarratorEngine(fakeEngine(() => new Promise<void>(() => {})).engine)
  finish()
  await tick()
  assert.equal(narratorReady(), false)
  setNarratorEngine(null)
})

test("holdNarratorEngine gives back the engine before, unless another took over", () => {
  const base = fakeEngine().engine
  setNarratorEngine(base)
  const release = holdNarratorEngine(fakeEngine().engine)
  release()
  assert.equal(setNarratorEngine(base), base)
  const a = fakeEngine().engine
  const releaseA = holdNarratorEngine(a)
  const b = fakeEngine().engine
  setNarratorEngine(b)
  releaseA()
  // b stayed: a narrationClips sentence goes to b.
  assert.equal(setNarratorEngine(null), b)
})

test("an already-aborted signal rejects immediately without invoking engine.say", async () => {
  const { engine, asked } = fakeEngine()
  setNarratorEngine(engine)
  const [piece] = narrationClips("The harbor bell tolls once.", "bf_emma")
  const controller = new AbortController()
  controller.abort(new Error("cancelled"))
  await assert.rejects(piece.clip(controller.signal), /cancelled/)
  assert.equal(asked.length, 0)
  setNarratorEngine(null)
})
