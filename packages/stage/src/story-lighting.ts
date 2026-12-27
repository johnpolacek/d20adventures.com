import * as THREE from "three"
import type { AtmosphereSpec } from "./room-lighting"

/**
 * Dynamic story lighting for Stage:
 * - Drives ambient, sun/moon, sky, fog, and warmth from elapsed adventure time (`adventure.clock.seconds`)
 *   relative to each set's authored baseline time of day (exact identity at elapsed=0 so authored sets
 *   and Asset Library looks remain untouched until story time advances).
 * - Drives pre-allocated local point lights and dark-scene ambient bounce from active story light sources
 *   (lit torches, lanterns, candles, Light, Daylight, flame spells, and magical Darkness).
 */

export const STORY_LIGHT_SLOTS = 4

export type StoryLightKind = "torch" | "lantern" | "candle" | "light-spell" | "daylight" | "flame-spell" | "darkness"

export interface StoryLightSource {
  id: string
  kind: StoryLightKind
  /** Cast member id to track live on stage when carried or cast on self. */
  castId?: string
  /** Stage-space position [x, y, z] in metres when placed on the floor or without a cast target. */
  at?: [number, number, number]
  brightMeters: number
  dimMeters: number
  color?: string
  sunlight?: boolean
  dimmed?: boolean
  spellLevel?: number
}

export interface StoryLightingState {
  /** Elapsed adventure seconds (`adventure.clock.seconds`). */
  clockSeconds?: number
  /**
   * Seconds of play a jump forward of the clock takes to show, as a rest's hours do: the light goes through each hour
   * between, so night reaches morning by way of dawn. Without it a new clock eases in at once.
   */
  passSeconds?: number
  /** Optional explicit hour of day in [0, 24) overriding inferred baseline + elapsed clock (dev preview / explicit scene time). */
  hourOfDay?: number
  /** Active light and magical darkness sources in the encounter. */
  sources?: readonly StoryLightSource[]
}

export type TimePhase = "day" | "dawn" | "dusk" | "night" | "underground"

export interface SetTimeBaseline {
  skyLit: boolean
  baseHour: number
  phase: TimePhase
}

export interface EvaluatedLocalLight {
  id: string
  kind: Exclude<StoryLightKind, "darkness">
  castId?: string
  at?: [number, number, number]
  color: THREE.Color
  intensity: number
  distance: number
  decay: number
  flickerAmp: number
  phase: number
}

export interface EvaluatedStoryLighting {
  /** True when lighting matches the authored set baseline with no active story light overrides. */
  isIdentity: boolean
  hour: number
  phase: TimePhase
  skyLit: boolean
  sunDirection: THREE.Vector3
  sunColor: THREE.Color
  sunIntensity: number
  hemisphereSky: THREE.Color
  hemisphereGround: THREE.Color
  hemisphereIntensity: number
  environmentIntensity: number
  exposureScale: number
  skyHorizon: THREE.Color
  skyMid: THREE.Color
  skyZenith: THREE.Color
  skyGlow: THREE.Color
  skyGain: number
  skyStars: number
  skyMoon: number
  fogColor: THREE.Color
  sunTint: THREE.Vector3
  warmth: number
  daylightActive: boolean
  darknessActive: boolean
  localLights: EvaluatedLocalLight[]
}

interface SolarStop {
  hour: number
  sunStrength: number
  ambientStrength: number
  skyGain: number
  elevation: number
  stars: number
  moon: number
  warmth: number
  sunColor: THREE.Color
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  skyHorizon: THREE.Color
  skyMid: THREE.Color
  skyZenith: THREE.Color
  glow: THREE.Color
}

const C = (hex: string) => new THREE.Color(hex)

