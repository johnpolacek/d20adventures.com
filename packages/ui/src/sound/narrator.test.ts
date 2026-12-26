import assert from "node:assert/strict"
import test from "node:test"
import { clampVoicePan, createSpeaking, narrationClips, type NarratorClip, type SpeakRuntime, upsample2x, VOICE_PAN_MAX, voiceFor } from "./narrator"
import { assignCastVoices, type KokoroVoiceId, type VoiceId } from "./voices"

function createMockRuntime(
  synthesize: SpeakRuntime["synthesize"],
  opts: { lateMs?: number; stalledMs?: number } = {}
) {
  let time = 10
  let spokenOnce = false
  let stalledCalls = 0
  let duckCount = 0
  const activeSources: Array<{ onended: (() => void) | null; stopped: boolean }> = []

  const context: SpeakRuntime["context"] = {
    get currentTime() {
      return time
    },
    createGain: () =>
      ({
        gain: { value: 1 },
        connect: () => {},
        disconnect: () => {},
      }) as unknown as GainNode,
    createBuffer: (_channels: number, length: number, rate: number) =>
      ({
        duration: length / rate,
        copyToChannel: () => {},
      }) as unknown as AudioBuffer,
    createBufferSource: () => {
      const src = {
        buffer: null as AudioBuffer | null,
        onended: null as (() => void) | null,
        stopped: false,
        connect: () => {},
        start: () => {},
        stop: () => {
          src.stopped = true
        },
      }
      activeSources.push(src)
      return src as unknown as AudioBufferSourceNode
    },
  }

  const runtime: SpeakRuntime = {
    context,
    voiceBus: {} as AudioNode,
    duck: () => {
      duckCount++
      return () => {
        duckCount--
      }
    },
    onSoundOff: () => () => {},
    synthesize,
    hasSpokenOnce: () => spokenOnce,
    markSpoken: () => {
      spokenOnce = true
    },
    onStalled: () => {
      stalledCalls++
    },
    lateMs: opts.lateMs ?? 200,
    stalledMs: opts.stalledMs ?? 200,
  }

  return {
    runtime,
    advanceTime: (dt: number) => {
      time += dt
    },
    get stalledCalls() {
      return stalledCalls
    },
    get duckCount() {
      return duckCount
    },
    activeSources,
  }
}

test("a paragraph finishes on the last source ending even if the audio clock rounds down", async () => {
  const mock = createMockRuntime(async () => ({ audio: new Float32Array(24000), rate: 24000 }))
  const sp = createSpeaking("Thalbern is a ranger of the Valkarr woods, raised by forest elves. The trail goes quiet.", "bf_emma", mock.runtime)
  assert.ok(sp)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(mock.activeSources.length, 2)
  mock.advanceTime(1)
  mock.activeSources[0].onended?.()
  assert.equal(sp.phase?.().kind, "playing")
  mock.advanceTime(1)
  mock.activeSources[1].onended?.()
  assert.equal(sp.phase?.().kind, "stopped")
  assert.equal(await sp.done, true)
  assert.equal(mock.duckCount, 0)
})

test("createSpeaking transitions buffering -> playing -> paused -> playing -> stopped cleanly", async () => {
  let resolveClip!: (c: NarratorClip) => void
  const mock = createMockRuntime(
    () =>
      new Promise<NarratorClip>((resolve) => {
        resolveClip = resolve
      })
  )

  const sp = createSpeaking("A torch flickers in the damp corridor.", "bf_emma", mock.runtime)
  assert.ok(sp)
  assert.equal(sp.phase?.().kind, "buffering")

  resolveClip({ audio: new Float32Array(24000), rate: 24000 })
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(sp.phase?.().kind, "playing")
  assert.equal(mock.duckCount, 1)

  sp.pause()
  assert.equal(sp.phase?.().kind, "paused")
  assert.equal(mock.duckCount, 0)

  sp.resume()
  assert.equal(sp.phase?.().kind, "playing")
  assert.equal(mock.duckCount, 1)

  sp.stop()
  assert.equal(sp.phase?.().kind, "stopped")
  assert.equal(mock.duckCount, 0)
  assert.equal(await sp.done, true)
})

