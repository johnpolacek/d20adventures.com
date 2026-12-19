import { ambienceSnapshot } from "@d20/ui/sound/ambience"
import { audioDiag, formatAudioDiag, setAudioDiagSink } from "@d20/ui/sound/diag"
import { audioSnapshot, bus, current, type Bus } from "@d20/ui/sound/engine"
import { narratorSnapshot } from "@d20/ui/sound/narrator"
import { soundOn, volume } from "@d20/ui/sound/settings"

// Development only: always-on, low-noise audio diagnostics written to apps/desktop/.logs/audio.log (vite.config.mjs).
// Captures AudioContext state transitions, bus silence outages, audio clock stalls/drift, main-thread hitches,
// ambience loop misses, FX drops, and narrator IPC/synthesis delays or failures.

const BUSES: readonly Bus[] = ["ui", "dice", "fx", "ambience", "voice"]
const TICK_MS = 500
const SOUNDING_THRESHOLD = 0.0005
const SILENCE_THRESHOLD = 0.0002

function postLine(line: string) {
  void fetch("/__d20-audio-log", { method: "POST", body: `${line}\n` }).catch(() => undefined)
}

export function installAudioDiag() {
  setAudioDiagSink((event) => postLine(formatAudioDiag(event)))

  audioDiag("session.start", {
    url: location.href,
    vis: document.visibilityState,
    soundOn: soundOn(),
    volVoice: volume("voice"),
    volFx: volume("effects"),
    volBg: volume("background"),
    narratorVoice: narratorSnapshot().voice ?? "off",
  })

  let tapped: AudioContext | null = null
  const taps = new Map<Bus, AnalyserNode>()
  const data = new Float32Array(512)
  let lastShape = ""
  let prevPerf = 0
  let prevAudioTime = 0
  let prevCtxState = ""
  let ambSilentTicks = 0
  let ambSilentSince: number | null = null
  let voiceSilentTicks = 0
  let voiceSilentSince: number | null = null

  setInterval(() => {
    const c = current()
    if (!c) return
    if (tapped !== c) {
      tapped = c
      // WebKit pulls a node only if it reaches the output, so each analyser feeds a silent gain that does.
      const sink = c.createGain()
      sink.gain.value = 0
      sink.connect(c.destination)
      taps.clear()
      for (const name of BUSES) {
        const a = c.createAnalyser()
        a.fftSize = data.length
        bus(name).connect(a)
        a.connect(sink)
        taps.set(name, a)
      }
      prevPerf = performance.now()
      prevAudioTime = c.currentTime
      prevCtxState = c.state
      return
    }

    const nowPerf = performance.now()
    const nowAudio = c.currentTime
    const wallDt = (nowPerf - prevPerf) / 1000
    const audioDt = nowAudio - prevAudioTime
    const state: string = c.state

    const peaks: Record<Bus, number> = { ui: 0, dice: 0, fx: 0, ambience: 0, voice: 0 }
    const sounding: string[] = []
    for (const name of BUSES) {
      const tap = taps.get(name)
      if (!tap) continue
      tap.getFloatTimeDomainData(data)
      let peak = 0
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i])
        if (v > peak) peak = v
      }
      peaks[name] = peak
      if (peak > SOUNDING_THRESHOLD) sounding.push(`${name}:${Math.round(20 * Math.log10(peak))}dB`)
    }

    const shape = `${state}|${sounding.map((s) => s.split(":")[0]).join(",")}`
    if (shape !== lastShape) {
      audioDiag("watchdog.buses", {
        state,
        t: nowAudio,
        buses: sounding,
      })
      lastShape = shape
    }

    // Only check clock progression and main-thread hitches across ticks that stayed in "running".
    if (state === "running" && prevCtxState === "running" && wallDt >= 0.4) {
      if (document.visibilityState === "visible" && wallDt > 0.85) {
        audioDiag("watchdog.main-hitch", {
          wallMs: Math.round(wallDt * 1000),
          audioMs: Math.round(audioDt * 1000),
          t: nowAudio,
          buses: sounding,
        })
      }
      if (audioDt < wallDt * 0.5 || audioDt > wallDt * 1.8) {
        audioDiag("watchdog.clock-drift", {
          wallMs: Math.round(wallDt * 1000),
          audioMs: Math.round(audioDt * 1000),
          t: nowAudio,
          vis: document.visibilityState,
          audio: audioSnapshot(),
          ambience: ambienceSnapshot(),
          narrator: narratorSnapshot(),
        })
      }
    }

    // Detect unexpected silence on ambience while at least one bed claims to be playing audibly.
    const amb = ambienceSnapshot()
    const expectAmb =
      state === "running" &&
      soundOn() &&
      volume("background") > 0 &&
      amb.beds.some((b) => b.status === "playing" && b.sources > 0 && b.gain > 0.005)
    if (expectAmb && peaks.ambience < SILENCE_THRESHOLD) {
      ambSilentTicks++
      if (ambSilentTicks === 2) {
        ambSilentSince = Date.now()
        audioDiag("watchdog.ambience-silent", {
          t: nowAudio,
          peak: peaks.ambience,
          audio: audioSnapshot(),
          ambience: amb,
        })
      }
    } else {
      if (ambSilentSince !== null) {
        audioDiag("watchdog.ambience-recovered", {
          outageMs: Date.now() - ambSilentSince,
          t: nowAudio,
          peak: peaks.ambience,
          expectAmb,
        })
        ambSilentSince = null
      }
      ambSilentTicks = 0
    }

    // Detect unexpected silence on voice while narrator claims to be actively playing.
    const nar = narratorSnapshot()
    const expectVoice =
      state === "running" &&
      soundOn() &&
      volume("voice") > 0 &&
      nar.activePhases.includes("playing")
    if (expectVoice && peaks.voice < SILENCE_THRESHOLD) {
      voiceSilentTicks++
      if (voiceSilentTicks === 3) {
        voiceSilentSince = Date.now()
        audioDiag("watchdog.voice-silent", {
          t: nowAudio,
          peak: peaks.voice,
          audio: audioSnapshot(),
          narrator: nar,
        })
      }
    } else {
      if (voiceSilentSince !== null) {
        audioDiag("watchdog.voice-recovered", {
          outageMs: Date.now() - voiceSilentSince,
          t: nowAudio,
          peak: peaks.voice,
          expectVoice,
        })
        voiceSilentSince = null
      }
      voiceSilentTicks = 0
    }

    prevPerf = nowPerf
    prevAudioTime = nowAudio
    prevCtxState = state
  }, TICK_MS)
}