const SOLAR_STOPS: readonly SolarStop[] = [
  {
    hour: 0,
    sunStrength: 0.28,
    ambientStrength: 0.36,
    skyGain: 0.42,
    elevation: 0.5,
    stars: 0.72,
    moon: 2.6,
    warmth: 0,
    sunColor: C("#9ab8dc"),
    hemiSky: C("#2c4268"),
    hemiGround: C("#1c2230"),
    skyHorizon: C("#16253c"),
    skyMid: C("#0f1c33"),
    skyZenith: C("#081020"),
    glow: C("#88a8cc"),
  },
  {
    hour: 4.5,
    sunStrength: 0.26,
    ambientStrength: 0.36,
    skyGain: 0.44,
    elevation: 0.42,
    stars: 0.65,
    moon: 2.4,
    warmth: 0.05,
    sunColor: C("#9cb6d8"),
    hemiSky: C("#30456a"),
    hemiGround: C("#1e2330"),
    skyHorizon: C("#1f2c44"),
    skyMid: C("#142138"),
    skyZenith: C("#0a1224"),
    glow: C("#8faac9"),
  },
  // Morning comes up cool: a pale sky lights the shade blue and only the low sun is gold, so it never looks like dusk. The
  // fog takes the horizon's colour, so a warm one here would turn a misty set orange.
  {
    hour: 6.25,
    sunStrength: 0.6,
    ambientStrength: 0.68,
    skyGain: 0.88,
    elevation: 0.22,
    stars: 0,
    moon: 0,
    warmth: 0.5,
    sunColor: C("#ffd2a4"),
    hemiSky: C("#a6bedb"),
    hemiGround: C("#4c4f53"),
    skyHorizon: C("#b3c0ce"),
    skyMid: C("#86a6cd"),
    skyZenith: C("#365b93"),
    glow: C("#f0d3b8"),
  },
  {
    hour: 9.0,
    sunStrength: 0.92,
    ambientStrength: 0.94,
    skyGain: 0.98,
    elevation: 0.55,
    stars: 0,
    moon: 0,
    warmth: 1,
    sunColor: C("#ffe4bd"),
    hemiSky: C("#b6d2f0"),
    hemiGround: C("#6b5946"),
    skyHorizon: C("#c5dcf0"),
    skyMid: C("#6f9fd6"),
    skyZenith: C("#2963ac"),
    glow: C("#ffdfa8"),
  },
  {
    hour: 13.0,
    sunStrength: 1.0,
    ambientStrength: 1.0,
    skyGain: 1.0,
    elevation: 0.72,
    stars: 0,
    moon: 0,
    warmth: 1,
    sunColor: C("#ffebd0"),
    hemiSky: C("#c0daf4"),
    hemiGround: C("#705d49"),
    skyHorizon: C("#cadff2"),
    skyMid: C("#6c9ed6"),
    skyZenith: C("#2660a8"),
    glow: C("#ffe3b4"),
  },
  {
    hour: 17.5,
    sunStrength: 0.76,
    ambientStrength: 0.82,
    skyGain: 0.92,
    elevation: 0.32,
    stars: 0,
    moon: 0,
    warmth: 1,
    sunColor: C("#ffbd78"),
    hemiSky: C("#d8a888"),
    hemiGround: C("#5f4837"),
    skyHorizon: C("#e8a472"),
    skyMid: C("#7488b4"),
    skyZenith: C("#2b487d"),
    glow: C("#ffaa64"),
  },
  {
    hour: 19.25,
    sunStrength: 0.42,
    ambientStrength: 0.54,
    skyGain: 0.72,
    elevation: 0.18,
    stars: 0.22,
    moon: 0,
    warmth: 0.65,
    sunColor: C("#ff8f54"),
    hemiSky: C("#8e6c7c"),
    hemiGround: C("#3f2e28"),
    skyHorizon: C("#c86e4c"),
    skyMid: C("#474f7d"),
    skyZenith: C("#1a2448"),
    glow: C("#ff844a"),
  },
  {
    hour: 21.0,
    sunStrength: 0.3,
    ambientStrength: 0.38,
    skyGain: 0.48,
    elevation: 0.42,
    stars: 0.62,
    moon: 2.4,
    warmth: 0.04,
    sunColor: C("#9ab8dc"),
    hemiSky: C("#30466c"),
    hemiGround: C("#1e2432"),
    skyHorizon: C("#182840"),
    skyMid: C("#111f38"),
    skyZenith: C("#091124"),
    glow: C("#88a8cc"),
  },
  {
    hour: 24.0,
    sunStrength: 0.28,
    ambientStrength: 0.36,
    skyGain: 0.42,
    elevation: 0.5,
    stars: 0.72,
    moon: 2.6,
    warmth: 0,
    sunColor: C("#9ab8dc"),
    hemiSky: C("#2c4268"),
    hemiGround: C("#1c2230"),
    skyHorizon: C("#16253c"),
    skyMid: C("#0f1c33"),
    skyZenith: C("#081020"),
    glow: C("#88a8cc"),
  },
]

export function wrapHour(hour: number): number {
  const m = hour % 24
  return m < 0 ? m + 24 : m
}

