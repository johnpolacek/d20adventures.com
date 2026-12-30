"use client"

import type { BodyEvent, EffectEvent, Element, PropKind, Surface, Voice } from "@d20/stage"
import { audio, duckMusic, type MusicDuckOptions, type PlayOptions, play, preload, speaking, thump, whoosh } from "./engine"

// The stage's effects as sound: recorded takes for blades, blows, fire and spells (CC0, see public/stage/sounds/SOURCES.md),
// and made air for what has no recording, a flight or a swing that misses. All soft and short. Only divination adds pitched glass. A character's own body is heard as well: footfalls, a fall, a beast's growl (`bodySound`).

const takes = (cue: string, n: number) => Array.from({ length: n }, (_, i) => `/stage/sounds/fx/${cue}-${i + 1}.mp3`)
const FX = {
  blade: takes("blade", 3),
  hit: takes("hit", 3),
  thunk: takes("thunk", 3),
  fire: takes("fire", 3),
  spell: takes("spell", 2),
  cloth: takes("cloth", 3),
  clothSoft: takes("cloth-soft", 3),
  coins: takes("coins", 2),
  key: takes("key", 1),
  book: takes("book", 1),
  draw: takes("draw", 1),
  step: takes("step", 5),
  stepLeaves: takes("step-leaves", 2),
  stepWood: takes("step-wood", 3),
  stepStone: takes("step-stone", 1),
  stepGravel: takes("step-gravel", 1),
  bowstring: takes("bowstring", 3),
}
// Sounds the story names (SOUND_CUES in @d20/stage), made with earshot (SOURCES.md): each its takes and how loud
// against the blows. A body going into the river is the loudest of them, a lid the softest.
const CUES: Record<Extract<EffectEvent, { type: "sound" }>["cue"], { takes: string[]; gain: number; muffle?: number }> = {
  "door-open": { takes: takes("door-open", 3), gain: 0.7 },
  "door-close": { takes: takes("door-close", 3), gain: 0.7 },
  "door-creak": { takes: takes("door-creak", 2), gain: 0.6 },
  chest: { takes: takes("chest", 2), gain: 0.55 },
  splash: { takes: takes("splash", 3), gain: 0.9 },
  crack: { takes: takes("crack", 2), gain: 0.75 },
  rope: { takes: takes("rope", 2), gain: 0.6 },
}
// The files are brought to one level (scripts/sound-assets.ts). This sets them under the dice.
const LEVEL = 0.28

type Call = Extract<BodyEvent["act"], "enter" | "strike" | "struck" | "idle" | "shriek" | "retreat">
type Recording = { takes: string[]; gain: number; rate?: number; muffle?: number; delay?: number }
const growl = takes("growl", 3)
const VOICES: Record<Voice | "person", Partial<Record<Call, Recording>>> = {
  person: { struck: { takes: takes("person-hurt", 3), gain: .68, delay: .1 } },
  beast: {
    enter: { takes: growl, gain: .55, rate: .9, muffle: 1700 },
    strike: { takes: growl, gain: .75, rate: .9, muffle: 1700 },
    shriek: { takes: growl, gain: .85, muffle: 3400 },
    struck: { takes: takes("hurt", 2), gain: .6, rate: .85, muffle: 2000 },
  },
  owlbear: {
    enter: { takes: takes("owlbear-enter", 2), gain: .68 },
    // The Roar clip draws back before lunging forward.
    shriek: { takes: takes("owlbear-shriek", 2), gain: 1.3, delay: .55 },
    idle: { takes: takes("owlbear-idle", 2), gain: .22 },
    strike: { takes: takes("owlbear-strike", 2), gain: .78 },
    // No cry when it is hurt: the blow or the arrow is heard alone.
    retreat: { takes: takes("owlbear-retreat", 1), gain: .58 },
  },
}

export function preloadFx(cast: readonly { voice?: Voice }[] = []) {
  const profiles = new Set(cast.map(c => c.voice ?? "person"))
  const voices = [...profiles].flatMap(name => Object.values(VOICES[name]).flatMap(c => c.takes))
  preload([...new Set([...Object.values(FX).flat(), ...Object.values(CUES).flatMap(c => c.takes), ...voices])])
}