test("a first sentence that comes late gives up the paragraph, then turns the narrator off once it stalls", async () => {
  // Never resolves: `late` fires after 20 ms, and the stall after 40 ms more.
  const mock = createMockRuntime(() => new Promise<NarratorClip>(() => {}), { lateMs: 20, stalledMs: 40 })

  const sp = createSpeaking("Still waiting for the voice model to wake.", "bf_emma", mock.runtime)
  assert.ok(sp)

  // The story does not wait: `done` settles unheard as soon as the sentence is late.
  assert.equal(await sp.done, false)
  assert.equal(sp.phase?.().kind, "stalling")
  assert.equal(mock.stalledCalls, 0)

  // Stopping the paragraph, as a skip or an unmount does, leaves the stall watch running.
  sp.stop()
  assert.equal(sp.phase?.().kind, "stalling")

  await new Promise((r) => setTimeout(r, 70))
  assert.equal(mock.stalledCalls, 1)
  assert.equal(sp.phase?.().kind, "stopped")
})

test("a late first sentence that then fails turns the narrator off at once", async () => {
  let reject!: (e: Error) => void
  const mock = createMockRuntime(
    () =>
      new Promise<NarratorClip>((_, r) => {
        reject = r
      }),
    { lateMs: 20, stalledMs: 10_000 }
  )
  const sp = createSpeaking("The model failed to load.", "bf_emma", mock.runtime)
  assert.ok(sp)
  assert.equal(await sp.done, false)
  reject(new Error("model failed"))
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(mock.stalledCalls, 1)
  assert.equal(sp.phase?.().kind, "stopped")
})

test("a late first sentence that arrives before the stall leaves the narrator on", async () => {
  let resolve!: (c: NarratorClip) => void
  const mock = createMockRuntime(
    () =>
      new Promise<NarratorClip>((r) => {
        resolve = r
      }),
    { lateMs: 20, stalledMs: 60 }
  )
  const sp = createSpeaking("Only slow, as a new game starts.", "bf_emma", mock.runtime)
  assert.ok(sp)
  assert.equal(await sp.done, false)
  resolve({ audio: new Float32Array(2400), rate: 24000 })
  await new Promise((r) => setTimeout(r, 90))
  assert.equal(mock.stalledCalls, 0)
  assert.equal(sp.phase?.().kind, "stopped")
})

test("stopping a paragraph aborts the sentences still being made", async () => {
  const signals: AbortSignal[] = []
  const mock = createMockRuntime((_t, _v, signal) => {
    if (signal) signals.push(signal)
    return new Promise<NarratorClip>(() => {})
  })
  const sp = createSpeaking("First sentence here, long enough to stand alone. Second sentence, also long enough to stand.", "bf_emma", mock.runtime)
  assert.ok(sp)
  assert.equal(signals.length, 2)
  assert.ok(signals.every((s) => !s.aborted))
  sp.stop()
  assert.ok(signals.every((s) => s.aborted))
})

test("upsample2x doubles length, preserves DC, and suppresses >12 kHz mirror imaging", () => {
  // Unity DC gain on a constant signal.
  const dc = new Float32Array(64).fill(0.5)
  const dcUp = upsample2x(dc)
  assert.equal(dcUp.length, 128)
  for (let i = 0; i < dcUp.length; i++) assert.ok(Math.abs(dcUp[i] - 0.5) < 1e-5)

  // A 6 kHz tone at 24 kHz has a linear-interpolation mirror image at 18 kHz (24k - 6k) when played at 48 kHz.
  // Halfband sinc upsampling must preserve 6 kHz while crushing 18 kHz by >60 dB.
  const n = 256
  const tone = new Float32Array(n)
  for (let i = 0; i < n; i++) tone[i] = Math.sin((2 * Math.PI * 6000 * i) / 24000)
  const up = upsample2x(tone)
  assert.equal(up.length, n * 2)

  // Measure DFT magnitude at 6 kHz and its mirror 18 kHz over the steady interior (skip filter edges).
  const start = 32
  const len = up.length - 64
  const magAt = (hz: number) => {
    let re = 0
    let im = 0
    for (let i = 0; i < len; i++) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1)))
      const phi = (2 * Math.PI * hz * i) / 48000
      re += up[start + i] * w * Math.cos(phi)
      im -= up[start + i] * w * Math.sin(phi)
    }
    return Math.hypot(re, im)
  }
  const fundamental = magAt(6000)
  const mirror = magAt(18000)
  const rejectionDb = 20 * Math.log10(fundamental / Math.max(mirror, 1e-12))
  assert.ok(rejectionDb > 60, `expected >60 dB mirror rejection, got ${rejectionDb.toFixed(1)} dB`)
})

