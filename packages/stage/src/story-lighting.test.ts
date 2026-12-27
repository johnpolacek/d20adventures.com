import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import type { AtmosphereSpec } from "./room-lighting"
import { evaluateStoryLighting, inferSetTimeOfDay, lightFlicker, phaseAt, StoryLightingController } from "./story-lighting"

function makeDayAtmosphere(): AtmosphereSpec {
  return {
    sun: {
      direction: [-0.8, 0.55, 0.32],
      color: "#ffdcb0",
      intensity: 5.2,
      target: [0, 0, 0],
      distance: 260,
      shadow: { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 400 },
    },
    hemisphere: { sky: "#b8d4ee", ground: "#6d5944", intensity: 0.7 },
    sky: { horizon: "#c4daf0", mid: "#6c9ed6", zenith: "#2a64ae", gain: 1, clouds: 1, stars: 0, moon: 0 },
    fog: { density: 0.008, start: 10 },
    lights: [],
    environment: 0.35,
    exposure: 1.0,
    grade: "warm",
    wind: 0.8,
  }
}

function makeNightAtmosphere(): AtmosphereSpec {
  return {
    sun: {
      direction: [0.05, 0.75, -0.65],
      color: "#a7bfe0",
      intensity: 1.8,
      target: [0, 0, 0],
      distance: 260,
      shadow: { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 400 },
    },
    hemisphere: { sky: "#2f4362", ground: "#181d26", intensity: 0.35 },
    sky: { horizon: "#182940", mid: "#101e34", zenith: "#081020", gain: 0.42, clouds: 0.4, stars: 0.7, moon: 2.6 },
    fog: { density: 0.015, color: "#0b1422", start: 6 },
    glow: "#8aa8ce",
    lights: [],
    environment: 0.25,
    exposure: 1.0,
    grade: "neutral",
    wind: 0.6,
  }
}

function makeUndergroundAtmosphere(): AtmosphereSpec {
  return {
    sun: {
      direction: [0.2, 1, 0.1],
      color: "#202428",
      intensity: 0,
      target: [0, 0, 0],
      distance: 260,
      shadow: { left: -20, right: 20, top: 20, bottom: -20, near: 5, far: 100 },
    },
    hemisphere: { sky: "#2a2e38", ground: "#181412", intensity: 0.55 },
    sky: { horizon: "#101216", mid: "#0c0e12", zenith: "#080a0e", gain: 0.1, clouds: 0, stars: 0, moon: 0 },
    fog: { density: 0.012, color: "#0d0f14", start: 4 },
    lights: [],
    environment: 0.18,
    exposure: 1.0,
    grade: "neutral",
    wind: 0,
  }
}

test("inferSetTimeOfDay classifies daytime, night, dawn, dusk, and underground sets accurately", () => {
  assert.deepEqual(inferSetTimeOfDay(makeDayAtmosphere()), { skyLit: true, baseHour: 13.5, phase: "day" })
  assert.deepEqual(inferSetTimeOfDay(makeNightAtmosphere()), { skyLit: true, baseHour: 22.5, phase: "night" })
  assert.deepEqual(inferSetTimeOfDay(makeUndergroundAtmosphere()), { skyLit: false, baseHour: 12, phase: "underground" })

  const dawn = makeDayAtmosphere()
  dawn.sun.direction = [0.62, 0.24, 0.74]
  assert.equal(inferSetTimeOfDay(dawn).phase, "dawn")

  const dusk = makeDayAtmosphere()
  dusk.sun.direction = [-0.75, 0.12, 0.65]
  dusk.sky.stars = 0.2
  assert.equal(inferSetTimeOfDay(dusk).phase, "dusk")
})

test("evaluateStoryLighting is exact identity at clock=0 with no active story light sources", () => {
  const day = makeDayAtmosphere()
  const out = evaluateStoryLighting(day, { clockSeconds: 0, sources: [] })
  assert.equal(out.isIdentity, true)
  assert.equal(out.sunIntensity, day.sun.intensity)
  assert.equal(out.hemisphereIntensity, day.hemisphere.intensity)
  assert.equal(out.skyGain, day.sky.gain)
  assert.equal(out.skyStars, 0)
  assert.equal(out.skyMoon, 0)
  assert.equal(out.exposureScale, 1)
  assert.equal(out.localLights.length, 0)
})

