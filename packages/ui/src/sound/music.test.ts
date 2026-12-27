import assert from "node:assert/strict"
import test from "node:test"
import type { EffectEvent } from "@d20/stage"
import { duckMusic, MUSIC_DUCK, MusicDucker } from "./engine"
import { impactDuckFor } from "./fx"
import { MUSIC, MusicController, type MusicRuntime } from "./music"
import type { VolumeKind } from "./settings"

type ParamOp =
  | { kind: "set"; t: number; v: number }
  | { kind: "ramp"; t: number; v: number }

class MockAudioParam {
  value: number
  readonly ops: ParamOp[] = []
  cancelCalls = 0
  cancelAndHoldCalls = 0
  private readonly clock: () => number

  constructor(initial: number, clock: () => number, withCancelAndHold = true) {
    this.value = initial
    this.clock = clock
    if (!withCancelAndHold) {
      this.cancelAndHoldAtTime = undefined as unknown as (t: number) => AudioParam
    }
  }

  evaluateAt(t: number): number {
    if (this.ops.length === 0) return this.value
    let curT = 0
    let curV = this.value
    for (const op of this.ops) {
      if (t < op.t) {
        if (op.kind === "ramp") {
          const span = op.t - curT
          if (span <= 1e-9) return op.v
          return curV + (op.v - curV) * ((t - curT) / span)
        }
        return curV
      }
      curT = op.t
      curV = op.v
    }
    return curV
  }

  setValueAtTime(v: number, t: number): AudioParam {
    this.ops.push({ kind: "set", t, v })
    if (t <= this.clock()) this.value = v
    return this as unknown as AudioParam
  }

  linearRampToValueAtTime(v: number, t: number): AudioParam {
    this.ops.push({ kind: "ramp", t, v })
    return this as unknown as AudioParam
  }

  cancelScheduledValues(t: number): AudioParam {
    this.cancelCalls++
    const kept = this.ops.filter((op) => op.t < t)
    this.ops.length = 0
    this.ops.push(...kept)
    return this as unknown as AudioParam
  }

  cancelAndHoldAtTime(t: number): AudioParam {
    this.cancelAndHoldCalls++
    const v = this.evaluateAt(t)
    const kept = this.ops.filter((op) => op.t < t)
    this.ops.length = 0
    this.ops.push(...kept, { kind: "set", t, v })
    this.value = v
    return this as unknown as AudioParam
  }
}

interface TrackedSource {
  id: number
  buffer: AudioBuffer | null
  loop: boolean
  started: boolean
  startTime: number | null
  stopTime: number | null
  stopCalls: number
  disconnected: boolean
  gain: MockAudioParam
  gainDisconnected: boolean
  filterDisconnected: boolean | null
  onended: (() => void) | null
  triggerEnd: () => void
}