export function voiceCue(voice: Voice | undefined, act: Call, size: number, talking: boolean) {
  const cue = VOICES[voice ?? "person"][act]
  if (!cue || (talking && act === "idle")) return
  // Custom creatures are already pitched to size. Keep a person's breath close to its natural register.
  const scale = voice === "beast" ? Math.sqrt(size) : voice ? 1 : Math.min(1.1, Math.max(.9, Math.sqrt(size)))
  return {
    takes: cue.takes,
    gain: cue.gain * (talking ? .72 : 1),
    rate: (cue.rate ?? 1) / scale,
    muffle: cue.muffle,
    delay: cue.delay ?? (act === "struck" ? .06 : 0),
    vary: .055,
    priority: act === "idle" ? -1 : 2,
  }
}

// Within three metres keep attacks crisp. Beyond that, roll off the highs
// through the recording's existing filter, including already soft surfaces.
// Only outdoor impacts and cues travel late. Use the audio clock for both layers.
export function distanceFx(near: number | undefined, outdoors: boolean, options: PlayOptions): PlayOptions {
  if (near === undefined || !Number.isFinite(near) || near <= 3) return options
  const metres = near - 3
  const loss = 1 - 1 / (1 + (metres / 12) ** 2)
  const cutoff = 20000 * Math.pow(.105, loss)
  const muffle = options.muffle ? Math.min(cutoff, options.muffle * (1 - .44 * loss)) : cutoff
  const delay = (options.delay ?? 0) + (outdoors ? Math.min(.065, metres / 343) : 0)
  return { ...options, muffle, delay }
}

type Position = { near?: number; pan?: number }
function recorded(at: Position, outdoors: boolean, takes: string[], options: PlayOptions) {
  void play(takes, "fx", distanceFx(at.near, outdoors, { ...options, pan: at.pan }))
}

// A missed swing, or a missile leaving the hand: air, no strike.
function swish(peak = 0.11, from = 2400, to = 700, length = 0.2, pan?: number, priority = 0) {
  const c = audio()
  if (c) whoosh(c, "fx", c.currentTime + 0.01, { peak, from, to, length, pan, priority })
}
// What an element adds to a spell landing. Fire has its recordings. Lightning crackles, frost hisses, and the rest are
// the recorded spell, pushed back for shadow.
function element(e: Element | undefined, gain: number, at: Position, outdoors: boolean) {
  const c = audio()
  if (!c) return
  const pan = at.pan
  if (e === "fire") return recorded(at, outdoors, FX.fire, { gain: gain * LEVEL, priority: 2 })
  const air = distanceFx(at.near, outdoors, {})
  const t = c.currentTime + 0.01 + (air.delay ?? 0)
  const high = air.muffle ?? 20000
  if (e === "lightning") {
    for (let i = 0; i < 4; i++) whoosh(c, "fx", t + i * 0.035 + Math.random() * 0.02, { peak: 0.1 * gain, from: Math.min(high, 4200), to: Math.min(high, 2600), length: 0.05, attack: 0.003, q: 0.8, pan, priority: 2 })
    return
  }
  if (e === "frost") return void whoosh(c, "fx", t, { peak: 0.09 * gain, from: Math.min(high, 5200), to: Math.min(high, 3000), length: 0.45, attack: 0.03, q: 2, pan, priority: 2 })
  recorded(at, outdoors, FX.spell, { gain: gain * LEVEL, muffle: e === "shadow" ? 900 : e === "nature" ? 2600 : undefined, rate: e === "shadow" ? 0.85 : 1, priority: 2 })
}

const PROPS: Partial<Record<PropKind, string[]>> = {
  pouch: FX.coins,
  coin: FX.coins,
  key: FX.key,
  book: FX.book,
  blade: FX.draw,
}
// Papers and their cases, drawn or handed over in quiet talk: the softened cloth, fainter from far off as steps are.
// Its takes are already some 13 dB under the others, so this gain stands without LEVEL.
const PAPERS: ReadonlySet<PropKind> = new Set<PropKind>(["scroll", "scrollcase", "letter", "map"])
const PAPER_GAIN = 0.55