export function circularHourDiff(targetHour: number, baseHour: number): number {
  const raw = wrapHour(targetHour) - wrapHour(baseHour)
  if (raw > 12) return raw - 24
  if (raw < -12) return raw + 24
  return raw
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpColor(a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return a.clone().lerp(b, t)
}

export function phaseOfHour(hour: number): Exclude<TimePhase, "underground"> {
  const h = wrapHour(hour)
  if (h >= 5.25 && h < 7.5) return "dawn"
  if (h >= 7.5 && h < 17.75) return "day"
  if (h >= 17.75 && h < 20.25) return "dusk"
  return "night"
}

/**
 * Infers a set's authored baseline time of day and whether it receives sky/solar light from its AtmosphereSpec.
 */
export function inferSetTimeOfDay(atmosphere: AtmosphereSpec): SetTimeBaseline {
  const sunI = atmosphere.sun.intensity
  const skyGain = atmosphere.sky.gain ?? 1
  const moon = atmosphere.sky.moon ?? 0
  const stars = atmosphere.sky.stars ?? 0
  const sunY = atmosphere.sun.direction[1]
  const grade = atmosphere.grade ?? "warm"

  if (sunI <= 0 && skyGain <= 0.25 && moon <= 0) {
    return { skyLit: false, baseHour: 12, phase: "underground" }
  }
  if (atmosphere.fixedHour !== undefined) {
    return { skyLit: true, baseHour: atmosphere.fixedHour, phase: phaseOfHour(atmosphere.fixedHour) }
  }
  if (moon > 0 || stars >= 0.3 || (grade === "neutral" && skyGain <= 0.75 && sunI < 2.2)) {
    return { skyLit: true, baseHour: 22.5, phase: "night" }
  }
  if (sunY <= 0.28 && stars > 0) {
    return { skyLit: true, baseHour: 19.25, phase: "dusk" }
  }
  if (sunY <= 0.28 && grade === "warm") {
    return { skyLit: true, baseHour: 6.5, phase: "dawn" }
  }
  if (sunY <= 0.35 && grade === "neutral") {
    return { skyLit: true, baseHour: 17.25, phase: "day" }
  }
  return { skyLit: true, baseHour: 13.5, phase: "day" }
}

/** The time of day a set stands at once `clockSeconds` of its story have gone by, as its light shows it. */
export function phaseAt(atmosphere: AtmosphereSpec, clockSeconds: number): TimePhase {
  const baseline = inferSetTimeOfDay(atmosphere)
  if (!baseline.skyLit || atmosphere.fixedHour !== undefined) return baseline.phase
  return phaseOfHour(baseline.baseHour + Math.max(0, clockSeconds) / 3600)
}

function sampleSolarCurve(hour: number): SolarStop {
  const h = wrapHour(hour)
  let a = SOLAR_STOPS[0]
  let b = SOLAR_STOPS[SOLAR_STOPS.length - 1]
  for (let i = 0; i < SOLAR_STOPS.length - 1; i++) {
    if (h >= SOLAR_STOPS[i].hour && h <= SOLAR_STOPS[i + 1].hour) {
      a = SOLAR_STOPS[i]
      b = SOLAR_STOPS[i + 1]
      break
    }
  }
  const span = Math.max(1e-4, b.hour - a.hour)
  const t = smoothstep(0, 1, (h - a.hour) / span)
  return {
    hour: h,
    sunStrength: lerpNum(a.sunStrength, b.sunStrength, t),
    ambientStrength: lerpNum(a.ambientStrength, b.ambientStrength, t),
    skyGain: lerpNum(a.skyGain, b.skyGain, t),
    elevation: lerpNum(a.elevation, b.elevation, t),
    stars: lerpNum(a.stars, b.stars, t),
    moon: lerpNum(a.moon, b.moon, t),
    warmth: lerpNum(a.warmth, b.warmth, t),
    sunColor: lerpColor(a.sunColor, b.sunColor, t),
    hemiSky: lerpColor(a.hemiSky, b.hemiSky, t),
    hemiGround: lerpColor(a.hemiGround, b.hemiGround, t),
    skyHorizon: lerpColor(a.skyHorizon, b.skyHorizon, t),
    skyMid: lerpColor(a.skyMid, b.skyMid, t),
    skyZenith: lerpColor(a.skyZenith, b.skyZenith, t),
    glow: lerpColor(a.glow, b.glow, t),
  }
}

const LIGHT_PRIORITY: Readonly<Record<Exclude<StoryLightKind, "darkness">, number>> = {
  daylight: 6,
  "light-spell": 5,
  "flame-spell": 4,
  torch: 3,
  lantern: 2,
  candle: 1,
}

const LIGHT_DEFAULTS: Readonly<Record<Exclude<StoryLightKind, "darkness">, { color: string; intensity: number; flicker: number; decay: number; minDist: number; maxDist: number }>> = {
  daylight: { color: "#fff4dc", intensity: 30, flicker: 0, decay: 1.45, minDist: 14, maxDist: 28 },
  "light-spell": { color: "#ffe9bc", intensity: 16, flicker: 0.015, decay: 1.55, minDist: 8, maxDist: 16 },
  "flame-spell": { color: "#ff8c34", intensity: 15, flicker: 0.075, decay: 1.6, minDist: 7, maxDist: 15 },
  torch: { color: "#ff9a3c", intensity: 14, flicker: 0.095, decay: 1.6, minDist: 6.5, maxDist: 14 },
  lantern: { color: "#ffb85c", intensity: 13, flicker: 0.02, decay: 1.55, minDist: 6, maxDist: 16 },
  candle: { color: "#ffaa4c", intensity: 4.5, flicker: 0.05, decay: 1.7, minDist: 3.5, maxDist: 6 },
}

function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 1000) * 0.0062831853
}