function createMusicHarness(opts: {
  soundOn?: boolean
  musicVolume?: number
  state?: AudioContextState
  decodeImpl?: MusicRuntime["decode"]
  fadeSeconds?: number
  handoffSeconds?: number
} = {}) {
  let now = 1.0
  let state: AudioContextState = opts.state ?? "running"
  let isSoundOn = opts.soundOn ?? true
  let musicVol = opts.musicVolume ?? 60
  let nextId = 1
  const sources: TrackedSource[] = []
  const decodeUrls: string[] = []
  const runningListeners = new Set<() => void>()
  const soundListeners = new Set<(on: boolean) => void>()
  const volumeListeners = new Set<(kind: VolumeKind, value: number) => void>()

  const ctx = {
    get state() {
      return state
    },
    get currentTime() {
      return now
    },
    createGain: () => {
      const gain = new MockAudioParam(1, () => now)
      const node = {
        gain,
        disconnected: false,
        connect: () => node,
        disconnect: () => {
          node.disconnected = true
        },
      }
      return node as unknown as GainNode
    },
    createBiquadFilter: () => {
      const node = {
        type: "lowpass" as BiquadFilterType,
        frequency: { value: 0 },
        disconnected: false,
        connect: (target: unknown) => target,
        disconnect: () => {
          node.disconnected = true
        },
      }
      return node as unknown as BiquadFilterNode
    },
    createBufferSource: () => {
      let connectedGain: { gain: MockAudioParam; disconnected: boolean } | null = null
      let connectedFilter: { disconnected: boolean } | null = null
      const record: TrackedSource = {
        id: nextId++,
        buffer: null,
        loop: false,
        started: false,
        startTime: null,
        stopTime: null,
        stopCalls: 0,
        disconnected: false,
        get gain() {
          return connectedGain!.gain
        },
        get gainDisconnected() {
          return connectedGain?.disconnected ?? false
        },
        get filterDisconnected() {
          return connectedFilter ? connectedFilter.disconnected : null
        },
        onended: null,
        triggerEnd: () => {
          record.onended?.()
        },
      }
      sources.push(record)
      const src = {
        get buffer() {
          return record.buffer
        },
        set buffer(b: AudioBuffer | null) {
          record.buffer = b
        },
        get loop() {
          return record.loop
        },
        set loop(v: boolean) {
          record.loop = v
        },
        get onended() {
          return record.onended
        },
        set onended(fn: (() => void) | null) {
          record.onended = fn
        },
        connect: (target: unknown) => {
          const t = target as { gain?: MockAudioParam; disconnected?: boolean; frequency?: unknown }
          if (t.gain) {
            connectedGain = t as { gain: MockAudioParam; disconnected: boolean }
          } else {
            connectedFilter = t as { disconnected: boolean }
            const origConnect = (t as { connect: (next: unknown) => unknown }).connect
            ;(t as { connect: (next: unknown) => unknown }).connect = (next: unknown) => {
              const g = next as { gain?: MockAudioParam; disconnected?: boolean }
              if (g.gain) connectedGain = g as { gain: MockAudioParam; disconnected: boolean }
              return origConnect(next)
            }
          }
          return target
        },
        disconnect: () => {
          record.disconnected = true
        },
        start: (when = 0, _offset?: number, duration?: number) => {
          record.started = true
          record.startTime = Math.max(now, when)
          if (duration !== undefined) record.stopTime = record.startTime + duration
        },
        stop: (when = now) => {
          record.stopCalls++
          if (record.stopCalls > 1) {
            throw new Error("InvalidStateError: stop() called more than once on AudioBufferSourceNode")
          }
          record.stopTime = when
        },
      }
      return src as unknown as AudioBufferSourceNode
    },
  } as unknown as AudioContext

  const runtime: MusicRuntime = {
    audio: () => (isSoundOn ? ctx : null),
    current: () => ctx,
    bus: () => ({}) as AudioNode,
    decode: async (c, url, signal) => {
      decodeUrls.push(url)
      if (opts.decodeImpl) return opts.decodeImpl(c, url, signal)
      if (signal?.aborted) throw new Error("aborted")
      return { duration: 30 } as AudioBuffer
    },
    onRunning: (l) => {
      runningListeners.add(l)
      return () => void runningListeners.delete(l)
    },
    soundOn: () => isSoundOn,
    onSoundSetting: (l) => {
      soundListeners.add(l)
      return () => void soundListeners.delete(l)
    },
    volume: (kind) => (kind === "music" ? musicVol : 70),
    onVolume: (l) => {
      volumeListeners.add(l)
      return () => void volumeListeners.delete(l)
    },
    handoffSeconds: opts.handoffSeconds ?? 0.015,
    fadeSeconds: opts.fadeSeconds !== undefined ? () => opts.fadeSeconds! : undefined,
  }

  return {
    ctx,
    runtime,
    sources,
    decodeUrls,
    setTime(t: number) {
      now = t
    },
    advance(dt: number) {
      now += dt
    },
    setState(next: AudioContextState) {
      state = next
      if (next === "running") {
        for (const l of [...runningListeners]) l()
      }
    },
    setSoundOn(on: boolean) {
      isSoundOn = on
      for (const l of [...soundListeners]) l(on)
      if (!on) state = "suspended"
      else {
        state = "running"
        for (const l of [...runningListeners]) l()
      }
    },
    setMusicVolume(v: number) {
      musicVol = v
      for (const l of [...volumeListeners]) l("music", v)
    },
  }
}