test("createSpeaking upsamples 24 kHz clips to 48 kHz when the AudioContext runs at 48 kHz", async () => {
  let created: { length: number; rate: number } | null = null
  const mock = createMockRuntime(() => Promise.resolve({ audio: new Float32Array(2400), rate: 24000 }))
  mock.runtime.context.sampleRate = 48000
  const orig = mock.runtime.context.createBuffer
  mock.runtime.context.createBuffer = (channels, length, rate) => {
    created = { length, rate }
    return orig(channels, length, rate)
  }

  const sp = createSpeaking("A clean voice in a dark wood.", "bf_emma", mock.runtime)
  assert.ok(sp)
  await new Promise((r) => setTimeout(r, 15))
  assert.deepEqual(created, { length: 4800, rate: 48000 })
  sp.stop()
})

test("multi-speaker dialogue routes each character's quoted lines to their own consistent voice while narration stays in the narrator voice", async () => {
  const narratorVoice: KokoroVoiceId = "bf_emma"
  const cast = [
    { id: "garlan", name: "Captain Garlan", gender: "male", archetype: "Fighter" },
    { id: "elara", name: "Elara", gender: "female", archetype: "Wizard", voice: "bf_isabella" },
    { id: "mira", name: "Mira", gender: "female", archetype: "Rogue" },
  ]
  const castVoices = assignCastVoices(cast, narratorVoice)
  const garlanVoice = castVoices.get("garlan")!
  const elaraVoice = castVoices.get("elara")!
  const miraVoice = castVoices.get("mira")!

  assert.equal(elaraVoice, "bf_isabella")
  assert.notEqual(garlanVoice, narratorVoice)
  assert.notEqual(miraVoice, narratorVoice)
  assert.notEqual(elaraVoice, miraVoice)
  assert.notEqual(garlanVoice, elaraVoice)

  // Verify createSpeaking routes unquoted narration to narratorVoice and quoted speech to each speaker's voice.
  const calls: Array<{ text: string; voice: VoiceId }> = []
  const mock = createMockRuntime((text, voice) => {
    calls.push({ text, voice })
    return Promise.resolve({ audio: new Float32Array(1200), rate: 24000 })
  })

  const sp1 = createSpeaking('Garlan raises his lantern toward the gate. "Hold fast and keep your blades ready."', narratorVoice, mock.runtime, undefined, garlanVoice)
  assert.ok(sp1)
  sp1.stop()

  const sp2 = createSpeaking('Elara traces a glowing rune in the air. "The seal has already been broken."', narratorVoice, mock.runtime, undefined, elaraVoice)
  assert.ok(sp2)
  sp2.stop()

  const sp3 = createSpeaking('"I found fresh bootprints by the cellar door."', narratorVoice, mock.runtime, undefined, miraVoice)
  assert.ok(sp3)
  sp3.stop()

  // Garlan speaks again in a later turn: must reuse the exact same voice.
  const sp4 = createSpeaking('Garlan nods grimly. "Then we move now."', narratorVoice, mock.runtime, undefined, garlanVoice)
  assert.ok(sp4)
  sp4.stop()

  assert.deepEqual(calls, [
    { text: "Garlan raises his lantern toward the gate.", voice: "bf_emma" },
    { text: "Hold fast and keep your blades ready.", voice: garlanVoice },
    { text: "Elara traces a glowing rune in the air.", voice: "bf_emma" },
    { text: "The seal has already been broken.", voice: "bf_isabella" },
    { text: "I found fresh bootprints by the cellar door.", voice: miraVoice },
    { text: "Garlan nods grimly.", voice: "bf_emma" },
    { text: "Then we move now.", voice: garlanVoice },
  ])

  // narrationClips splits the same way for hosted multiplayer parity.
  const clips = narrationClips('Elara whispers softly. "Follow my light."', narratorVoice, elaraVoice)
  assert.deepEqual(
    clips.map((c) => ({ text: c.text, voice: c.voice })),
    [
      { text: "Elara whispers softly.", voice: "bf_emma" },
      { text: "Follow my light.", voice: "bf_isabella" },
    ]
  )

  // Legacy gender-only voiceFor still falls back to narrator counterpart.
  assert.equal(voiceFor("bf_emma", "male"), "bm_george")
  assert.equal(voiceFor("bf_emma", "female"), "bf_emma")
  assert.equal(voiceFor("bf_emma", "am_fenrir"), "am_fenrir")
})