test("advancing adventure.clock shifts a daytime set through dusk into moonlit night, and a night set into dawn/day", () => {
  const day = makeDayAtmosphere()
  // +6 hours from 13.5 -> 19.5 (dusk)
  const dusk = evaluateStoryLighting(day, { clockSeconds: 6 * 3600 })
  assert.equal(dusk.phase, "dusk")
  assert.ok(dusk.sunIntensity < day.sun.intensity, "sun dims at dusk")
  assert.ok(dusk.sunDirection.y < 0.35, "sun lowers near horizon at dusk")
  assert.ok(dusk.skyStars > 0, "stars begin appearing at dusk")

  // +9 hours from 13.5 -> 22.5 (night)
  const night = evaluateStoryLighting(day, { clockSeconds: 9 * 3600 })
  assert.equal(night.phase, "night")
  assert.ok(night.sunIntensity < dusk.sunIntensity, "night is dimmer than dusk")
  assert.ok(night.skyStars > 0.5, "stars shine at night")
  assert.ok(night.skyMoon > 1.5, "moon appears at night")
  assert.ok(night.warmth < 0.1, "night shifts to cool/neutral grade")

  // Night set after an 8-hour Long Rest -> 6.5 (dawn)
  const nightSet = makeNightAtmosphere()
  const dawn = evaluateStoryLighting(nightSet, { clockSeconds: 8 * 3600 })
  assert.equal(dawn.phase, "dawn")
  assert.ok(dawn.sunIntensity > nightSet.sun.intensity, "dawn brightens a night set")
  assert.equal(dawn.skyStars, 0)
  assert.equal(dawn.skyMoon, 0)
  // A cool morning, not another dusk: blue shade and mist, with a gold sun.
  assert.ok(dawn.warmth > night.warmth && dawn.warmth < 0.8)
  assert.ok(dawn.hemisphereSky.b > dawn.hemisphereSky.r, "the shade is blue")
  assert.ok(dawn.fogColor.b > dawn.fogColor.r, "the mist is cool")
  assert.ok(dawn.sunColor.r > dawn.sunColor.b, "the sun is gold")
})

test("a fixed hour preserves the authored light after a rest and still accepts story sources and preview hours", () => {
  const morning = { ...makeDayAtmosphere(), fixedHour: 8 }
  const elapsed = { clockSeconds: 9 * 3600 }
  const afterRest = evaluateStoryLighting(morning, elapsed)
  assert.deepEqual(afterRest, evaluateStoryLighting(morning, null))
  assert.equal(afterRest.hour, 8)
  assert.equal(afterRest.phase, "day")
  const torch = evaluateStoryLighting(morning, {
    ...elapsed,
    sources: [{ id: "torch", kind: "torch", castId: "hero", brightMeters: 6, dimMeters: 12 }],
  })
  assert.equal(torch.hour, 8)
  assert.equal(torch.localLights[0].kind, "torch")
  assert.equal(evaluateStoryLighting(morning, { ...elapsed, hourOfDay: 23 }).phase, "night")
})