const flushMicrotasks = () => new Promise((r) => setTimeout(r, 0))

test("rapid restart during active loud playback never overlaps two music tracks or leaves orphaned gain ramps", async () => {
  const h = createMusicHarness()
  const ctrl = new MusicController(h.runtime)

  try {
    // Start loud combat score
    const stop1 = ctrl.play("owlbear")
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)
    assert.equal(ctrl.activeCue, "owlbear")
    const s1 = h.sources[0]
    assert.equal(s1.startTime, 1.0)

    // Advance into loud playback, then rapidly restart (encounter restart: owlbear -> null -> owlbear)
    h.setTime(3.0)
    stop1()
    h.setTime(3.01)
    const stop2 = ctrl.play("owlbear")
    await flushMicrotasks()

    assert.equal(h.sources.length, 2)
    const s2 = h.sources[1]
    assert.equal(s1.stopCalls, 1)
    assert.ok(s1.stopTime !== null && s2.startTime !== null)
    // Strictly zero overlap: old track stops at or before new track begins.
    assert.ok(s1.stopTime <= s2.startTime, `expected s1.stopTime (${s1.stopTime}) <= s2.startTime (${s2.startTime})`)
    // Old track smoothly ramped to 0 at its stopTime (no lingering 1.6s ramp).
    assert.equal(s1.gain.evaluateAt(s1.stopTime), 0)
    assert.ok(s1.stopTime - 3.01 <= 0.02)

    // Trigger another swap BEFORE s2 even reaches its scheduled startTime (3.025)
    h.setTime(3.015)
    stop2()
    const stop3 = ctrl.play("betrayal")
    await flushMicrotasks()

    assert.equal(h.sources.length, 3)
    const s3 = h.sources[2]
    // s2 never sounded and was killed & disconnected immediately with gain 0.
    assert.equal(s2.disconnected, true)
    assert.equal(s2.gainDisconnected, true)
    assert.equal(s2.gain.evaluateAt(3.015), 0)
    // s3 waits for s1's micro-handoff end so still zero overlap.
    assert.ok(s1.stopTime <= s3.startTime!)

    // Old track's onended cleans up and disconnects all nodes.
    s1.triggerEnd()
    assert.equal(s1.disconnected, true)
    assert.equal(s1.gainDisconnected, true)

    stop3()
  } finally {
    ctrl.stopAll()
  }
})

test("mid-decode cancellation drops stale decodes even if they resolve late, leaving only the latest cue", async () => {
  const resolvers: Array<{ url: string; resolve: (b: AudioBuffer) => void; signal?: AbortSignal }> = []
  const h = createMusicHarness({
    decodeImpl: (_c, url, signal) =>
      new Promise<AudioBuffer>((resolve) => {
        resolvers.push({ url, resolve, signal })
      }),
  })
  const ctrl = new MusicController(h.runtime)

  try {
    const stopA = ctrl.play("mordava")
    const stopB = ctrl.play("prowl")
    const stopC = ctrl.play("kordavos")

    assert.equal(resolvers.length, 3)
    assert.equal(resolvers[0].signal?.aborted, true)
    assert.equal(resolvers[1].signal?.aborted, true)
    assert.equal(resolvers[2].signal?.aborted, false)

    // Even if aborted decodes ignore AbortSignal and resolve out of order, they never create sources.
    resolvers[0].resolve({ duration: 20 } as AudioBuffer)
    resolvers[1].resolve({ duration: 20 } as AudioBuffer)
    await flushMicrotasks()
    assert.equal(h.sources.length, 0)

    // Only the latest cue starts playing.
    resolvers[2].resolve({ duration: 20 } as AudioBuffer)
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)
    assert.equal(ctrl.activeCue, "kordavos")

    stopA()
    stopB()
    stopC()
  } finally {
    ctrl.stopAll()
  }
})