export function propCue(kind: PropKind, near?: number): { takes: string[]; gain: number } {
  if (!PAPERS.has(kind)) return { takes: PROPS[kind] ?? FX.cloth, gain: 0.8 * LEVEL }
  const far = near === undefined ? 1 : 0.35 + 0.65 / (1 + (near / 9) ** 2)
  return { takes: FX.clothSoft, gain: PAPER_GAIN * far }
}

// A footstep on each kind of floor: its takes, how loud against the others, how far it is softened, and how much its
// pitch wanders, more where there is one take. Leaves rustle, boards knock, stone taps, and something soft over the
// floor all but swallows the step.
const TREAD: Record<Surface, { takes: string[]; gain: number; muffle: number; vary: number }> = {
  leaves: { takes: FX.stepLeaves, gain: 1, muffle: 4200, vary: 0.1 },
  earth: { takes: FX.step, gain: 0.9, muffle: 2400, vary: 0.08 },
  gravel: { takes: FX.stepGravel, gain: 0.85, muffle: 4800, vary: 0.14 },
  wood: { takes: FX.stepWood, gain: 1, muffle: 2600, vary: 0.08 },
  stone: { takes: FX.stepStone, gain: 0.9, muffle: 3600, vary: 0.14 },
  soft: { takes: FX.step, gain: 0.5, muffle: 800, vary: 0.08 },
}
// What a character's body does, as sound. Each is sized to the one who makes it, and anyone far from the camera is
// fainter. Calls and injury reactions share the position and effects volume of the body that makes them.
function bodySound(e: BodyEvent, outdoors: boolean) {
  const impact = outdoors && (e.act === "fall" || e.act === "struck")
  // 1 for someone of a person's height. The Owlbear is near 1.8.
  const size = Math.min(2.2, Math.max(0.6, e.height / 1.8))
  // How much of a great weight they are: nothing up to the tallest of people, all of it from half as tall again.
  const heavy = Math.min(1, Math.max(0, (size - 1.15) / 0.45))
  // Full within a few metres, half by nine, and never gone: the camera is often far from the one who acts.
  const far = 1 / (1 + (e.near / 9) ** 2)
  const level = LEVEL * (0.35 + 0.65 * far)
  const pan = e.pan
  switch (e.act) {
    case "step": {
      const floor = TREAD[e.surface]
      // A creeping step is barely there, and a run lands harder.
      const tread = e.pace < 0.8 ? 0.4 : e.pace > 2 ? 1.2 : 0.8
      const step: PlayOptions = { gain: 0.5 * tread * floor.gain * level, vary: floor.vary, muffle: floor.muffle, priority: -1 }
      if (!heavy) return recorded(e, impact, floor.takes, { ...step, rate: 1 / Math.sqrt(size) })
      // Something huge does not step as a person does, lower. Its weight comes down first, a thud felt more than
      // heard, and the floor answers under it: the same leaves or boards, slowed to half and pressed for longer.
      const c = audio()
      if (c) {
        const t = c.currentTime + 0.01
        const weight = heavy * tread * (0.35 + 0.65 * far)
        thump(c, "fx", t, { peak: 0.5 * weight, from: 95, to: 42, length: 0.24, pan, priority: 0 })
        whoosh(c, "fx", t, { peak: 0.22 * weight, from: 260, to: 90, length: 0.2, attack: 0.012, q: 0.7, pan, priority: -1 })
      }
      return recorded(e, impact, floor.takes, { ...step, gain: (step.gain ?? 0) * (1 + 0.9 * heavy), rate: 1 - 0.45 * heavy, muffle: floor.muffle * (1 - 0.45 * heavy), delay: 0.03 })
    }
    case "fall":
      // The body lands a moment after it starts to go, with their clothes.
      recorded(e, impact, FX.hit, { gain: 0.8 * size * level, rate: 0.62 / Math.sqrt(size), muffle: 650, delay: 0.42, priority: 1 })
      return recorded(e, impact, FX.cloth, { gain: 0.5 * level, muffle: 2600, delay: 0.3, priority: -1 })
    case "crouch":
      return recorded(e, impact, FX.cloth, { gain: 0.45 * level, muffle: 2800, priority: -1 })
    case "dodge":
      return swish(0.05 * (0.35 + 0.65 * far), 1700, 600, 0.2, pan, -1)
    default: {
      const cue = voiceCue(e.voice, e.act, size, speaking())
      if (!cue) return
      const { takes, gain, ...options } = cue
      return recorded(e, outdoors, takes, { ...options, gain: gain * level })
    }
  }
}