/** Smooth organic flame / magic light flicker multiplier around 1.0. */
export function lightFlicker(kind: Exclude<StoryLightKind, "darkness">, time: number, phase: number, amp: number): number {
  if (amp <= 0) return 1
  if (kind === "torch" || kind === "flame-spell") {
    const wave =
      0.55 * Math.sin(time * 7.3 + phase) +
      0.3 * Math.sin(time * 16.9 + phase * 1.7) +
      0.15 * Math.sin(time * 28.7 + phase * 2.3)
    return Math.max(0.65, 1 + wave * amp)
  }
  const wave = 0.7 * Math.sin(time * 4.7 + phase) + 0.3 * Math.sin(time * 11.3 + phase * 1.4)
  return Math.max(0.75, 1 + wave * amp)
}

/**
 * Pure lighting evaluation combining set baseline atmosphere, elapsed adventure clock / time of day,
 * and active story light/darkness sources.
 */
export function evaluateStoryLighting(
  atmosphere: AtmosphereSpec,
  state: StoryLightingState | null | undefined,
  opts: { maxSlots?: number; outdoors?: number; roomAmbient?: number } = {}
): EvaluatedStoryLighting {
  const baseline = inferSetTimeOfDay(atmosphere)
  const maxSlots = opts.maxSlots ?? STORY_LIGHT_SLOTS
  const outdoors = opts.outdoors ?? 1
  const roomAmbient = opts.roomAmbient ?? 1

  const baseHorizon = new THREE.Color(atmosphere.sky.horizon)
  const baseMid = new THREE.Color(atmosphere.sky.mid)
  const baseZenith = new THREE.Color(atmosphere.sky.zenith)
  const baseSkyGain = atmosphere.sky.gain ?? 1
  const baseSkyStars = atmosphere.sky.stars ?? 0
  const baseSkyMoon = atmosphere.sky.moon ?? 0
  const baseGlow = atmosphere.glow ? new THREE.Color(atmosphere.glow) : new THREE.Color(1, 0.78, 0.5)
  const baseFogColor = atmosphere.fog.color ? new THREE.Color(atmosphere.fog.color) : baseHorizon.clone().multiplyScalar(baseSkyGain)
  const baseSunDir = new THREE.Vector3(...atmosphere.sun.direction).normalize()
  const baseSunColor = new THREE.Color(atmosphere.sun.color)
  const baseHemiSky = new THREE.Color(atmosphere.hemisphere.sky)
  const baseHemiGround = new THREE.Color(atmosphere.hemisphere.ground)
  const baseSunTint = atmosphere.glow ? new THREE.Vector3(baseGlow.r, baseGlow.g, baseGlow.b).multiplyScalar(1.45) : new THREE.Vector3(1.45, 1.18, 0.86)
  const baseWarmth = (atmosphere.grade ?? "warm") === "warm" ? 1 : 0

  // A fixed scene still responds to carried lights, spells and explicit preview hours.
  const elapsedSeconds = atmosphere.fixedHour === undefined ? Math.max(0, state?.clockSeconds ?? 0) : 0
  const explicitHour = state?.hourOfDay !== undefined ? wrapHour(state.hourOfDay) : undefined
  const rawSources = state?.sources ?? []

  const hasTimeShift = baseline.skyLit && (explicitHour !== undefined ? Math.abs(circularHourDiff(explicitHour, baseline.baseHour)) > 1e-4 : elapsedSeconds > 0)
  const hasSources = rawSources.length > 0

  // Exact identity when neither time of day nor active story light sources diverge from the set's authored look.
  if (!hasTimeShift && !hasSources) {
    return {
      isIdentity: true,
      hour: baseline.baseHour,
      phase: baseline.phase,
      skyLit: baseline.skyLit,
      sunDirection: baseSunDir,
      sunColor: baseSunColor,
      sunIntensity: atmosphere.sun.intensity,
      hemisphereSky: baseHemiSky,
      hemisphereGround: baseHemiGround,
      hemisphereIntensity: atmosphere.hemisphere.intensity * roomAmbient,
      environmentIntensity: atmosphere.environment * roomAmbient,
      exposureScale: 1,
      skyHorizon: baseHorizon,
      skyMid: baseMid,
      skyZenith: baseZenith,
      skyGlow: baseGlow,
      skyGain: baseSkyGain,
      skyStars: baseSkyStars,
      skyMoon: baseSkyMoon,
      fogColor: baseFogColor,
      sunTint: baseSunTint,
      warmth: baseWarmth,
      daylightActive: false,
      darknessActive: false,
      localLights: [],
    }
  }

  // 1. Time-of-day solar / lunar progression (only for sky-lit sets).
  const hour = baseline.skyLit ? (explicitHour ?? wrapHour(baseline.baseHour + elapsedSeconds / 3600)) : baseline.baseHour
  const phase: TimePhase = baseline.skyLit ? phaseOfHour(hour) : "underground"

  let sunDirection = baseSunDir.clone()
  let sunColor = baseSunColor.clone()
  let sunIntensity = atmosphere.sun.intensity
  let hemisphereSky = baseHemiSky.clone()
  let hemisphereGround = baseHemiGround.clone()
  let hemisphereIntensity = atmosphere.hemisphere.intensity * roomAmbient
  let environmentIntensity = atmosphere.environment * roomAmbient
  let exposureScale = 1
  let skyHorizon = baseHorizon.clone()
  let skyMid = baseMid.clone()
  let skyZenith = baseZenith.clone()
  let skyGlow = baseGlow.clone()
  let skyGain = baseSkyGain
  let skyStars = baseSkyStars
  let skyMoon = baseSkyMoon
  let fogColor = baseFogColor.clone()
  let sunTint = baseSunTint.clone()
  let warmth = baseWarmth

  if (hasTimeShift) {
    const deltaHours = circularHourDiff(hour, baseline.baseHour)
    const absDelta = Math.abs(deltaHours)
    const colorBlend = smoothstep(0, 2.5, absDelta)
    const baseCurve = sampleSolarCurve(baseline.baseHour)
    const nowCurve = sampleSolarCurve(hour)

    // Rotate sun/moon azimuth smoothly (15° per hour) and blend elevation toward the solar curve.
    const yawDelta = THREE.MathUtils.degToRad(deltaHours * 15)
    const cosY = Math.cos(yawDelta)
    const sinY = Math.sin(yawDelta)
    const rx = baseSunDir.x * cosY + baseSunDir.z * sinY
    const rz = -baseSunDir.x * sinY + baseSunDir.z * cosY
    const horizLen = Math.hypot(rx, rz) || 1
    const targetY = lerpNum(baseSunDir.y, nowCurve.elevation, colorBlend)
    const clampedY = THREE.MathUtils.clamp(targetY, 0.14, 0.88)
    const horizScale = Math.sqrt(Math.max(0.01, 1 - clampedY * clampedY)) / horizLen
    sunDirection.set(rx * horizScale, clampedY, rz * horizScale).normalize()

    // Scale sun & ambient relative to baseline so daytime sets dim gracefully to night and night sets rise to day.
    const sunRatio = nowCurve.sunStrength / Math.max(0.15, baseCurve.sunStrength)
    const maxSun = Math.max(atmosphere.sun.intensity * 1.12, 4.8)
    const minSun = atmosphere.sun.intensity > 0 ? Math.min(atmosphere.sun.intensity, 0.75) : 0
    sunIntensity = THREE.MathUtils.clamp(atmosphere.sun.intensity * sunRatio, minSun, maxSun)
    sunColor = lerpColor(baseSunColor, nowCurve.sunColor, colorBlend)

    const ambRatio = nowCurve.ambientStrength / Math.max(0.2, baseCurve.ambientStrength)
    // Inside rooms, time-of-day shifts ambient more gently so room interiors remain readable.
    const roomDampedAmb = lerpNum(lerpNum(1, ambRatio, 0.45), ambRatio, outdoors)
    hemisphereIntensity = THREE.MathUtils.clamp(hemisphereIntensity * roomDampedAmb, 0.14 * roomAmbient, Math.max(hemisphereIntensity * 1.35, 1.15))
    environmentIntensity = THREE.MathUtils.clamp(environmentIntensity * roomDampedAmb, 0.08 * roomAmbient, Math.max(environmentIntensity * 1.35, 0.75))
    hemisphereSky = lerpColor(baseHemiSky, nowCurve.hemiSky, colorBlend)
    hemisphereGround = lerpColor(baseHemiGround, nowCurve.hemiGround, colorBlend)

    const skyRatio = nowCurve.skyGain / Math.max(0.2, baseCurve.skyGain)
    skyGain = THREE.MathUtils.clamp(baseSkyGain * skyRatio, 0.25, Math.max(baseSkyGain, 1.12))
    skyStars = lerpNum(baseSkyStars, nowCurve.stars, colorBlend)
    skyMoon = lerpNum(baseSkyMoon, nowCurve.moon, colorBlend)
    skyHorizon = lerpColor(baseHorizon, nowCurve.skyHorizon, colorBlend)
    skyMid = lerpColor(baseMid, nowCurve.skyMid, colorBlend)
    skyZenith = lerpColor(baseZenith, nowCurve.skyZenith, colorBlend)
    skyGlow = lerpColor(baseGlow, nowCurve.glow, colorBlend)

    const targetFog = nowCurve.skyHorizon.clone().multiplyScalar(skyGain)
    fogColor = lerpColor(baseFogColor, targetFog, colorBlend * 0.85)
    const targetTint = new THREE.Vector3(skyGlow.r, skyGlow.g, skyGlow.b).multiplyScalar(1.45)
    sunTint = baseSunTint.clone().lerp(targetTint, colorBlend)
    warmth = lerpNum(baseWarmth, nowCurve.warmth, colorBlend)
  }

  // 2. SRD 5.2.1 Magical Darkness vs Light/Daylight resolution.
  let maxDarkLevel = -1
  let maxLightLevel = -1
  for (const s of rawSources) {
    if (s.kind === "darkness") {
      maxDarkLevel = Math.max(maxDarkLevel, s.spellLevel ?? 2)
    } else {
      const lvl = s.spellLevel !== undefined ? s.spellLevel : -0.5
      maxLightLevel = Math.max(maxLightLevel, lvl)
    }
  }
  const darknessActive = maxDarkLevel >= 0 && maxDarkLevel >= maxLightLevel
  const daylightActive = !darknessActive && rawSources.some((s) => s.kind === "daylight" || s.sunlight)

  // 3. Local dynamic point lights (filtered by magical darkness, prioritized into fixed shader slots).
  const activeLuminous = rawSources.filter((s): s is StoryLightSource & { kind: Exclude<StoryLightKind, "darkness"> } => {
    if (s.kind === "darkness") return false
    if (darknessActive) {
      const lvl = s.spellLevel !== undefined ? s.spellLevel : -0.5
      if (lvl <= maxDarkLevel) return false
    }
    return s.dimMeters > 0 || s.brightMeters > 0
  })

  activeLuminous.sort((a, b) => {
    const dp = LIGHT_PRIORITY[b.kind] - LIGHT_PRIORITY[a.kind]
    if (dp !== 0) return dp
    if (b.brightMeters !== a.brightMeters) return b.brightMeters - a.brightMeters
    return a.id.localeCompare(b.id)
  })

  const sceneDarkness = THREE.MathUtils.clamp(1 - sunIntensity / 3.4, 0, 1)
  const localLights: EvaluatedLocalLight[] = []

  for (const src of activeLuminous.slice(0, maxSlots)) {
    const profile = LIGHT_DEFAULTS[src.kind]
    const radiusScale = src.dimmed ? 0.3 : 1
    // Scale local light prominence so torches/Light shine dramatically in dark/night sets without blowing out bright midday.
    const contrastBoost = 0.45 + 0.75 * sceneDarkness
    const reach = THREE.MathUtils.clamp(Math.max(src.dimMeters * 0.9, src.brightMeters * 1.45), profile.minDist * radiusScale, profile.maxDist)
    localLights.push({
      id: src.id,
      kind: src.kind,
      castId: src.castId,
      at: src.at,
      color: new THREE.Color(src.color ?? profile.color),
      intensity: profile.intensity * radiusScale * contrastBoost,
      distance: reach,
      decay: profile.decay,
      flickerAmp: src.dimmed ? profile.flicker * 0.5 : profile.flicker,
      phase: hashId(src.id),
    })
  }

  // 4. Scene-wide ambient response to Daylight, Darkness, and warm torchlight bounce in dark sets.
  if (darknessActive) {
    sunIntensity *= 0.25
    hemisphereIntensity *= 0.35
    environmentIntensity *= 0.35
    exposureScale *= 0.72
    warmth *= 0.15
    hemisphereSky.lerp(C("#101422"), 0.65)
    hemisphereGround.lerp(C("#0a0c14"), 0.65)
    fogColor.lerp(C("#090b12"), 0.65)
  } else if (daylightActive) {
    // Daylight (60-ft bright sunlight + 60-ft dim) floods dark dungeons and night clearings with warm sunlight.
    const lift = sceneDarkness
    if (lift > 0.05) {
      hemisphereIntensity = Math.max(hemisphereIntensity, lerpNum(hemisphereIntensity, 0.98, lift))
      environmentIntensity = Math.max(environmentIntensity, environmentIntensity + 0.22 * lift)
      hemisphereSky.lerp(C("#fff1d6"), 0.65 * lift)
      hemisphereGround.lerp(C("#7d694f"), 0.55 * lift)
      warmth = Math.max(warmth, lerpNum(warmth, 0.92, lift))
      exposureScale *= 1 + 0.14 * lift
    }
  } else if (localLights.length > 0 && sceneDarkness > 0.15) {
    // Subtle warm bounce from carried torches/lanterns/Light so dark stone & figures catch indirect glow.
    const weight = Math.min(1, localLights.reduce((acc, l) => acc + (l.kind === "candle" ? 0.25 : 0.65), 0))
    const bounce = sceneDarkness * weight
    const bounceTint = localLights[0].kind === "light-spell" ? C("#ffe8be") : C("#ffaa56")
    hemisphereIntensity += 0.16 * bounce
    environmentIntensity += 0.06 * bounce
    hemisphereSky.lerp(bounceTint, 0.28 * bounce)
    hemisphereGround.lerp(C("#52341e"), 0.25 * bounce)
    warmth = Math.max(warmth, 0.38 * bounce)
  }

  return {
    isIdentity: false,
    hour,
    phase,
    skyLit: baseline.skyLit,
    sunDirection,
    sunColor,
    sunIntensity,
    hemisphereSky,
    hemisphereGround,
    hemisphereIntensity,
    environmentIntensity,
    exposureScale,
    skyHorizon,
    skyMid,
    skyZenith,
    skyGlow,
    skyGain,
    skyStars,
    skyMoon,
    fogColor,
    sunTint,
    warmth,
    daylightActive,
    darknessActive,
    localLights,
  }
}