test("underground sets ignore clock time-of-day shifts but respond to torches, Light, Daylight, and Darkness", () => {
  const catacombs = makeUndergroundAtmosphere()

  const later = evaluateStoryLighting(catacombs, { clockSeconds: 10 * 3600 })
  assert.equal(later.isIdentity, true)
  assert.equal(later.sunIntensity, 0)

  // Lit torch in catacombs adds a warm local light and subtle warm ambient bounce
  const withTorch = evaluateStoryLighting(catacombs, {
    clockSeconds: 600,
    sources: [{ id: "light:hero:torch", kind: "torch", castId: "hero", brightMeters: 6.1, dimMeters: 12.2 }],
  })
  assert.equal(withTorch.localLights.length, 1)
  assert.equal(withTorch.localLights[0].kind, "torch")
  assert.ok(withTorch.localLights[0].intensity > 12)
  assert.ok(withTorch.hemisphereIntensity > catacombs.hemisphere.intensity, "torch adds warm indirect bounce")

  // Daylight spell floods the underground scene with bright sunlight
  const withDaylight = evaluateStoryLighting(catacombs, {
    clockSeconds: 600,
    sources: [{ id: "spell:daylight:cleric", kind: "daylight", castId: "cleric", brightMeters: 18.3, dimMeters: 36.6, sunlight: true, spellLevel: 3 }],
  })
  assert.equal(withDaylight.daylightActive, true)
  assert.ok(withDaylight.hemisphereIntensity > withTorch.hemisphereIntensity, "Daylight floods ambient more than a torch")
  assert.ok(withDaylight.exposureScale > 1.05)

  // Magical Darkness (level 2) suppresses mundane torch and cantrip Light, but Daylight (level 3) overcomes Darkness (level 2)
  const withDarkness = evaluateStoryLighting(catacombs, {
    sources: [
      { id: "light:hero:torch", kind: "torch", castId: "hero", brightMeters: 6.1, dimMeters: 12.2 },
      { id: "spell:light:mage", kind: "light-spell", castId: "mage", brightMeters: 6.1, dimMeters: 12.2, spellLevel: 0 },
      { id: "spell:darkness:warlock", kind: "darkness", castId: "warlock", brightMeters: 0, dimMeters: 4.5, spellLevel: 2 },
    ],
  })
  assert.equal(withDarkness.darknessActive, true)
  assert.equal(withDarkness.localLights.length, 0, "level 2 Darkness suppresses torch and cantrip Light")
  assert.ok(withDarkness.hemisphereIntensity < catacombs.hemisphere.intensity)
  assert.ok(withDarkness.exposureScale < 0.8)

  const daylightBeatsDarkness = evaluateStoryLighting(catacombs, {
    sources: [
      { id: "spell:darkness:warlock", kind: "darkness", castId: "warlock", brightMeters: 0, dimMeters: 4.5, spellLevel: 2 },
      { id: "spell:daylight:cleric", kind: "daylight", castId: "cleric", brightMeters: 18.3, dimMeters: 36.6, sunlight: true, spellLevel: 3 },
    ],
  })
  assert.equal(daylightBeatsDarkness.darknessActive, false)
  assert.equal(daylightBeatsDarkness.daylightActive, true)
  assert.equal(daylightBeatsDarkness.localLights.length, 1)
})

test("StoryLightingController eases smoothly with motion on and snaps immediately with motion off", () => {
  const day = makeDayAtmosphere()
  const ctrl = new StoryLightingController()

  const baseline = evaluateStoryLighting(day, { clockSeconds: 0 })
  const initial = ctrl.step(baseline, 0, true)
  assert.equal(initial.settled, true)
  assert.equal(initial.sunIntensity, 5.2)

  // Transition to night + lit torch with motion on
  const nightTorch = evaluateStoryLighting(day, {
    clockSeconds: 9 * 3600,
    sources: [{ id: "t1", kind: "torch", castId: "hero", brightMeters: 6.1, dimMeters: 12.2 }],
  })
  const mid = ctrl.step(nightTorch, 0.1, true)
  assert.equal(mid.settled, false)
  assert.ok(mid.sunIntensity < 5.2 && mid.sunIntensity > nightTorch.sunIntensity, "sun eases halfway instead of snapping")
  assert.equal(mid.localLights.length, 1)
  assert.ok(mid.localLights[0].currentIntensity > 0 && mid.localLights[0].currentIntensity < nightTorch.localLights[0].intensity)

  // With motion off, snaps immediately and settles
  const snapped = ctrl.step(nightTorch, 0, false)
  assert.equal(snapped.settled, true)
  assert.equal(snapped.sunIntensity, nightTorch.sunIntensity)
  assert.equal(snapped.localLights[0].currentIntensity, nightTorch.localLights[0].intensity)

  // Flicker stays within safe positive bounds
  for (let t = 0; t < 10; t += 0.37) {
    const f = lightFlicker("torch", t, 1.2, 0.095)
    assert.ok(f >= 0.65 && f <= 1.15)
  }
})