function resonance(inspect: boolean, pan = 0) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  const glass = (hz: number, after: number, attack: number, length: number, gain: number, drift = 0) =>
    thump(c, "fx", t + after, { from: hz * 1.004, to: hz, attack, length, peak: LEVEL * gain, pan: pan + drift, priority: 2 })
  if (inspect) {
    for (const [i, hz] of [440, 660, 880, 1100, 1320, 1760].entries())
      glass(hz, i * 0.19, 0.095, 0.84, 0.11 - i * 0.009, Math.sin(i * 1.5) * 0.23)
    for (const hz of [440, 550, 660, 1320]) glass(hz, 1.32, 0.012, 1.04, 0.105)
  } else {
    glass(146.83, 0, 0.22, 1.35, 0.26)
    glass(441, 0.04, 0.25, 1.1, 0.12)
    whoosh(c, "fx", t + 0.21, { peak: 0.13, from: 460, to: 4200, length: 1.22, attack: 0.47, q: 1.4, pan, priority: 2 })
    for (const [i, hz] of [880, 1174.66, 1762].entries()) glass(hz, 0.78 + i * 0.14, 0.13, 1.04, 0.07 - i * 0.014)
  }
}

// Brief music-bus ducking for major combat hits and spell bursts (priority >= 2 impacts/bursts).
export function impactDuckFor(e: EffectEvent, outdoors = false): MusicDuckOptions | null {
  if (e.type === "body") {
    if (e.act !== "shriek") return null
    const size = Math.min(2.2, Math.max(0.6, e.height / 1.8))
    const cue = voiceCue(e.voice, e.act, size, speaking())
    if (!cue || cue.priority < 2) return null
    const air = distanceFx(e.near, outdoors, { delay: cue.delay })
    return { depth: 0.64, holdMs: 150, releaseMs: 160, delay: air.delay }
  }
  if (e.type !== "effect") return null
  const delay = distanceFx(e.near, outdoors, {}).delay ?? 0
  if (e.spell === "fireball") {
    return e.phase === "land" ? { depth: 0.56, holdMs: 180, releaseMs: 200, delay } : null
  }
  if (e.phase === "start") {
    if (e.kind === "slash" && e.struck) return { depth: 0.65, holdMs: 130, releaseMs: 140, delay }
    if (e.kind === "impact" && e.struck) return { depth: 0.62, holdMs: 140, releaseMs: 150, delay }
    if (e.kind === "burst") return { depth: 0.6, holdMs: 160, releaseMs: 160, delay }
    if (e.kind === "beam") return { depth: 0.64, holdMs: 140, releaseMs: 150, delay }
    return null
  }
  if (e.kind === "arrow") return e.struck ? { depth: 0.67, holdMs: 110, releaseMs: 130, delay } : null
  return e.struck ? { depth: 0.63, holdMs: 140, releaseMs: 150, delay } : null
}