export interface SmoothedLocalLight extends EvaluatedLocalLight {
  /** Current smoothed intensity before per-frame flame flicker. */
  currentIntensity: number
}

export interface StoryLightingFrame extends Omit<EvaluatedStoryLighting, "localLights"> {
  localLights: SmoothedLocalLight[]
  settled: boolean
}

const ENV_EASE_RATE = 2.6
const LIGHT_EASE_RATE = 5.5

/**
 * Smooth temporal easing controller for dynamic story lighting.
 * Transitions time-of-day shifts and light-source ignitions/extinguishments cleanly when motion is on,
 * and snaps immediately when motion is off (reduced motion / headless verification).
 */
export class StoryLightingController {
  private current: EvaluatedStoryLighting | null = null
  private slotIntensities = new Map<string, { light: EvaluatedLocalLight; intensity: number }>()
  // The clock as last shown and as last asked for, and the hours now going by between them.
  private shownClock: number | null = null
  private askedClock: number | null = null
  private pass: { from: number; over: number; at: number } | null = null

  reset() {
    this.current = null
    this.slotIntensities.clear()
    this.shownClock = null
    this.askedClock = null
    this.pass = null
  }

  /** Whether hours are still going by. The light has not settled until they have. */
  get passing(): boolean {
    return this.pass !== null
  }