test("tab suspend mid-decode, tab resume, and finished non-looping themes behave cleanly", async () => {
  let resolveDecode!: (b: AudioBuffer) => void
  const h = createMusicHarness({
    decodeImpl: () =>
      new Promise<AudioBuffer>((resolve) => {
        resolveDecode = resolve
      }),
  })
  const ctrl = new MusicController(h.runtime)

  try {
    const stop = ctrl.play("stones")
    assert.equal(h.decodeUrls.length, 1)

    // Tab hides while decode is still in flight.
    h.setState("suspended")
    resolveDecode({ duration: 12 } as AudioBuffer)
    await flushMicrotasks()
    // Must not start on a suspended context.
    assert.equal(h.sources.length, 0)

    // Tab resumes -> starts cleanly using cached buffer without re-fetching.
    h.setState("running")
    await flushMicrotasks()
    assert.equal(h.decodeUrls.length, 1)
    assert.equal(h.sources.length, 1)
    assert.equal(ctrl.activeCue, "stones")

    // Another tab suspend + resume while playing must not start a second copy.
    h.setState("suspended")
    h.setState("running")
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)

    // Non-looping track finishes naturally -> tab return must NOT restart it.
    h.sources[0].triggerEnd()
    assert.equal(ctrl.activeCue, null)
    h.setState("suspended")
    h.setState("running")
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)

    stop()
  } finally {
    ctrl.stopAll()
  }
})

test("cue swap while context is suspended immediately kills old track so no stale ramp survives tab resume", async () => {
  const h = createMusicHarness()
  const ctrl = new MusicController(h.runtime)

  try {
    const stop1 = ctrl.play("harvest-distant")
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)
    const oldSrc = h.sources[0]

    // Suspend context, then switch scenes.
    h.setState("suspended")
    stop1()
    assert.equal(oldSrc.disconnected, true)
    assert.equal(oldSrc.gainDisconnected, true)
    assert.equal(oldSrc.filterDisconnected, true)
    assert.equal(oldSrc.gain.evaluateAt(1.0), 0)

    const stop2 = ctrl.play("mordava")
    await flushMicrotasks()
    assert.equal(h.sources.length, 1)

    // On tab resume, only the new cue plays.
    h.setState("running")
    await flushMicrotasks()
    assert.equal(h.sources.length, 2)
    assert.equal(ctrl.activeCue, "mordava")
    stop2()
  } finally {
    ctrl.stopAll()
  }
})

test("muted and zero-volume music settings stay silent and never block valkarr opening", async () => {
  // Muted soundOn = false
  const muted = createMusicHarness({ soundOn: false })
  const mutedCtrl = new MusicController(muted.runtime)
  let readyMuted = 0
  const stopMuted = mutedCtrl.play("valkarr", { id: "t1", leadIn: true, onReady: () => readyMuted++ })
  await flushMicrotasks()
  assert.equal(readyMuted, 1)
  assert.equal(muted.sources.length, 0)
  assert.equal(muted.decodeUrls.length, 0)
  stopMuted()
  mutedCtrl.stopAll()

  // Zero music volume
  const zero = createMusicHarness({ soundOn: true, musicVolume: 0 })
  const zeroCtrl = new MusicController(zero.runtime)
  let readyZero = 0
  const stopZero = zeroCtrl.play("valkarr", { id: "t2", leadIn: true, onReady: () => readyZero++ })
  await flushMicrotasks()
  assert.equal(readyZero, 1)
  assert.equal(zero.sources.length, 0)
  assert.equal(zero.decodeUrls.length, 0)

  // Raising music volume later starts the scene's score cleanly once.
  zero.setMusicVolume(60)
  await flushMicrotasks()
  assert.equal(zero.sources.length, 1)
  assert.equal(zeroCtrl.activeCue, "valkarr")
  stopZero()
  zeroCtrl.stopAll()

  // Global duckMusic is a safe no-op when no context exists.
  assert.doesNotThrow(() => duckMusic({ depth: 0.56, holdMs: 200 }))
})