function playEffectSound(e: EffectEvent, outdoors: boolean) {
  if (e.type === "body") return bodySound(e, outdoors)
  if (e.type === "prop") {
    const { takes, gain } = propCue(e.kind, e.near)
    return recorded(e, outdoors, takes, { gain, priority: 0 })
  }
  if (e.type === "room" || e.type === "place") return
  if (e.type === "sound") {
    const cue = CUES[e.cue]
    // From someone far off it is fainter, as their steps are, and never gone.
    const far = e.near === undefined ? 1 : 0.35 + 0.65 / (1 + (e.near / 9) ** 2)
    return recorded(e, outdoors, cue.takes, { gain: cue.gain * far * LEVEL, vary: 0.05, muffle: cue.muffle, priority: 1 })
  }
  const { kind, phase, struck, pan } = e
  if (e.spell === "fireball") {
    if (phase === "start") return swish(.09, 3600, 950, .21, pan, 1)
    const c = audio()
    if (!c) return
    const t = c.currentTime + .01 + (distanceFx(e.near, outdoors, {}).delay ?? 0)
    thump(c, "fx", t, { peak: .19, from: 108, to: 39, length: .58, pan, priority: 3 })
    whoosh(c, "fx", t, { peak: .34, from: 650, to: 115, length: .86, attack: .07, q: .54, pan, priority: 3 })
    return recorded(e, outdoors, FX.fire, { gain: LEVEL, rate: .72, muffle: 3400, priority: 3 })
  }
  if (phase === "start") {
    switch (kind) {
      case "sense":
      case "inspect":
        return resonance(kind === "inspect", pan)
      case "arrow":
        // A stone from a sling: no string, only a short low whirr of air. A thrown knife: a soft, slightly higher one.
        if (e.shot === "stone") return swish(0.05 + Math.random() * 0.02, 1500 + Math.random() * 300, 600, 0.14, pan, 0)
        if (e.shot === "knife") return swish(0.06 + Math.random() * 0.02, 2000 + Math.random() * 300, 800, 0.13, pan, 0)
        // The string let go, then the shaft's air. Its three takes come round in turn, each a little higher or lower
        // and louder or softer, so no two shots sound the same.
        recorded(e, false, FX.bowstring, { gain: (0.5 + Math.random() * 0.2) * LEVEL, vary: 0.09, priority: 1 })
        return swish(0.06 + Math.random() * 0.03, 2600 + Math.random() * 500, 900, 0.16, pan, 0)
      case "bolt":
        return swish(0.08, 1400, 500, 0.3, pan, 1)
      case "slash":
        if (!struck) return swish(0.11, 2400, 700, 0.2, pan, 0)
        recorded(e, outdoors, FX.blade, { gain: LEVEL, priority: 2 })
        if (e.element) element(e.element, 0.5, e, outdoors)
        return
      case "impact":
        if (!struck) return swish(0.12, 1600, 500, 0.22, pan, 0)
        recorded(e, outdoors, FX.hit, { gain: LEVEL, muffle: 3200, priority: 2 })
        if (e.element) element(e.element, 0.5, e, outdoors)
        return
      case "beam":
      case "burst":
        return element(e.element, kind === "burst" ? 1 : 0.8, e, outdoors)
      case "aura":
      case "mist": {
        const c = audio()
        if (c) whoosh(c, "fx", c.currentTime + 0.01, { peak: 0.14, from: 300, to: kind === "aura" ? 900 : 500, length: 1.1, attack: 0.5, q: 0.7, pan, priority: 1 })
        return
      }
      case "sparkles": {
        const c = audio()
        if (c) whoosh(c, "fx", c.currentTime + 0.01, { peak: 0.07, from: 3200, to: 4200, length: 0.9, attack: 0.3, q: 1.5, pan, priority: 0 })
        return
      }
    }
  }
  // A missile lands: on someone, a blow, or a spell's element. A miss strikes wood or stone, softer.
  if (kind === "arrow") return recorded(e, outdoors, struck ? FX.hit : FX.thunk, { gain: (struck ? 0.7 : 0.45) * LEVEL, muffle: struck ? 3000 : 2200, priority: struck ? 2 : 0 })
  element(e.element, struck ? 0.8 : 0.5, e, outdoors)
}

export function effectSound(e: EffectEvent, outdoors = false) {
  playEffectSound(e, outdoors)
  const impact = impactDuckFor(e, outdoors)
  if (impact) duckMusic(impact)
}