test("createSpeaking pans quoted dialogue via StereoPannerNode while keeping narration centered", async () => {
  assert.equal(clampVoicePan(undefined), 0)
  assert.equal(clampVoicePan(Number.NaN), 0)
  assert.equal(clampVoicePan(0.4), 0.4)
  assert.equal(clampVoicePan(0.95), VOICE_PAN_MAX)
  assert.equal(clampVoicePan(-0.95), -VOICE_PAN_MAX)

  let panValue = -0.5
  const gains: Array<{ id: number; connectedTo: unknown[]; disconnected: boolean }> = []
  const panners: Array<{ pan: { value: number; targets: number[]; setTargetAtTime: (v: number) => void }; connectedTo: unknown[]; disconnected: boolean }> = []
  const sourceTargets: unknown[] = []

  const mock = createMockRuntime(() => Promise.resolve({ audio: new Float32Array(24000), rate: 24000 }))
  mock.runtime.context.createGain = () => {
    const g = {
      id: gains.length,
      gain: { value: 1 },
      connectedTo: [] as unknown[],
      disconnected: false,
      connect(dest: unknown) {
        g.connectedTo.push(dest)
      },
      disconnect() {
        g.disconnected = true
      },
    }
    gains.push(g)
    return g as unknown as GainNode
  }
  mock.runtime.context.createStereoPanner = () => {
    const p = {
      pan: {
        value: 0,
        targets: [] as number[],
        setTargetAtTime(v: number) {
          p.pan.value = v
          p.pan.targets.push(v)
        },
      },
      connectedTo: [] as unknown[],
      disconnected: false,
      connect(dest: unknown) {
        p.connectedTo.push(dest)
      },
      disconnect() {
        p.disconnected = true
      },
    }
    panners.push(p)
    return p as unknown as StereoPannerNode
  }
  const origSource = mock.runtime.context.createBufferSource
  mock.runtime.context.createBufferSource = () => {
    const src = origSource()
    src.connect = ((dest: unknown) => {
      sourceTargets.push(dest)
    }) as unknown as AudioBufferSourceNode["connect"]
    return src
  }

  const sp = createSpeaking('Garlan steps forward. "Hold the gate!"', "bf_emma", mock.runtime, undefined, "bm_george", () => panValue)
  assert.ok(sp)
  await new Promise((r) => setTimeout(r, 20))

  // Two gains: narration gain -> voiceBus (centered), speechGain -> speechPanner -> voiceBus.
  assert.equal(gains.length, 2)
  assert.equal(panners.length, 1)
  assert.deepEqual(gains[0].connectedTo, [mock.runtime.voiceBus])
  assert.deepEqual(gains[1].connectedTo, [panners[0]])
  assert.deepEqual(panners[0].connectedTo, [mock.runtime.voiceBus])
  assert.equal(panners[0].pan.value, -0.5)

  // First piece (narration) goes to centered gain; second piece (quoted dialogue) goes to panned speechGain.
  assert.equal(sourceTargets.length, 2)
  assert.equal(sourceTargets[0], gains[0])
  assert.equal(sourceTargets[1], gains[1])

  // Camera glides so the speaker moves to the right: panner tracks and clamps to VOICE_PAN_MAX.
  panValue = 0.85
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(panners[0].pan.value, VOICE_PAN_MAX)

  sp.stop()
  assert.equal(gains[0].disconnected, true)
  assert.equal(gains[1].disconnected, true)
  assert.equal(panners[0].disconnected, true)
})

test("the mouth follows only audible dialogue, even with the same voice for both parts", async () => {
  const mock = createMockRuntime(async () => ({ audio: Float32Array.from({ length: 24000 }, (_, i) => i < 12000 ? 0.18 * Math.sin(i / 12) : 0), rate: 24000 }))
  const speech = createSpeaking('Lyra whispers, "Wait."', "bf_emma", mock.runtime, undefined, "bf_emma")!
  await new Promise(resolve => setTimeout(resolve, 10))
  mock.advanceTime(0.25)
  assert.equal(speech.mouth?.(), undefined)
  mock.advanceTime(1)
  assert.ok((speech.mouth?.()?.open ?? 0) > 0.5)
  speech.pause()
  mock.advanceTime(3)
  assert.equal(speech.mouth?.(), undefined)
  speech.resume()
  mock.advanceTime(0.1)
  assert.ok((speech.mouth?.()?.open ?? 0) > 0.5)
  mock.advanceTime(0.4)
  assert.equal(speech.mouth?.()?.open, 0)
  speech.stop()
  assert.equal(speech.mouth?.(), undefined)
})