  /**
   * The clock to light the stage by now. A jump forward with `over` goes by in that many seconds, slow at both ends.
   * Asking for the same clock again leaves it running, and a few minutes more on the way are taken in. A step back, a
   * first clock and reduced motion have nothing to pass through.
   */
  clock(asked: number, over: number | undefined, dt: number, motion: boolean): number {
    if (asked !== this.askedClock) {
      const from = this.shownClock
      const span = over ?? (this.pass ? this.pass.over * (1 - this.pass.at) : 0)
      this.askedClock = asked
      this.pass = motion && span > 0 && from !== null && asked > from ? { from, over: span, at: 0 } : null
    }
    if (this.pass) {
      this.pass.at += Math.max(0, Math.min(dt, 0.25)) / this.pass.over
      if (!motion || this.pass.at >= 1) this.pass = null
    }
    this.shownClock = this.pass ? lerpNum(this.pass.from, asked, smoothstep(0, 1, this.pass.at)) : asked
    return this.shownClock
  }

  step(target: EvaluatedStoryLighting, dt: number, motion: boolean): StoryLightingFrame {
    const clampedDt = Math.max(0, Math.min(dt, 0.25))
    const envAlpha = !motion || !this.current ? 1 : 1 - Math.exp(-clampedDt * ENV_EASE_RATE)
    const lightAlpha = !motion ? 1 : 1 - Math.exp(-clampedDt * LIGHT_EASE_RATE)

    if (!this.current || envAlpha >= 0.999) {
      this.current = cloneEvaluated(target)
    } else {
      const c = this.current
      c.isIdentity = target.isIdentity
      c.hour = target.hour
      c.phase = target.phase
      c.skyLit = target.skyLit
      c.daylightActive = target.daylightActive
      c.darknessActive = target.darknessActive
      c.sunDirection.lerp(target.sunDirection, envAlpha).normalize()
      c.sunColor.lerp(target.sunColor, envAlpha)
      c.sunIntensity = lerpNum(c.sunIntensity, target.sunIntensity, envAlpha)
      c.hemisphereSky.lerp(target.hemisphereSky, envAlpha)
      c.hemisphereGround.lerp(target.hemisphereGround, envAlpha)
      c.hemisphereIntensity = lerpNum(c.hemisphereIntensity, target.hemisphereIntensity, envAlpha)
      c.environmentIntensity = lerpNum(c.environmentIntensity, target.environmentIntensity, envAlpha)
      c.exposureScale = lerpNum(c.exposureScale, target.exposureScale, envAlpha)
      c.skyHorizon.lerp(target.skyHorizon, envAlpha)
      c.skyMid.lerp(target.skyMid, envAlpha)
      c.skyZenith.lerp(target.skyZenith, envAlpha)
      c.skyGlow.lerp(target.skyGlow, envAlpha)
      c.skyGain = lerpNum(c.skyGain, target.skyGain, envAlpha)
      c.skyStars = lerpNum(c.skyStars, target.skyStars, envAlpha)
      c.skyMoon = lerpNum(c.skyMoon, target.skyMoon, envAlpha)
      c.fogColor.lerp(target.fogColor, envAlpha)
      c.sunTint.lerp(target.sunTint, envAlpha)
      c.warmth = lerpNum(c.warmth, target.warmth, envAlpha)
    }

    // Smooth per-id fade-in and fade-out for local story lights.
    const targetById = new Map(target.localLights.map((l) => [l.id, l]))
    for (const [id, entry] of this.slotIntensities) {
      const next = targetById.get(id)
      if (!next) {
        entry.intensity = lerpNum(entry.intensity, 0, lightAlpha)
        if (entry.intensity < 0.05) this.slotIntensities.delete(id)
      } else {
        entry.light = next
        entry.intensity = lerpNum(entry.intensity, next.intensity, lightAlpha)
      }
    }
    for (const next of target.localLights) {
      if (!this.slotIntensities.has(next.id)) {
        this.slotIntensities.set(next.id, {
          light: next,
          intensity: motion ? lerpNum(0, next.intensity, lightAlpha) : next.intensity,
        })
      }
    }

    const smoothedLights: SmoothedLocalLight[] = [...this.slotIntensities.values()].map(({ light, intensity }) => ({
      ...light,
      currentIntensity: intensity,
    }))

    const envDiff =
      Math.abs(this.current.sunIntensity - target.sunIntensity) +
      Math.abs(this.current.hemisphereIntensity - target.hemisphereIntensity) +
      Math.abs(this.current.skyGain - target.skyGain) +
      Math.abs(this.current.exposureScale - target.exposureScale) +
      Math.abs(this.current.warmth - target.warmth) +
      this.current.sunDirection.distanceTo(target.sunDirection)

    const lightsSettled =
      this.slotIntensities.size === target.localLights.length &&
      smoothedLights.every((l) => Math.abs(l.currentIntensity - l.intensity) < 0.05)

    const settled = envDiff < 0.004 && lightsSettled
    if (settled) {
      this.current = cloneEvaluated(target)
      for (const l of smoothedLights) l.currentIntensity = l.intensity
    }

    return {
      ...this.current,
      localLights: smoothedLights,
      settled,
    }
  }
}

function cloneEvaluated(e: EvaluatedStoryLighting): EvaluatedStoryLighting {
  return {
    ...e,
    sunDirection: e.sunDirection.clone(),
    sunColor: e.sunColor.clone(),
    hemisphereSky: e.hemisphereSky.clone(),
    hemisphereGround: e.hemisphereGround.clone(),
    skyHorizon: e.skyHorizon.clone(),
    skyMid: e.skyMid.clone(),
    skyZenith: e.skyZenith.clone(),
    skyGlow: e.skyGlow.clone(),
    fogColor: e.fogColor.clone(),
    sunTint: e.sunTint.clone(),
    localLights: e.localLights.map((l) => ({ ...l, color: l.color.clone() })),
  }
}