test("a rest's hours go by on the clock, from night through dawn, and take in a few minutes more", () => {
  const night = makeNightAtmosphere()
  const ctrl = new StoryLightingController()
  const hours = 3600
  // The first clock is simply shown.
  assert.equal(ctrl.clock(0, 7, 1 / 60, true), 0)
  const phases = new Set<string>()
  let last = 0
  for (let step = 0; step < 65; step++) {
    // Asked again without its seconds, as when a torch is lit on the way, it keeps on.
    const now = ctrl.clock(10 * hours, step < 30 ? 7 : undefined, 0.1, true)
    assert.ok(now >= last && now <= 10 * hours, "the clock only runs forward")
    assert.ok(now - last < hours, "no hour is jumped")
    last = now
    phases.add(phaseAt(night, now))
  }
  assert.deepEqual([...phases], ["night", "dawn", "day"])
  assert.equal(ctrl.passing, true)
  // A minute added before it ends joins it, and then it is over.
  const joined = ctrl.clock(10 * hours + 60, undefined, 0.01, true)
  assert.ok(joined >= last && joined < 10 * hours + 60)
  for (let i = 0; i < 20; i++) ctrl.clock(10 * hours + 60, undefined, 0.1, true)
  assert.equal(ctrl.passing, false)
  assert.equal(ctrl.clock(10 * hours + 60, undefined, 0.1, true), 10 * hours + 60)
})

test("the clock is shown at once on a step back, without its seconds, and with motion off", () => {
  const ctrl = new StoryLightingController()
  ctrl.clock(30_000, undefined, 0.016, true)
  assert.equal(ctrl.clock(1_000, 7, 0.016, true), 1_000)
  assert.equal(ctrl.clock(30_000, undefined, 0.016, true), 30_000)
  assert.equal(ctrl.clock(60_000, 7, 0.016, false), 60_000)
  assert.equal(ctrl.passing, false)
})

test("phaseAt reads a set's hour, and a set that keeps its own hour or has no sky stays as it is", () => {
  const night = makeNightAtmosphere()
  assert.equal(phaseAt(night, 0), "night")
  assert.equal(phaseAt(night, 8 * 3600), "dawn")
  assert.equal(phaseAt({ ...night, fixedHour: 8 }, 8 * 3600), "day")
  assert.equal(phaseAt(makeUndergroundAtmosphere(), 8 * 3600), "underground")
})