test("MusicDucker dips smoothly ~3–5 dB, holds deepest dip on overlapping hits, and always recovers to 1", () => {
  for (const withCancelAndHold of [true, false]) {
    let now = 2.0
    const ctx = { get currentTime() { return now } } as unknown as AudioContext
    const param = new MockAudioParam(1, () => now, withCancelAndHold)
    const ducker = new MusicDucker()

    // First hit: -4 dB (0.63), attack 0.02s, hold 150ms, release 160ms -> holdEnd 2.17, releaseEnd 2.33
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.63, holdMs: 150, releaseMs: 160, attack: 0.02 })
    assert.ok(Math.abs(param.evaluateAt(2.0) - 1.0) < 1e-6)
    assert.ok(param.evaluateAt(2.01) < 1.0 && param.evaluateAt(2.01) > 0.63)
    assert.ok(Math.abs(param.evaluateAt(2.02) - 0.63) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.17) - 0.63) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.33) - 1.0) < 1e-6)

    // Overlapping deeper hit at t = 2.08 (-5 dB, 0.56, hold 180ms, release 200ms -> holdEnd 2.28, releaseEnd 2.48)
    now = 2.08
    const gainBeforeSecond = param.evaluateAt(now)
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.56, holdMs: 180, releaseMs: 200, attack: 0.02 })
    // Zero discontinuity at splice point (no click).
    assert.ok(Math.abs(param.evaluateAt(now) - gainBeforeSecond) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.10) - 0.56) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.28) - 0.56) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.48) - 1.0) < 1e-6)

    // Overlapping SHALLOWER hit at t = 2.20 (0.68, hold 180ms, release 150ms -> holdEnd 2.40, releaseEnd 2.55)
    now = 2.20
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.68, holdMs: 180, releaseMs: 150, attack: 0.02 })
    // Must keep the deepest dip (0.56) and extend the hold to 2.40.
    assert.ok(Math.abs(param.evaluateAt(2.20) - 0.56) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.35) - 0.56) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(2.40) - 0.56) < 1e-6)
    // Smooth recovery back to 1.0 by 2.55 (never stuck ducked).
    assert.ok(param.evaluateAt(2.475) > 0.56 && param.evaluateAt(2.475) < 1.0)
    assert.ok(Math.abs(param.evaluateAt(2.55) - 1.0) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(10.0) - 1.0) < 1e-6)

    // Hit arriving mid-release (t = 2.475) smoothly intercepts from current rising value without jumping.
    now = 2.475
    const midRelease = param.evaluateAt(now)
    assert.ok(midRelease > 0.65 && midRelease < 0.9)
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.65, holdMs: 120, releaseMs: 140, attack: 0.02 })
    assert.ok(Math.abs(param.evaluateAt(now) - midRelease) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(now + 0.02) - 0.65) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(now + 0.02 + 0.12 + 0.14) - 1.0) < 1e-6)

    // Delayed outdoor impact + immediate close impact both play cleanly and recover to 1.0.
    now = 5.0
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.6, holdMs: 140, releaseMs: 140, attack: 0.02, delay: 0.5 })
    ducker.duck(ctx, param as unknown as AudioParam, { depth: 0.65, holdMs: 120, releaseMs: 120, attack: 0.02, delay: 0 })
    assert.ok(Math.abs(param.evaluateAt(5.02) - 0.65) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(5.26) - 1.0) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(5.52) - 0.6) < 1e-6)
    assert.ok(Math.abs(param.evaluateAt(5.80) - 1.0) < 1e-6)

    // reset() immediately returns gain to 1 and clears scheduled dips.
    now = 5.52
    ducker.reset(ctx, param as unknown as AudioParam)
    assert.equal(param.evaluateAt(5.52), 1)
    assert.equal(param.evaluateAt(5.6), 1)
  }
})

