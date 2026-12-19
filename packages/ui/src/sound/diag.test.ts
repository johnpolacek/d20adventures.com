import assert from "node:assert/strict"
import test from "node:test"
import { AmbienceController, type AmbienceRuntime } from "./ambience"
import { audioDiag, clearAudioDiagLog, formatAudioDiag, getAudioDiagLog, setAudioDiagSink } from "./diag"
import { createSpeaking, type NarratorClip, type SpeakRuntime } from "./narrator"

test("audioDiag buffers events, invokes sink, and formats readable lines", () => {
  clearAudioDiagLog()
  const seen: string[] = []
  const off = setAudioDiagSink((e) => seen.push(formatAudioDiag(e)))
  try {
    audioDiag("ctx.state", { from: "running", to: "suspended", t: 12.3456, vis: "hidden" })
    assert.equal(getAudioDiagLog().length, 1)
    assert.equal(seen.length, 1)
    assert.match(seen[0], /^\d{4}-\d{2}-\d{2}T.* ctx\.state from=running to=suspended t=12\.346 vis=hidden$/)
  } finally {
    off()
    clearAudioDiagLog()
  }
})

test("AmbienceController emits ambience.late when a bed misses its crossfade window", async () => {
  clearAudioDiagLog()
  let now = 5
  const ctx = {
    state: "running",
    get currentTime() {
      return now
    },
    createGain: () =>
      ({
        gain: {
          value: 0.16,
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          cancelScheduledValues: () => {},
          setTargetAtTime: () => {},
        },
        connect: () => ({ connect: () => {} }),
        disconnect: () => {},
      }) as unknown as GainNode,
    createBufferSource: () =>
      ({
        buffer: null,
        onended: null,
        connect: (target: unknown) => target,
        start: () => {},
        stop: () => {},
      }) as unknown as AudioBufferSourceNode,
  } as unknown as AudioContext

  const runtime: AmbienceRuntime = {
    audio: () => ctx,
    current: () => ctx,
    bus: () => ({}) as AudioNode,
    load: async () => ({ duration: 10 }) as AudioBuffer,
    soundOn: () => true,
    tickMs: 5000,
    fadeSeconds: 0.02,
    quietMs: 20,
  }

  const ctrl = new AmbienceController(runtime)
  ctrl.setBeds(["wind"])
  await new Promise((r) => setTimeout(r, 15))
  // Advance past the next scheduled loop point (5.05 + 10 - 2.5 = 12.55) without ticking.
  now = 14
  ctrl.tick()

  const late = getAudioDiagLog().find((e) => e.kind === "ambience.late")
  assert.ok(late, "expected ambience.late diagnostic event")
  assert.equal(late.detail.bed, "wind")
  assert.ok(typeof late.detail.lateSec === "number" && late.detail.lateSec > 1)

  ctrl.setBeds([])
  await new Promise((r) => setTimeout(r, 40))
  clearAudioDiagLog()
})

test("createSpeaking emits narrator.piece-error and narrator.gap diagnostics", async () => {
  clearAudioDiagLog()
  let time = 10
  const context: SpeakRuntime["context"] = {
    state: "running",
    get currentTime() {
      return time
    },
    createGain: () => ({ gain: { value: 1 }, connect: () => {}, disconnect: () => {} }) as unknown as GainNode,
    createBuffer: (_c: number, length: number, rate: number) => ({ duration: length / rate, copyToChannel: () => {} }) as unknown as AudioBuffer,
    createBufferSource: () =>
      ({
        buffer: null,
        onended: null,
        connect: () => {},
        start: () => {},
        stop: () => {},
      }) as unknown as AudioBufferSourceNode,
  }

  let calls = 0
  let resolveSecond!: (c: NarratorClip) => void
  const runtime: SpeakRuntime = {
    context,
    voiceBus: {} as AudioNode,
    duck: () => () => {},
    onSoundOff: () => () => {},
    synthesize: async () => {
      calls++
      if (calls === 1) return { audio: new Float32Array(24000), rate: 24000 }
      if (calls === 2) return new Promise<NarratorClip>((r) => (resolveSecond = r))
      throw new Error("worker crashed")
    },
    hasSpokenOnce: () => false,
    markSpoken: () => {},
    onStalled: () => {},
    lateMs: 500,
    stalledMs: 500,
  }

  const sp = createSpeaking(
    "First sentence is long enough to stand alone clearly. Second sentence arrives late after a gap. Third sentence fails.",
    "bf_emma",
    runtime
  )
  assert.ok(sp)
  await new Promise((r) => setTimeout(r, 15))
  // First sentence is 1s long (at=1.0). Advance audio clock to 2.5s before second arrives -> 1.5s gap.
  time = 12.55
  resolveSecond({ audio: new Float32Array(24000), rate: 24000 })
  await new Promise((r) => setTimeout(r, 20))

  const kinds = getAudioDiagLog().map((e) => e.kind)
  assert.ok(kinds.includes("narrator.speak-start"))
  assert.ok(kinds.includes("narrator.gap"), `expected narrator.gap in ${kinds.join(", ")}`)
  assert.ok(kinds.includes("narrator.piece-error"), `expected narrator.piece-error in ${kinds.join(", ")}`)

  sp.stop()
  await sp.done
  clearAudioDiagLog()
})