test("Stage.setStoryLighting drives sun, sky, fog, exposure without compounding, and tracks cast torch position", async () => {
  const { createShared } = await import("./materials/atmosphere")
  const { skyMaterial } = await import("./sky")
  const { Stage } = await import("./stage")

  const A = makeDayAtmosphere()
  const shared = createShared()
  const sun = new THREE.DirectionalLight(A.sun.color, A.sun.intensity)
  sun.position.set(...A.sun.direction).normalize().multiplyScalar(A.sun.distance)
  const hemisphere = new THREE.HemisphereLight(A.hemisphere.sky, A.hemisphere.ground, A.hemisphere.intensity)
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(100, 8, 4),
    skyMaterial(shared, {
      horizon: new THREE.Color(A.sky.horizon),
      mid: new THREE.Color(A.sky.mid),
      zenith: new THREE.Color(A.sky.zenith),
    })
  )
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(new THREE.Color(A.sky.horizon), A.fog.density)
  scene.environmentIntensity = A.environment
  const storyLights = [new THREE.PointLight("#ffaa55", 0, 12, 1.6), new THREE.PointLight("#ffaa55", 0, 12, 1.6)]
  let shadowInvalidations = 0
  const cast = [{ id: "hero", x: 2, y: 0, z: -3, ry: 0, height: 1.75 }]

  const fakeStage = Object.assign(Object.create(Stage.prototype), {
    set: { atmosphere: A, rooms: [] },
    painted: null,
    motion: false,
    sun,
    hemisphere,
    sky,
    scene,
    shared,
    storyLights,
    cast,
    standees: { offstage: new Set<string>() },
    cam: { tripod: null },
    controls: null,
    renderer: { toneMappingExposure: 1.1 },
    pipeline: { paint: { warmth: 1 } },
    shadowCache: { invalidate: () => void shadowInvalidations++ },
    lastRoomSample: {
      room: null,
      outdoors: 1,
      lightScale: 1,
      hemisphereIntensity: A.hemisphere.intensity,
      environmentIntensity: A.environment,
      fillIntensity: null,
      exposure: A.exposure,
      lights: [],
      spots: undefined,
    },
    storyLightingCtrl: new StoryLightingController(),
    storyState: null,
    storyLightingActive: false,
    storyExposureScale: 1,
    storySkyDaylight: null,
    lastStorySunDir: new THREE.Vector3(...A.sun.direction).normalize(),
  }) as unknown as {
    setStoryLighting: (s: Parameters<InstanceType<typeof Stage>["setStoryLighting"]>[0]) => void
    unstoryExposure: () => void
    updateStoryLighting: (dt: number) => void
    renderer: { toneMappingExposure: number }
    storyLightingActive: boolean
  }

  // Night (+9h) with carried torch on hero
  fakeStage.setStoryLighting({
    clockSeconds: 9 * 3600,
    sources: [{ id: "light:hero:torch", kind: "torch", castId: "hero", brightMeters: 6.1, dimMeters: 12.2 }],
  })
  fakeStage.unstoryExposure()
  fakeStage.updateStoryLighting(0.016)

  assert.equal(shadowInvalidations, 1, "sun direction shift invalidates shadow cache once")
  assert.ok(sun.intensity < A.sun.intensity, "sun dims at night")
  const skyU = (sky.material as THREE.ShaderMaterial).uniforms
  assert.ok(skyU.uStars.value > 0.5, "stars turn on at night")
  assert.ok(skyU.uMoon.value > 0, "moon turns on at night")
  assert.ok(storyLights[0].intensity > 10, "torch point light turns on")
  assert.ok(Math.abs(storyLights[0].position.x - 2) < 0.4 && Math.abs(storyLights[0].position.z - -2.72) < 0.4, "torch tracks hero")

  // Moving the hero moves the torch light without invalidating shadows again
  cast[0].x = 7.5
  cast[0].z = 4.0
  fakeStage.unstoryExposure()
  fakeStage.updateStoryLighting(0.016)
  assert.equal(shadowInvalidations, 1, "steady sun direction does not re-invalidate shadow cache")
  assert.ok(Math.abs(storyLights[0].position.x - 7.5) < 0.4 && Math.abs(storyLights[0].position.z - 4.28) < 0.4, "torch follows hero live")

  // Magical Darkness scales exposure without compounding frame over frame
  fakeStage.setStoryLighting({
    clockSeconds: 9 * 3600,
    sources: [{ id: "spell:darkness:npc", kind: "darkness", brightMeters: 0, dimMeters: 4.5, spellLevel: 2 }],
  })
  fakeStage.unstoryExposure()
  fakeStage.updateStoryLighting(0.016)
  const darkExp1 = fakeStage.renderer.toneMappingExposure
  fakeStage.unstoryExposure()
  fakeStage.updateStoryLighting(0.016)
  const darkExp2 = fakeStage.renderer.toneMappingExposure
  assert.ok(darkExp1 < 1.0, "Darkness lowers exposure")
  assert.ok(Math.abs(darkExp1 - darkExp2) < 1e-6, "exposure scale never compounds across frames")

  // Clearing story lighting restores baseline exposure and idles cleanly
  fakeStage.setStoryLighting(null)
  fakeStage.unstoryExposure()
  fakeStage.updateStoryLighting(0.016)
  assert.ok(Math.abs(fakeStage.renderer.toneMappingExposure - 1.1) < 1e-6, "baseline exposure restored")
  assert.equal(storyLights[0].intensity, 0)
  assert.equal(fakeStage.storyLightingActive, false)

  sky.geometry.dispose()
  ;(sky.material as THREE.Material).dispose()
})