test("impactDuckFor ducks major combat hits/bursts (~3–5 dB, ~250–400 ms) and skips misses/steps/props", () => {
  const toDb = (gain: number) => 20 * Math.log10(gain)
  const totalMs = (o: { attack?: number; holdMs?: number; releaseMs?: number }) =>
    (o.attack ?? MUSIC_DUCK.attack) * 1000 + (o.holdMs ?? MUSIC_DUCK.holdMs) + (o.releaseMs ?? MUSIC_DUCK.releaseMs)

  const heavyHits: EffectEvent[] = [
    { type: "effect", kind: "burst", spell: "fireball", element: "fire", phase: "land", struck: true },
    { type: "effect", kind: "slash", phase: "start", struck: true },
    { type: "effect", kind: "impact", phase: "start", struck: true },
    { type: "effect", kind: "burst", element: "frost", phase: "start", struck: true },
    { type: "effect", kind: "beam", element: "radiant", phase: "start", struck: true },
    { type: "effect", kind: "arrow", phase: "land", struck: true },
    { type: "effect", kind: "bolt", element: "lightning", phase: "land", struck: true },
    { type: "body", act: "shriek", id: "owlbear", height: 3.1, pace: 0, near: 4, voice: "owlbear", surface: "earth" },
  ]
  for (const e of heavyHits) {
    const spec = impactDuckFor(e, false)
    assert.ok(spec, `expected impact duck for ${JSON.stringify(e)}`)
    const db = toDb(spec.depth ?? MUSIC_DUCK.depth)
    const ms = totalMs(spec)
    assert.ok(db <= -3.0 && db >= -5.2, `expected -3..-5 dB, got ${db.toFixed(2)} dB for ${JSON.stringify(e)}`)
    assert.ok(ms >= 250 && ms <= 400, `expected 250..400 ms, got ${ms} ms for ${JSON.stringify(e)}`)
  }

  // Fireball ducks deeper than a normal arrow hit.
  const fb = impactDuckFor({ type: "effect", kind: "burst", spell: "fireball", element: "fire", phase: "land", struck: true })!
  const arrow = impactDuckFor({ type: "effect", kind: "arrow", phase: "land", struck: true })!
  assert.ok(fb.depth! < arrow.depth!)

  // Non-impact / low-priority events never duck music.
  const quietEvents: EffectEvent[] = [
    { type: "effect", kind: "slash", phase: "start", struck: false },
    { type: "effect", kind: "impact", phase: "start", struck: false },
    { type: "effect", kind: "arrow", phase: "start", struck: true },
    { type: "effect", kind: "arrow", phase: "land", struck: false },
    { type: "effect", kind: "bolt", phase: "start", struck: true },
    { type: "effect", kind: "burst", spell: "fireball", phase: "start", struck: true },
    { type: "effect", kind: "sense", phase: "start", struck: false },
    { type: "effect", kind: "sparkles", phase: "start", struck: false },
    { type: "prop", kind: "pouch", passed: true },
    { type: "sound", cue: "door-open" },
    { type: "body", act: "step", id: "hero", height: 1.8, pace: 1.4, near: 2, surface: "stone" },
    { type: "body", act: "dodge", id: "hero", height: 1.8, pace: 1, near: 2, surface: "earth" },
    { type: "body", act: "shriek", id: "hero", height: 1.8, pace: 0, near: 2, surface: "earth" },
  ]
  for (const e of quietEvents) {
    assert.equal(impactDuckFor(e, false), null, `expected no duck for ${JSON.stringify(e)}`)
  }

  // MUSIC catalog levels and loop flags remain unchanged.
  assert.equal(MUSIC.owlbear.level, 0.28)
  assert.equal(MUSIC.owlbear.loop, true)
  assert.equal(MUSIC.valkarr.level, 0.21)
  assert.equal(MUSIC.valkarr.loop, false)
})
