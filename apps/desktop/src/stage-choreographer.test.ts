import assert from "node:assert/strict"
import type { FeatureBeat } from "@d20/gm-core/story/beats"
import { gestureNames, postureNames } from "@d20/stage/figures/body-language"
import { EFFECT_KINDS as storyKinds, GESTURES, POSTURES, SOUNDS } from "@d20/gm-core/story/beats"
import { EFFECT_KINDS as stageKinds, SOUND_CUES } from "@d20/stage/effects"
import { stageEffects } from "./stage-effects"
import { storyMoments } from "./moments"
import { test } from "node:test"
import {
  joinedWay,
  moveTrails,
  pointReached,
  PACE,
  StageChoreographer,
  type ChoreographerCallbacks,
  type ChoreographerStage,
  type ChoreographyParagraph,
  type ChoreographySnapshot,
} from "./stage-choreographer"

function mockStage() {
  const listeners = new Set<(shot: string | null) => void>()
  const onStage = new Set<string>(["branka", "owlbear"])
  const down = new Set<string>()
  const low = new Set<string>()
  const shotsCalled: { which: unknown; opts?: unknown }[] = []
  const placed: { id: string; at: unknown }[] = []
  const faced: { id: string; to: unknown }[] = []
  const looked: { id: string; to: unknown }[] = []
  const moved: { id: string; to: [number, number] }[] = []
  const sounds: { cue: string; actor?: string }[] = []
  const effects: { kind: string; from: string; to?: unknown; element?: string }[] = []
  let clearedEffects = 0
  const turnRings: (string | null)[] = []
  const weapons: { id: string; weapon: string | null }[] = []
  let activeShot: string | null = null
  // A boat whose hull ends at x = 2. The bank goes by when `arrive` is called.
  const drifts: { to: unknown; opts?: { instant?: boolean; ride?: readonly string[] } }[] = []
  let arrive: (() => void) | null = null

  const cast = [
    { id: "branka", name: "Branka", x: 0, y: 0, z: 0, ry: 0, height: 1.4 },
    { id: "owlbear", name: "Owlbear", x: 4, y: 0, z: 4, ry: 0, height: 2.5, voice: "owlbear" },
  ]

  const stage: ChoreographerStage = {
    get activeShot() {
      return activeShot
    },
    cast: cast as never,
    loops: new Map() as never,
    set: { marks: { crate: { at: [5.2, -1.3] }, trees: { at: [8, 8] }, clearing: { at: [2, 2] } } } as never,
    staging: {
      shot: "opening",
      cast: [
        { id: "branka", at: [0, 0], facing: 0 },
        { id: "owlbear", at: [4, 4], facing: 0, voice: "owlbear" },
      ],
      shots: {},
    } as never,
    shots: { opening: { position: [0, 2, 6], target: [0, 1, 0], fov: 45, label: "Opening" } } as never,
    castAt: (id) => cast.find((c) => c.id === id) as never,
    circleOn: () => {},
    bodyCue: () => {},
    smile: () => {},
    setStaffLights: () => {},
    clearEffects: () => {
      clearedEffects++
    },
    effect: async (kind, from, to, element) => {
      effects.push({ kind, from, to, element })
    },
    faceCast: (id, to) => {
      faced.push({ id, to })
    },
    lookCast: (id, to) => {
      looked.push({ id, to })
    },
    sameRoom: () => true,
    isDown: (id) => down.has(id),
    isLow: (id) => low.has(id),
    isOnStage: (id) => onStage.has(id),
    keepObject: () => {},
    guard: () => {},
    moveCast: async (id, to) => {
      moved.push({ id, to: to as [number, number] })
      const c = cast.find((m) => m.id === id)
      if (c && Array.isArray(to)) {
        c.x = to[0]
        c.z = to[1]
      }
    },
    onShotChange: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    placeCast: (id, at) => {
      placed.push({ id, at })
      const c = cast.find((m) => m.id === id)
      if (c && Array.isArray(at)) {
        c.x = at[0]
        c.z = at[1]
      }
    },
    point: (p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : { x: 8, z: 8 }) as never,
    prop: async () => {},
    handTo: () => {},
    reach: () => ({ blocked: false, short: false, distance: 10, x: 10, z: 10 }) as never,
    readyWeapon: (id, weapon) => {
      weapons.push({ id, weapon })
      return true
    },
    route: (_id, to) => [{ x: to.x, z: to.z }] as never,
    sees: () => true,
    setDown: (id, v) => {
      if (v) down.add(id)
      else down.delete(id)
    },
    setLow: (id, v) => {
      if (v) low.add(id)
      else low.delete(id)
    },
    setOnStage: (id, v) => {
      if (v) onStage.add(id)
      else onStage.delete(id)
    },
    setTurn: (id) => {
      turnRings.push(id)
    },
    overlook: () => null,
    get drifting() {
      return arrive !== null
    },
    isAshore: (x) => x < 2,
    setDrift: (to, opts) => {
      const was = drifts.at(-1)?.to as { x: number; z: number } | undefined
      drifts.push({ to, opts })
      for (const c of cast) if (opts?.ride?.includes(c.id)) [c.x, c.z] = [c.x + to.x - (was?.x ?? 0), c.z + to.z - (was?.z ?? 0)]
      if (opts?.instant) return Promise.resolve()
      return new Promise((done) => {
        arrive = () => {
          arrive = null
          done()
        }
      })
    },
    shot: (which, opts) => {
      shotsCalled.push({ which, opts })
      const next = typeof which === "string" ? which : null
      if (activeShot !== next) {
        activeShot = next
        for (const fn of listeners) fn(next)
      }
      return true
    },
    shotSettled: () => Promise.resolve(),
    steered: false,
    react: () => {},
    sound: (cue, actor) => {
      sounds.push({ cue, actor })
    },
  }

  return { stage, drifts, arrive: () => arrive?.(), shotsCalled, placed, faced, looked, moved, sounds, effects, getClearedEffects: () => clearedEffects, turnRings, weapons, onStage, down, listeners }
}

function baseSnapshot(overrides: Partial<ChoreographySnapshot> = {}): ChoreographySnapshot {
  return {
    turnId: "t1",
    shown: { adventureId: "adv-1", encounterId: "enc-1", characters: [] },
    isSameTurnAsShown: true,
    priorCharacters: undefined,
    reading: true,
    paragraph: 0,
    started: true,
    heard: Number.POSITIVE_INFINITY,
    holding: false,
    actorId: "branka",
    actorCastId: "branka",
    ringedCastId: "branka",
    openingAt: -1,
    heroes: ["branka"],
    text: ["Branka steps forward."],
    paragraphs: [{ text: "Branka steps forward.", beats: [] }],
    beatsView: { subject: "branka" },
    lead: undefined,
    plan: null,
    spots: new Map(),
    cues: [],
    arriving: undefined,
    exits: new Map(),
    departing: undefined,
    walks: [],
    staged: new Map(),
    sounded: new Map(),
    readied: "",
    guarding: "",
    inHand: "",
    castOf: (id) => id,
    ...overrides,
  }
}

test("CameraPhase transitions cleanly through unframed -> preview -> establish_hold -> paragraph -> actor -> manual", async () => {
  const { stage, shotsCalled } = mockStage()
  const activeShots: (string | null)[] = []
  const callbacks: ChoreographerCallbacks = {
    onProwlingChange: () => {},
    onHandedOver: () => {},
    onActiveShotChange: (s) => activeShots.push(s),
    onError: () => {},
  }
  const c = new StageChoreographer(stage, callbacks, { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } })
  const phase = () => c.camera.phase
  try {
    assert.equal(phase(), "unframed")
    // Initial opening shot triggered onActiveShotChange immediately.
    assert.deepEqual(activeShots, ["opening"])

    // Preview while waiting for narrator/tour.
    c.sync(baseSnapshot({ started: false, openingAt: 0 }))
    assert.equal(phase(), "preview")

    // Live start on opening paragraph enters establish_hold.
    c.sync(baseSnapshot({ started: true, openingAt: 0 }))
    assert.equal(phase(), "establish_hold")

    // Re-syncing during establish_hold does not cut it short.
    c.sync(baseSnapshot({ started: true, openingAt: 0 }))
    assert.equal(phase(), "establish_hold")

    // Once hold elapses, transitions into paragraph phase.
    await new Promise((r) => setTimeout(r, 35))
    assert.equal(phase(), "paragraph")

    // Repeat sync on same paragraph deduplicates shots.
    const countBefore = shotsCalled.length
    c.sync(baseSnapshot({ started: true, openingAt: 0 }))
    assert.equal(shotsCalled.length, countBefore)

    // Clearing replay shot allows the paragraph shot to fire again.
    c.clearReplayShot()
    c.sync(baseSnapshot({ started: true, openingAt: 0 }))
    assert.equal(shotsCalled.length, countBefore + 1)

    // Leaving reading enters actor close-up phase.
    c.sync(baseSnapshot({ reading: false, actorId: "branka", actorCastId: "branka" }))
    assert.deepEqual(c.camera, { phase: "actor", actorId: "branka" })

    // Manual focus: first click focuses and returns true; second click returns false (open sheet).
    assert.equal(c.focusCharacter("owlbear", "owlbear"), true)
    assert.deepEqual(c.camera, { phase: "manual", targetId: "owlbear" })
    assert.equal(c.focusCharacter("owlbear", "owlbear"), false)

    // Manual named shot emits activeShot update via subscription without polling.
    c.selectShot("opening")
    assert.deepEqual(c.camera, { phase: "manual", targetId: null })
    assert.equal(activeShots[activeShots.length - 1], "opening")
  } finally {
    c.dispose()
  }
})

test("per-cast AbortController cancels prowling entrance and fall timers on step-back or dispose", async () => {
  const { stage, down, moved } = mockStage()
  const prowlEvents: [string, boolean][] = []
  const c = new StageChoreographer(
    stage,
    {
      onProwlingChange: (k, v) => prowlEvents.push([k, v]),
      onHandedOver: () => {},
      onActiveShotChange: () => {},
      onError: () => {},
    },
    { timers: { establishMs: 20, revealMs: 25, fallMs: 25, fxSettleMs: 10 } }
  )

  const prowlCue = { cast: "owlbear", from: "trees" as const, when: "", speed: 0.5, sneak: false, here: false, at: 1, s: 0 }
  // Reach paragraph 1 -> owlbear starts prowling entrance (entering state).
  c.sync(baseSnapshot({ paragraph: 1, cues: [prowlCue] }))
  assert.equal(c.actorState("owlbear").kind, "entering")
  assert.deepEqual(prowlEvents, [["owlbear:1", true]])

  // Step back to paragraph 0 before reveal delay completes -> aborts entrance cleanly and clears prowling.
  c.sync(baseSnapshot({ paragraph: 0, cues: [prowlCue] }))
  assert.equal(c.actorState("owlbear").kind, "idle")
  assert.deepEqual(prowlEvents, [
    ["owlbear:1", true],
    ["owlbear:1", false],
  ])
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(moved.length, 0)

  // Start a fall timer on paragraph 1, then dispose before it fires -> timer is cancelled and cast stays up.
  const exits = new Map([["owlbear", { run: false, speed: 2.4, at: 1, s: 0 }]])
  c.sync(baseSnapshot({ paragraph: 1, exits }))
  assert.equal(c.actorState("owlbear").kind, "falling")
  c.dispose()
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(down.has("owlbear"), false)
})

test("dispose unsubscribes onShotChange and stops late callbacks", () => {
  const { stage, listeners } = mockStage()
  const seen: (string | null)[] = []
  const c = new StageChoreographer(stage, {
    onProwlingChange: () => {},
    onHandedOver: () => {},
    onActiveShotChange: (s) => seen.push(s),
    onError: () => {},
  })
  assert.equal(listeners.size, 1)
  c.dispose()
  assert.equal(listeners.size, 0)
  stage.shot("opening")
  assert.deepEqual(seen, ["opening"])
})

test("a focus moment pulls the camera to one shot once, out of a player's own orbit, and the player may look around after", () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} }, { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } })
  try {
    c.sync(baseSnapshot({ reading: false }))
    assert.deepEqual(c.camera, { phase: "actor", actorId: "branka" })
    c.focusCharacter("branka", "branka")
    assert.equal(c.camera.phase, "manual")
    const focus = { key: "t1:owlbear", aim: { subject: "owlbear" } }
    const before = shotsCalled.length
    c.sync(baseSnapshot({ reading: false, focus }))
    assert.deepEqual([(c.camera as { phase: string }).phase, (c.camera as { focusKey?: string }).focusKey], ["focus", "t1:owlbear"])
    assert.equal(shotsCalled.length, before + 1)
    assert.deepEqual((shotsCalled.at(-1)?.which as { subject?: string }).subject, "owlbear")
    // The same moment frames once: the player's own look afterwards is kept.
    c.focusCharacter("branka", "branka")
    c.sync(baseSnapshot({ reading: false, focus }))
    assert.equal((c.camera as { phase: string }).phase, "manual")
    // A new focus target pulls the camera again.
    c.sync(baseSnapshot({ reading: false, focus: { key: "t1:clearing", aim: { place: "clearing" } } }))
    assert.deepEqual([(c.camera as { phase: string }).phase, (c.camera as { focusKey?: string }).focusKey], ["focus", "t1:clearing"])
  } finally {
    c.dispose()
  }
})

test("someone coming on with a shot of their own is seen before a focus moment, which comes on the next paragraph", () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} }, { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } })
  try {
    const focus = { key: "t1:barok", aim: { subject: "barok" } }
    const onBarok = () => shotsCalled.filter((s) => (s.which as { subject?: string })?.subject === "barok").length
    const arriving = { cast: "watch-sergeant", from: [0, 0], shot: "gate", at: 0, s: 0 } as unknown as ChoreographySnapshot["arriving"]
    const paragraphs = [{ text: "Whistles shrill.", beats: [] }, { text: "Cudgels close in.", beats: [] }]
    c.sync(baseSnapshot({ paragraphs, focus, arriving }))
    assert.notEqual(c.camera.phase, "focus")
    assert.equal(onBarok(), 0)
    c.sync(baseSnapshot({ paragraphs, focus, paragraph: 1 }))
    assert.equal(c.camera.phase, "focus")
    assert.equal(onBarok(), 1)
  } finally {
    c.dispose()
  }
})

test("a focus moment's shot is held while the narrator's progress syncs the same paragraph", async () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} }, { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10, focusMs: 30 } })
  try {
    const focus = { key: "t1:owlbear", aim: { subject: "owlbear" } }
    c.sync(baseSnapshot({ heard: 0 }))
    c.sync(baseSnapshot({ heard: 0, focus }))
    assert.equal(c.camera.phase, "focus")
    const before = shotsCalled.length
    // The narrator reaches the next sentence: the focus shot keeps its move.
    c.sync(baseSnapshot({ heard: 1, focus }))
    assert.equal(c.camera.phase, "focus")
    assert.equal(shotsCalled.length, before)
    // Once the hold has passed, the paragraph frames again.
    await new Promise((r) => setTimeout(r, 40))
    c.sync(baseSnapshot({ heard: 2, focus }))
    assert.equal(c.camera.phase, "paragraph")
  } finally {
    c.dispose()
  }
})

test("an entrance cut off mid-walk clears its prowling", async () => {
  const { stage } = mockStage()
  stage.moveCast = () => new Promise(() => {})
  const prowlEvents: [string, boolean][] = []
  const c = new StageChoreographer(stage, { onProwlingChange: (k, v) => prowlEvents.push([k, v]), onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} }, { timers: { establishMs: 20, revealMs: 5, fallMs: 10, fxSettleMs: 10 } })
  const prowlCue = { cast: "owlbear", from: "trees" as const, when: "", speed: 0.5, sneak: false, here: false, at: 1, s: 0 }
  c.sync(baseSnapshot({ paragraph: 1, cues: [prowlCue] }))
  assert.deepEqual(prowlEvents, [["owlbear:1", true]])
  // The reveal passes and the walk starts, then the owlbear falls before it arrives.
  await new Promise((r) => setTimeout(r, 15))
  c.sync(baseSnapshot({ paragraph: 1, cues: [prowlCue], exits: new Map([["owlbear", { run: false, speed: 2.4, at: 1, s: 0 }]]) }))
  assert.equal(c.actorState("owlbear").kind, "falling")
  assert.deepEqual(prowlEvents.at(-1), ["owlbear:1", false])
  c.dispose()
})

test("disposing the stage mid-entrance clears its prowling", async () => {
  const { stage } = mockStage()
  stage.moveCast = () => new Promise(() => {})
  const prowlEvents: [string, boolean][] = []
  const c = new StageChoreographer(stage, { onProwlingChange: (k, v) => prowlEvents.push([k, v]), onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} }, { timers: { establishMs: 20, revealMs: 5, fallMs: 10, fxSettleMs: 10 } })
  const prowlCue = { cast: "owlbear", from: "trees" as const, when: "", speed: 0.5, sneak: false, here: false, at: 1, s: 0 }
  c.sync(baseSnapshot({ paragraph: 1, cues: [prowlCue] }))
  await new Promise((r) => setTimeout(r, 15))
  c.dispose()
  assert.deepEqual(prowlEvents.at(-1), ["owlbear:1", false])
})

test("paragraph changes clear in-flight effects, and step-back / replayTurn re-trigger effects and sounds", async () => {
  const { stage, effects, sounds, getClearedEffects } = mockStage()
  const c = new StageChoreographer(
    stage,
    { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} },
    { timers: { establishMs: 20, revealMs: 5, fallMs: 10, fxSettleMs: 10 } }
  )
  const beat0 = { kind: "action" as const, actor: "branka", target: "owlbear", text: "Branka looses a bolt.", effect: { kind: "bolt" as const, element: "fire" as const }, by: { step: "reply" as const, character: "branka" } }
  const beat1 = { kind: "action" as const, actor: "owlbear", target: "branka", text: "The owlbear slashes.", effect: { kind: "slash" as const }, by: { step: "npc" as const, character: "owlbear" } }
  const staged = new Map([
    [0, [{ key: "t1:0:fx", beat: beat0, effect: true, miss: false, s: 0 }]],
    [1, [{ key: "t1:1:fx", beat: beat1, effect: true, miss: false, s: 0 }]],
  ])
  const sounded = new Map([
    [0, [{ key: "t1:0:0:sound", cue: "door-open" as const, actor: "branka", s: 0 }]],
    [1, [{ key: "t1:1:0:sound", cue: "crack" as const, actor: "owlbear", s: 0 }]],
  ])
  const flush = () => new Promise((r) => setTimeout(r, 0))
  try {
    // First sync on p0: plays p0 effect + sound, does not clearEffects before any paragraph was showing.
    c.sync(baseSnapshot({ paragraph: 0, staged, sounded }))
    await flush()
    assert.equal(getClearedEffects(), 0)
    assert.equal(effects.length, 1)
    assert.equal(effects[0].kind, "bolt")
    assert.deepEqual(sounds.map((s) => s.cue), ["door-open"])

    // Advance to p1: clears in-flight effects from p0, then plays p1 effect + sound.
    c.sync(baseSnapshot({ paragraph: 1, staged, sounded }))
    await flush()
    assert.equal(getClearedEffects(), 1)
    assert.equal(effects.length, 2)
    assert.equal(effects[1].kind, "slash")
    assert.deepEqual(sounds.map((s) => s.cue), ["door-open", "crack"])

    // Step back to p0: clears in-flight effects from p1 and replays p0 effect + sound.
    c.sync(baseSnapshot({ paragraph: 0, staged, sounded }))
    await flush()
    assert.equal(getClearedEffects(), 2)
    assert.equal(effects.length, 3)
    assert.equal(effects[2].kind, "bolt")
    assert.deepEqual(sounds.map((s) => s.cue), ["door-open", "crack", "door-open"])

    // Advance to p1 again: p1 also replays because stepping back to p0 cleared >= 0.
    c.sync(baseSnapshot({ paragraph: 1, staged, sounded }))
    await flush()
    assert.equal(getClearedEffects(), 3)
    assert.equal(effects.length, 4)
    assert.equal(effects[3].kind, "slash")

    // replayTurn clears in-flight effects and allows replaying from p0 even after reading ends or from p0 itself.
    c.replayTurn("t1")
    assert.equal(getClearedEffects(), 4)
    c.sync(baseSnapshot({ paragraph: 0, staged, sounded }))
    await flush()
    assert.equal(effects.length, 5)
    assert.equal(effects[4].kind, "bolt")
    assert.equal(sounds.at(-1)?.cue, "door-open")

    // Leaving reading clears in-flight effects.
    c.sync(baseSnapshot({ reading: false, staged, sounded }))
    assert.equal(getClearedEffects(), 5)
  } finally {
    c.dispose()
  }
})

void test("moveTrails binds a reply MoveBeat to the moving paragraph rather than a trailing stillness beat", () => {
  assert.equal(PACE.sneak, 0.5)
  const intro = { step: "intro" as const }
  const reply = { step: "reply" as const, character: "thalbern" }
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: "A sharp crack breaks the hush.",
      beats: [{ kind: "narration", by: intro, text: "A sharp crack breaks the hush." }],
    },
    {
      text: "Thalbern slips off the trail into the ferns.",
      beats: [{ kind: "action", by: reply, actor: "thalbern", pace: "sneak", text: "Thalbern slips off the trail into the ferns." }],
    },
    {
      text: "He holds still with his cloak drawn close, turning his head toward where the branch cracked.",
      beats: [
        { kind: "action", by: reply, actor: "thalbern", text: "He holds still with his cloak drawn close, turning his head toward where the branch cracked." },
        { kind: "move", by: reply, character: "thalbern", path: [{ x: -4, y: 41 }, { x: -15, y: 30 }] },
      ],
    },
  ]
  const trails = moveTrails(paragraphs)
  assert.deepEqual(trails.get("thalbern"), [
    { at: 1, from: { x: -4, y: 41 }, to: { x: -15, y: 30 }, path: [{ x: -4, y: 41 }, { x: -15, y: 30 }], teleport: false, pace: "sneak" },
  ])
})

void test("moveTrails falls back to the first action beat of a reply and isolates consecutive replies", () => {
  const reply = { step: "reply" as const, character: "thalbern" }
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: '"Quiet."',
      beats: [{ kind: "line", by: reply, speaker: "thalbern", text: "Quiet." }],
    },
    {
      text: "Thalbern ducks behind the mossy boulders.",
      beats: [{ kind: "action", by: reply, actor: "thalbern", text: "Thalbern ducks behind the mossy boulders." }],
    },
    {
      text: "He holds his breath and listens.",
      beats: [
        { kind: "action", by: reply, actor: "thalbern", text: "He holds his breath and listens." },
        { kind: "move", by: reply, character: "thalbern", path: [{ x: 0, y: 0 }, { x: 5, y: 0 }] },
      ],
    },
    {
      text: "Thalbern creeps to the fallen log.",
      beats: [{ kind: "action", by: reply, actor: "thalbern", pace: "sneak", text: "Thalbern creeps to the fallen log." }],
    },
    {
      text: "He peers over the bark.",
      beats: [
        { kind: "action", by: reply, actor: "thalbern", text: "He peers over the bark." },
        { kind: "move", by: reply, character: "thalbern", path: [{ x: 5, y: 0 }, { x: 10, y: 0 }] },
      ],
    },
    {
      text: "Thalbern steps back onto the trail.",
      beats: [{ kind: "action", by: reply, actor: "thalbern", text: "Thalbern steps back onto the trail." }],
    },
    {
      text: "He steadies his bow.",
      beats: [
        { kind: "action", by: reply, actor: "thalbern", text: "He steadies his bow." },
        { kind: "move", by: reply, character: "thalbern", path: [{ x: 10, y: 0 }, { x: 15, y: 0 }] },
      ],
    },
  ]
  const trails = moveTrails(paragraphs)
  assert.deepEqual(trails.get("thalbern"), [
    { at: 1, from: { x: 0, y: 0 }, to: { x: 5, y: 0 }, path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], teleport: false },
    { at: 3, from: { x: 5, y: 0 }, to: { x: 10, y: 0 }, path: [{ x: 5, y: 0 }, { x: 10, y: 0 }], teleport: false, pace: "sneak" },
    { at: 5, from: { x: 10, y: 0 }, to: { x: 15, y: 0 }, path: [{ x: 10, y: 0 }, { x: 15, y: 0 }], teleport: false },
  ])
})

void test("syncPositions ignores sub-2cm MoveBeat rounding noise while waiting on narration, then walks cleanly forward", async () => {
  const { stage, faced, moved } = mockStage()
  const c = new StageChoreographer(
    stage,
    { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} },
    { timers: { establishMs: 20, revealMs: 5, fallMs: 10, fxSettleMs: 10 } }
  )
  const flush = () => new Promise((r) => setTimeout(r, 0))
  try {
    // Initial placement at exact staging spot [0.9, 3.6].
    c.sync(
      baseSnapshot({
        reading: false,
        spots: new Map([["branka", { character: "branka", at: [0.9, 3.6] }]]),
      })
    )
    assert.equal(moved.length, 0)
    assert.equal(faced.length, 0)

    // Reply arrives with MoveBeat whose rounded `from` differs by ~0.9mm while narrator is waiting (`heard: -1`).
    c.sync(
      baseSnapshot({
        reading: true,
        paragraph: 1,
        started: false,
        heard: -1,
        spots: new Map([["branka", { character: "branka", at: [0.89916, 3.59969], walked: true }]]),
      })
    )
    await flush()
    assert.equal(moved.length, 0)
    assert.equal(faced.length, 0)

    // Narrator begins speaking (`heard: 0`): actor walks directly toward destination without turning away first.
    c.sync(
      baseSnapshot({
        reading: true,
        paragraph: 1,
        started: true,
        heard: 0,
        spots: new Map([["branka", { character: "branka", at: [0.2, 2.0], walked: true }]]),
      })
    )
    await flush()
    assert.deepEqual(moved, [{ id: "branka", to: [0.2, 2.0] }])
    assert.deepEqual(faced, [{ id: "branka", to: [0.2, 2.0] }])
  } finally {
    c.dispose()
  }
})

void test("syncPositions places cast back on step-back and replayTurn instead of walking them backwards", async () => {
  const { stage, placed, faced, moved } = mockStage()
  const c = new StageChoreographer(
    stage,
    { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} },
    { timers: { establishMs: 20, revealMs: 5, fallMs: 10, fxSettleMs: 10 } }
  )
  const flush = () => new Promise((r) => setTimeout(r, 0))
  try {
    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: true,
        paragraph: 0,
        spots: new Map([["branka", { character: "branka", at: [0.9, 3.6], walked: true }]]),
      })
    )
    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: true,
        paragraph: 1,
        spots: new Map([["branka", { character: "branka", at: [0.2, 2.0], walked: true }]]),
      })
    )
    await flush()
    assert.deepEqual(moved, [{ id: "branka", to: [0.2, 2.0] }])
    assert.deepEqual(faced, [{ id: "branka", to: [0.2, 2.0] }])

    // Step back from paragraph 1 -> 0: should place back at [0.9, 3.6], not walk or turn away.
    const placedBefore = placed.length
    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: true,
        paragraph: 0,
        spots: new Map([["branka", { character: "branka", at: [0.9, 3.6], walked: true }]]),
      })
    )
    await flush()
    assert.equal(moved.length, 1)
    assert.equal(faced.length, 1)
    assert.equal(placed.length, placedBefore + 1)
    assert.deepEqual(placed.at(-1), { id: "branka", at: [0.9, 3.6] })

    // Walk forward again on paragraph 1, finish reading, then replayTurn back to paragraph 0.
    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: true,
        paragraph: 1,
        spots: new Map([["branka", { character: "branka", at: [0.2, 2.0], walked: true }]]),
      })
    )
    await flush()
    assert.equal(moved.length, 2)

    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: false,
        paragraph: 1,
        spots: new Map([["branka", { character: "branka", at: [0.2, 2.0], walked: true }]]),
      })
    )
    c.replayTurn("t1")
    const placedBeforeReplay = placed.length
    c.sync(
      baseSnapshot({
        turnId: "t1",
        reading: true,
        paragraph: 0,
        spots: new Map([["branka", { character: "branka", at: [0.9, 3.6], walked: true }]]),
      })
    )
    await flush()
    assert.equal(moved.length, 2)
    assert.equal(faced.length, 2)
    assert.equal(placed.length, placedBeforeReplay + 1)
    assert.deepEqual(placed.at(-1), { id: "branka", at: [0.9, 3.6] })
  } finally {
    c.dispose()
  }
})

test("Magic Missile plays one cast with each dart aimed at its resolved cast member", async () => {
  const { stage } = mockStage()
  const volleys: (string[] | undefined)[] = []
  stage.effect = async (_, _from, _to, _element, options) => { volleys.push(options?.darts) }
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  const feature: FeatureBeat = {
    kind: "feature", by: { step: "roll" }, character: "branka", name: "Magic Missile", spell: "magic-missile", text: "A cast.",
    harm: ["bear", "bandit", "bear", "bandit"].map((target) => ({ target, kind: "damage", dice: [2], bonus: 1, amount: 3 })),
  }
  const paragraphs = [{ text: feature.text, beats: [feature] }]
  const staged = stageEffects(paragraphs, { _id: "t1", characters: [] }, () => 0)
  assert.equal(staged.get(0)?.[0].beat.target, "bear")
  try {
    const snapshot = baseSnapshot({ paragraph: 0, staged, paragraphs, castOf: (id) => id === "bear" ? "owlbear" : id })
    c.sync(snapshot)
    c.sync(snapshot)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.deepEqual(volleys, [["owlbear", "bandit", "owlbear", "bandit"]])
  } finally {
    c.dispose()
  }
})

test("a resolved spell replaces a reply effect once, framing the mark or falling back to a cast member or self", async () => {
  assert.deepEqual(storyKinds, stageKinds)
  assert.deepEqual(SOUNDS, SOUND_CUES)
  const { stage, effects } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  const feature: FeatureBeat = { kind: "feature", by: { step: "roll", character: "branka" }, character: "branka", name: "Identify", text: "A cast.", spell: "identify", place: "crate" }
  const paragraphs: ChoreographyParagraph[] = [
    { text: "A reply.", beats: [{ kind: "action", actor: "branka", text: "A reply.", by: { step: "reply", character: "branka" }, effect: { kind: "aura" } }] },
    { text: feature.text, beats: [feature] },
    { text: feature.text, beats: [{ ...feature, place: undefined, target: "bear" }] },
    { text: feature.text, beats: [{ ...feature, place: "missing", spell: "detect-magic" }] },
  ]
  const staged = stageEffects(paragraphs, { _id: "t1", characters: [] }, () => 0)
  const sensed = [{ text: feature.text, beats: [{ ...feature, spell: "detect-magic" }] }]
  assert.equal(stageEffects(sensed, undefined, () => 0, new Set(["branka"])).get(0)?.[0].place, "crate")
  assert.equal(stageEffects(sensed, undefined, () => 0, new Set(["other"])).get(0)?.[0].place, undefined)
  assert.ok(!staged.has(0))
  assert.equal(staged.get(1)?.[0].key, "t1:0:fx")
  const castOf = (id?: string) => id === "bear" ? "owlbear" : id
  const moments = storyMoments(paragraphs, {
    castOf, big: () => false, killed: () => [], dropped: () => [], arriving: () => undefined, party: [],
    effects: (i) => (staged.get(i) ?? []).map(({ beat, spell, place, miss }) => ({
      actor: beat.actor, kind: beat.effect!.kind, spell, target: castOf(beat.target), point: place ? stage.set.marks[place]?.at : undefined, miss,
    })),
  })
  assert.deepEqual(moments[1], { kind: "spell", actor: "branka", target: undefined, point: [5.2, -1.3], outcome: "hit" })
  try {
    for (const paragraph of paragraphs.keys()) {
      const snapshot = baseSnapshot({ paragraph, staged, castOf, paragraphs })
      c.sync(snapshot)
      c.sync(snapshot)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    assert.deepEqual(effects.map((e) => [e.kind, e.to, e.element]), [["inspect", [5.2, -1.3], "arcane"], ["inspect", "owlbear", "arcane"], ["sense", undefined, "arcane"]])
  } finally {
    c.dispose()
  }
})

test("a cast member hidden before arrival can leave on the same set", () => {
  const { stage, onStage } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} })
  const exits = new Map([["owlbear", { run: true, speed: 2, at: -1, s: 0 }]])
  c.sync(baseSnapshot({ exits }))
  assert.ok(!onStage.has("owlbear"))
  c.sync(baseSnapshot({ cues: [{ cast: "owlbear", from: "trees", when: "", speed: 1, sneak: false, here: false, at: -1, s: 0 }] }))
  assert.ok(onStage.has("owlbear"))
  c.sync(baseSnapshot({ exits }))
  assert.ok(!onStage.has("owlbear"))
  c.dispose()
})

test("an entrance visits each waypoint before reaching its mark", async () => {
  const { stage, moved } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  try {
    c.sync(baseSnapshot({ cues: [{ cast: "owlbear", from: "trees", via: [[6, 7], [6, 5]], speed: 2.4, sneak: false, here: false, at: 0, s: 0 }] }))
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.deepEqual(moved.map(m => m.to), [[6, 7], [6, 5], [4, 4]])
  } finally {
    c.dispose()
  }
})

test("authored opening pauses on wide shot while reading begins, then slowly transitions and replays cleanly", async () => {
  const { stage, shotsCalled } = mockStage()
  Object.assign(stage.staging as object, {
    shot: "gate",
    opening: { from: "ramparts", to: "gate", hold: 2500, duration: 5500, ease: "glide" },
  })
  Object.assign(stage.shots as object, {
    ramparts: { position: [-54, 70, 22], target: [-4, 4, 40], fov: 62, label: "Ramparts" },
    gate: { position: [4, 2.6, 86], target: [0, 44, 0], fov: 72, label: "The gate" },
  })
  const c = new StageChoreographer(
    stage,
    { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} },
    { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } }
  )
  const phase = () => c.camera.phase
  try {
    // Constructor frames opening.from immediately.
    assert.equal(shotsCalled.length, 1)
    assert.equal(shotsCalled[0].which, "ramparts")
    assert.equal((shotsCalled[0].opts as { instant?: boolean })?.instant, true)

    const openingPlan = { moment: { kind: "establish" as const, party: ["branka"] }, side: 1 as const, variant: 0 }

    // Preview while narrator warms up: stays on ramparts instead of cutting away.
    c.sync(baseSnapshot({ started: false, heard: -1, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(phase(), "preview")
    assert.equal(shotsCalled.at(-1)?.which, "ramparts")
    assert.equal((shotsCalled.at(-1)?.opts as { instant?: boolean })?.instant, true)

    // Narration starts: pauses on ramparts in establish_hold while opening text reads.
    const beforeStart = shotsCalled.length
    c.sync(baseSnapshot({ started: true, heard: 0, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(phase(), "establish_hold")
    assert.equal(shotsCalled.length, beforeStart + 1)
    assert.equal(shotsCalled[beforeStart].which, "ramparts")
    assert.equal((shotsCalled[beforeStart].opts as { instant?: boolean })?.instant, true)

    // Mid-hold sentence ticks do not cut the pause short.
    c.sync(baseSnapshot({ started: true, heard: 1, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(phase(), "establish_hold")
    assert.equal(shotsCalled.length, beforeStart + 1)

    // Once hold elapses, slowly transitions to gate.
    await new Promise((r) => setTimeout(r, 35))
    assert.equal(phase(), "paragraph")
    assert.equal(shotsCalled.length, beforeStart + 2)
    assert.equal(shotsCalled[beforeStart + 1].which, "gate")
    assert.equal((shotsCalled[beforeStart + 1].opts as { instant?: boolean })?.instant, false)
    assert.equal((shotsCalled[beforeStart + 1].opts as { duration?: number })?.duration, 5500)
    assert.equal((shotsCalled[beforeStart + 1].opts as { ease?: string })?.ease, "glide")

    // Further sentence updates on paragraph 0 do not interrupt the transition.
    const duringGlide = shotsCalled.length
    c.sync(baseSnapshot({ started: true, heard: 2, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(shotsCalled.length, duringGlide)

    // Advancing to paragraph 1 frames paragraph 1 normally.
    c.sync(baseSnapshot({ started: true, heard: 0, paragraph: 1, openingAt: 0, plan: null, beatsView: { subject: "owlbear" } }))
    assert.equal(shotsCalled.length, duringGlide + 1)
    assert.equal((shotsCalled.at(-1)?.which as { subject?: string })?.subject, "owlbear")

    // Replay resets back to ramparts, pauses, then transitions to gate again.
    c.replayTurn("t1")
    c.sync(baseSnapshot({ started: false, heard: -1, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(shotsCalled.at(-1)?.which, "ramparts")
    const beforeReplayStart = shotsCalled.length
    c.sync(baseSnapshot({ started: true, heard: 0, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(phase(), "establish_hold")
    assert.equal(shotsCalled[beforeReplayStart].which, "ramparts")
    await new Promise((r) => setTimeout(r, 35))
    assert.equal(phase(), "paragraph")
    assert.equal(shotsCalled[beforeReplayStart + 1].which, "gate")
    assert.equal((shotsCalled[beforeReplayStart + 1].opts as { instant?: boolean })?.instant, false)
  } finally {
    c.dispose()
  }
})

test("the camera holds its ground while a party strolls off together, and goes along with one alone", async () => {
  const walk = (cast: string) => ({ cast, when: "walk in", from: [0, 0] as [number, number], at: 1, s: 0, speed: 0.6, sneak: false })
  for (const [walks, planted] of [[[walk("branka"), walk("owlbear")], true], [[walk("branka")], undefined]] as const) {
    const { stage, shotsCalled } = mockStage()
    const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} }, { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } })
    try {
      const before = shotsCalled.length
      c.sync(baseSnapshot({ heard: 0, openingAt: 0, walks: [...walks] }))
      await new Promise((r) => setTimeout(r, 35))
      const shots = shotsCalled.slice(before)
      assert.equal(shots.length, 2)
      for (const { opts } of shots) assert.equal((opts as { planted?: boolean }).planted || undefined, planted)
    } finally {
      c.dispose()
    }
  }
})

test("standard encounters open and pause on their wide staging shot before slowly moving into the establishing view", async () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(
    stage,
    { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} },
    { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10 } }
  )
  const phase = () => c.camera.phase
  const openingPlan = { moment: { kind: "establish" as const, party: ["branka"] }, side: 1 as const, variant: 0 }
  try {
    // Live start on opening paragraph pauses on the wide staging shot ("opening"), not an immediate close cut.
    c.sync(baseSnapshot({ started: true, heard: 0, paragraph: 0, openingAt: 0, plan: openingPlan }))
    assert.equal(phase(), "establish_hold")
    assert.equal(shotsCalled.at(-1)?.which, "opening")
    assert.equal((shotsCalled.at(-1)?.opts as { instant?: boolean })?.instant, true)

    // After the pause, smoothly moves/orbits into the director's establishing view.
    await new Promise((r) => setTimeout(r, 35))
    assert.equal(phase(), "paragraph")
    const move = shotsCalled.at(-1)!
    assert.equal(typeof move.which, "object")
    assert.equal((move.opts as { instant?: boolean })?.instant, false)
    assert.ok(((move.opts as { duration?: number })?.duration ?? 0) >= 4500)
  } finally {
    c.dispose()
  }
})

test("a spell attack uses its rules visual and target once, even with a different effect in the reply or result", () => {
  const by = { step: "roll", character: "lyra" } as const
  const roll = {
    kind: "roll",
    by,
    character: "lyra",
    name: "Lyra",
    check: "Ray of Frost",
    spell: "Ray of Frost",
    attack: { target: "guard" },
    natural: 1,
    total: 4,
    dc: 14,
    success: false,
  } as const
  const action = { kind: "action", actor: "lyra", text: "A spell.", effect: { kind: "bolt", element: "fire" }, by } as const
  const reply = { ...action, by: { ...by, step: "reply" } } as const
  for (const beats of [[roll], [reply, roll], [reply, roll, action], [roll, action]]) {
    const staged = stageEffects(
      beats.map((beat) => ({ text: "", beats: [beat] })),
      { _id: "turn", characters: [] },
      () => 0
    )
    const effects = [...staged.values()].flat()
    assert.equal(effects.length, 1)
    const [fx] = effects
    assert.deepEqual(fx.beat.effect, { kind: "beam", element: "frost" })
    assert.equal(fx.key, "turn:0:fx")
    assert.equal(fx.spell, "ray-of-frost")
    assert.equal(fx.beat.target, "guard")
    assert.equal(fx.miss, true)
    assert.equal(fx.outcome, "fumble")
  }
  const rays = ["one", "two", "three"].map((target) => ({ ...roll, spell: "Scorching Ray", attack: { target } }))
  const staged = stageEffects(
    rays.map((beat) => ({ text: "", beats: [beat] })),
    undefined,
    () => 0
  )
  assert.deepEqual(
    [...staged.values()].flat().map((fx) => [fx.spell, fx.beat.target]),
    rays.map((r) => ["scorching-ray", r.attack.target])
  )
  for (const beat of [
    { ...roll, attack: undefined },
    { ...roll, spell: undefined },
    { ...roll, spell: "Unlisted" },
  ]) {
    assert.equal(stageEffects([{ text: "", beats: [beat] }], undefined, () => 0).size, 0)
  }
})

test("Shield takes precedence over a carried shield only on a miss", async () => {
  for (const [shield, spell, success, expected] of [
    [false, false, false, false], [true, false, false, true], [false, true, false, "ward"],
    [true, true, false, "ward"], [true, true, true, false],
  ] as const) {
    const { stage } = mockStage()
    const calls: Parameters<typeof stage.effect>[] = []
    stage.effect = async (...args) => { calls.push(args) }
    const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
    const roll = {
      kind: "roll", by: { step: "roll" }, character: "branka", name: "Branka", check: "Longbow",
      total: success ? 18 : 9, natural: success ? 15 : 6, dc: 12, success, attack: { target: "owlbear", strike: "arrow" },
    } as const
    const paragraphs = [{ text: "", beats: [roll] }]
    const snap = baseSnapshot({ staged: stageEffects(paragraphs, undefined, () => 0), paragraphs, castOf: id => id })
    snap.shown!.characters.push({ id: "owlbear", type: "npc", name: "Owlbear", sheet: { shield }, spellEffects: spell ? [{ spell: "shield" }] : [] })
    try {
      c.sync(snap)
      await new Promise(resolve => setTimeout(resolve, 0))
      assert.deepEqual(calls.map(call => call[4]?.blocked), [expected])
    } finally { c.dispose() }
  }
})

test("a weapon roll plays once and drops the defeated figure at contact", async () => {
  const { stage, down, weapons } = mockStage()
  const calls: Parameters<typeof stage.effect>[] = []
  stage.effect = async (...args) => { calls.push(args) }
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  const roll = {
    kind: "roll", by: { step: "roll" }, character: "branka", name: "Branka", check: "Longbow", total: 22, natural: 20, dc: 12,
    success: true, attack: { target: "owlbear", strike: "arrow", critical: true },
  } as const
  const paragraphs = [{ text: "", beats: [roll] }]
  const staged = stageEffects(paragraphs, undefined, () => 0)
  const exits = new Map([["owlbear", { run: false, speed: 2.4, at: 0, s: 0 }]])
  try {
    const snap = baseSnapshot({ staged, paragraphs, exits, castOf: id => id, readied: JSON.stringify([["branka", "longbow"]]) })
    c.sync(snap)
    c.sync(snap)
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0].slice(0, 3), ["arrow", "branka", "owlbear"])
    assert.equal(calls[0][4]?.using, "Longbow")
    assert.deepEqual(weapons.filter(w => w.id === "branka"), [{ id: "branka", weapon: "longbow" }])
    assert.equal(calls[0][4]?.outcome, "crit")
    assert.ok(!down.has("owlbear"))
    calls[0][4]?.onContact?.("owlbear")
    assert.ok(down.has("owlbear"))
  } finally { c.dispose() }
})

test("Fireball uses the chosen floor point and only reacts on creatures that took damage", () => {
  const feature: FeatureBeat = { kind: "feature", by: { step: "roll" }, character: "lyra", name: "Fireball", spell: "fireball",
    text: "Flames rise.", point: { x: 30, y: -5 }, targets: ["one", "two"],
    harm: ["one", "two"].map((target, i) => ({ target, amount: i ? 0 : 4, kind: "damage", dice: [], bonus: 0 })) }
  const fx = stageEffects([{ text: "", beats: [feature] }], undefined, () => 0).get(0)![0]
  assert.equal(fx.beat.target, undefined)
  assert.ok(fx.point![0] > 9 && fx.point![1] < 0)
  assert.deepEqual(fx.victims, ["one"])
})

test("the potion feature animates its drinker once even when the story describes the drink too", () => {
  const feature: FeatureBeat = { kind: "feature", by: { step: "roll" }, character: "branka", name: "Potion of Healing",
    text: "Branka gives Lyra the potion.", drank: true, target: "lyra" }
  const narrated = { kind: "action", actor: "lyra", by: { step: "reply" }, text: "Lyra drinks.", object: { kind: "potion", use: true } } as const
  const staged = stageEffects([{ text: "", beats: [narrated, feature] }], undefined, () => 0).get(0)!
  assert.equal(staged.length, 1)
  assert.equal(staged[0].beat.actor, "lyra")
  assert.deepEqual(staged[0].beat.object, { kind: "potion", use: true })
})

test("the stage implements every story gesture and posture", () => {
  assert.deepEqual(gestureNames, GESTURES)
  assert.deepEqual(postureNames, POSTURES)
})

test("body cues follow their sentence, replay once and clear on skip and disposal", () => {
  const { stage } = mockStage()
  const calls: Parameters<ChoreographerStage["bodyCue"]>[] = []
  stage.bodyCue = (...args) => { calls.push(args) }
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  const snap = baseSnapshot({
    paragraphs: [{ text: "Look. There!", beats: [
      { kind: "action", by: { step: "intro" }, text: "Look.", actor: "branka", gesture: "point", posture: "kneel" },
      { kind: "line", by: { step: "intro" }, text: "There!", speaker: "branka" },
    ] }, { text: "", beats: [] }],
    sentenceAt: () => 1, heard: 0,
  })
  c.sync(snap)
  assert.equal(calls.length, 0)
  snap.heard = 1
  c.sync(snap)
  c.sync(snap)
  const point = ["branka", { gesture: "point", posture: "kneel" }]
  assert.deepEqual(calls, [point])
  c.sync({ ...snap, paragraph: 1 })
  c.sync(snap)
  c.replayTurn("t1")
  c.sync(snap)
  c.dispose()
  assert.deepEqual(calls, [point, ["branka", null], point, ["branka", null], point, ["branka", null]])
})

test("moveTrails preserves full 3D engine path and traversal segments", () => {
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: "Branka vaults through the cabin window and lands inside.",
      beats: [
        { kind: "action", by: { step: "reply", character: "branka" }, actor: "branka", text: "Branka climbs through.", pace: "hurry" },
        {
          kind: "move",
          by: { step: "reply", character: "branka" },
          character: "branka",
          path: [
            { x: 0, y: 0, z: 1 },
            { x: 5, y: 0, z: 1 },
            { x: 10, y: 0, z: 1 },
          ],
          segments: [{ fromIndex: 1, toIndex: 2, method: "climb", linkId: "port-window-1", animation: "climb", peakZ: 4.5 }],
        },
      ],
    },
  ]
  const trails = moveTrails(paragraphs).get("branka")
  assert.ok(trails && trails.length === 1)
  assert.equal(trails[0].path.length, 3)
  assert.equal(trails[0].path[1].x, 5)
  assert.equal(trails[0].path[1].z, 1)
  assert.equal(trails[0].segments?.[0].method, "climb")
  assert.equal(trails[0].segments?.[0].peakZ, 4.5)
})

test("a party walks off one behind another with the actor in the lead and turns to whom they meet, and a fight keeps them apart", async () => {
  for (const guarding of ["", '["branka"]']) {
    const { stage, faced } = mockStage()
    const heroes = stage.cast.slice(0, 2).map((c) => c.id)
    const other = stage.cast.find((c) => !heroes.includes(c.id))
    assert.ok(heroes.length === 2)
    const opts = new Map<string, { delay?: number; tempo?: number }>()
    stage.moveCast = async (id, to, how) => {
      opts.set(id, how ?? {})
      const c = stage.castAt(id)
      if (Array.isArray(to)) Object.assign(c, { x: to[0], z: to[1] })
    }
    const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
    try {
      const at = (x: number) => new Map(heroes.map((id, i) => [id, { character: id, at: [x + i, 2] as [number, number], walked: true as const }]))
      c.sync(baseSnapshot({ heroes, guarding, spots: at(0) }))
      c.sync(baseSnapshot({ heroes, guarding, paragraph: 1, actorCastId: heroes[1], spots: at(6) }))
      await new Promise((r) => setTimeout(r, 5))
      assert.equal(opts.size, 2)
      assert.equal(opts.get(heroes[1])?.delay, undefined, "the one who acts leads")
      const behind = opts.get(heroes[0])
      if (guarding) assert.equal(behind?.delay, undefined)
      else {
        assert.ok(behind?.delay && behind.delay >= 0.18 && behind.delay <= 0.45)
        assert.ok(behind.tempo && Math.abs(behind.tempo - 1) <= 0.05)
        if (other) assert.deepEqual(faced.at(-1)?.to, other.id)
      }
    } finally {
      c.dispose()
    }
  }
})

test("syncPositions walks exact engine 3D waypoints and traversal segments without calling stage.route, and replays exact elevation", async () => {
  const { stage } = mockStage()
  let routeCalls = 0
  stage.route = () => {
    routeCalls++
    return []
  }
  const moveCalls: { id: string; to: unknown; opts: unknown }[] = []
  const placeCalls: { id: string; at: unknown; y?: number }[] = []
  stage.moveCast = async (id, to, opts) => {
    moveCalls.push({ id, to, opts })
    const c = stage.castAt(id)
    if (Array.isArray(to)) {
      c.x = to[0]
      c.z = to[1]
    }
    if (opts?.y !== undefined) c.y = opts.y
  }
  stage.placeCast = (id, at, _facing, y) => {
    placeCalls.push({ id, at, y })
    const c = stage.castAt(id)
    if (Array.isArray(at)) {
      c.x = at[0]
      c.z = at[1]
    }
    if (y !== undefined) c.y = y
  }
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  try {
    // Fresh frame places Branka on deck at y=0.3
    c.sync(
      baseSnapshot({
        spots: new Map([["branka", { character: "branka", at: [0, 0], y: 0.3 }]]),
      })
    )
    assert.equal(placeCalls.at(-1)?.y, 0.3)

    // Engine move walks to window sill then climbs through with peakZ=4.5 ft (~1.37 m) and lands at y=0.3
    c.sync(
      baseSnapshot({
        paragraph: 1,
        spots: new Map([
          [
            "branka",
            {
              character: "branka",
              at: [3, 0],
              y: 0.3,
              walked: true,
              path: [
                { x: 0, z: 0, y: 0.3 },
                { x: 1.5, z: 0, y: 0.3 },
                { x: 3, z: 0, y: 0.3 },
              ],
              segments: [{ fromIndex: 1, toIndex: 2, method: "climb", linkId: "port-window-1", animation: "climb", peakZ: 4.5 }],
            },
          ],
        ]),
      })
    )
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(routeCalls, 0, "must follow engine waypoints directly instead of re-routing through Stage.route")
    assert.equal(moveCalls.length, 2)
    assert.deepEqual(moveCalls[0].to, [1.5, 0])
    assert.deepEqual(moveCalls[1].to, [3, 0])
    const climbOpts = moveCalls[1].opts as { y?: number; traversal?: { method?: string; animation?: string; peakY?: number } }
    assert.equal(climbOpts.y, 0.3)
    assert.equal(climbOpts.traversal?.method, "climb")
    assert.ok((climbOpts.traversal?.peakY ?? 0) > 1.3 && (climbOpts.traversal?.peakY ?? 0) < 1.45)

    // Pure vertical ladder climb (same x/z, raised y=3.6) still triggers moveCast
    c.sync(
      baseSnapshot({
        paragraph: 2,
        spots: new Map([
          [
            "branka",
            {
              character: "branka",
              at: [3, 0],
              y: 3.6,
              walked: true,
              path: [
                { x: 3, z: 0, y: 0.3 },
                { x: 3, z: 0, y: 3.6 },
              ],
              segments: [{ fromIndex: 0, toIndex: 1, method: "climb", animation: "climb" }],
            },
          ],
        ]),
      })
    )
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(moveCalls.length, 3)
    assert.equal((moveCalls[2].opts as { y?: number }).y, 3.6)

    // Replay/rewind restores exact 3D spot via placeCast
    c.replayTurn("t1")
    c.sync(
      baseSnapshot({
        paragraph: 0,
        spots: new Map([["branka", { character: "branka", at: [0, 0], y: 0.3 }]]),
      })
    )
    assert.deepEqual(placeCalls.at(-1), { id: "branka", at: [0, 0], y: 0.3 })
  } finally {
    c.dispose()
  }
})

test("a staff lights on arrival, holds across dialogue, and rewinds after the matching release", () => {
  const { stage } = mockStage()
  Object.assign(stage.staging!, { entrances: [{ cast: "branka", staffGlow: "nature" }] })
  let lit: string | undefined
  stage.setStaffLights = lights => { lit = lights.get("branka") }
  const c = new StageChoreographer(stage, {
    onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {},
  })
  const cues = [{ cast: "branka", from: "trees", speed: 1, sneak: false, here: false, at: 1, s: 1 }]
  const burst = (actor: string) => ({
    key: actor, s: 0, effect: true, miss: false,
    beat: { kind: "action" as const, actor, text: "A wave rolls out.", effect: { kind: "burst" as const, element: "nature" as const }, by: { step: "intro" as const } },
  })
  const staged = new Map([[2, [burst("owlbear")]], [4, [burst("branka")]]])
  const read = (paragraph: number, heard = 2) => c.sync(baseSnapshot({ paragraph, cues, staged, heard }))
  try {
    read(1, 0)
    assert.equal(lit, undefined)
    read(1)
    assert.equal(lit, "nature")
    read(3)
    assert.equal(lit, "nature")
    read(4)
    assert.equal(lit, "nature")
    read(5)
    assert.equal(lit, undefined)
    read(3)
    assert.equal(lit, "nature")
    c.replayTurn("t1")
    assert.equal(lit, undefined)
    read(3)
    c.sync(baseSnapshot({ reading: false, cues, staged }))
    assert.equal(lit, undefined)
  } finally {
    c.dispose()
  }
})

test("only damage after defenses causes an injury sound, once at contact per target", async () => {
  for (const taken of [0, 4]) {
    const { stage } = mockStage()
    const reactions: string[] = []
    stage.react = (id, act) => reactions.push(id + "/" + act)
    let contact: ((id: string) => void) | undefined
    stage.effect = async (_kind, _from, _to, _element, options) => { contact = options?.onContact }
    const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
    const roll = {
      kind: "roll", by: { step: "roll" }, character: "owlbear", name: "Owlbear", check: "Claw",
      total: 18, natural: 15, dc: 12, success: true, attack: { target: "branka", strike: "slash", taken },
    } as const
    const paragraphs = [{ text: "", beats: [roll] }]
    try {
      c.sync(baseSnapshot({ staged: stageEffects(paragraphs, undefined, () => 0), paragraphs }))
      await new Promise(resolve => setTimeout(resolve, 0))
      assert.deepEqual(reactions, [])
      assert.ok(contact)
      contact("owlbear")
      contact("branka")
      contact("branka")
      assert.deepEqual(reactions, taken ? ["branka/struck"] : [])
    } finally { c.dispose() }
  }
})

test("the shriek waits for its sentence and a running exit triggers one retreat", () => {
  const { stage, sounds } = mockStage()
  const reactions: string[] = []
  stage.react = (id, act) => reactions.push(id + "/" + act)
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })
  const snap = baseSnapshot({
    heard: 0,
    sounded: new Map([[0, [{ key: "cry", cue: "shriek", actor: "owlbear", s: 1 }]]]),
    exits: new Map([["owlbear", { run: true, speed: PACE.hurry, at: 0, s: 2, to: "trees" }]]),
  })
  try {
    c.sync(snap)
    assert.deepEqual(sounds, [])
    snap.heard = 1
    c.sync(snap)
    c.sync(snap)
    assert.deepEqual(sounds, [{ cue: "shriek", actor: "owlbear" }])
    assert.deepEqual(reactions, [])
    snap.heard = 2
    c.sync(snap)
    c.sync(snap)
    assert.deepEqual(reactions, ["owlbear/retreat"])
  } finally { c.dispose() }
})

test("a rescue keeps the hero down through the binding and resets when skipped or replayed", () => {
  const { stage, down } = mockStage()
  Object.assign(stage.staging!, { entrances: [{ cast: "owlbear", staffGlow: "nature" }] })
  let lit: string | undefined
  stage.setStaffLights = lights => { lit = lights.get("owlbear") }
  const controller = new StageChoreographer(stage, {
    onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {},
  })
  const paragraphs: ChoreographyParagraph[] = [
    { text: "Moonlight.", beats: [] },
    { text: "Binding.", beats: [{ kind: "action", by: { step: "intro" }, actor: "owlbear", target: "branka", posture: "kneel",
      text: "Binding.", recovery: { kind: "rescue", target: "branka", from: 0, to: 1 } }] },
    { text: "Awake.", beats: [] },
  ]
  const read = (paragraph: number, reading = true) => controller.sync(baseSnapshot({
    paragraph, paragraphs, reading, text: paragraphs.map(p => p.text),
    shown: { adventureId: "adv-1", encounterId: "enc-1", characters: [{ id: "branka", name: "Branka", type: "pc", hitPoints: 1 }] },
  }))
  try {
    read(0)
    assert.ok(down.has("branka"))
    read(1)
    assert.ok(down.has("branka"))
    assert.equal(lit, "nature")
    read(2)
    assert.ok(!down.has("branka"))
    assert.equal(lit, undefined)
    read(1)
    assert.ok(down.has("branka"))
    read(1, false)
    assert.ok(!down.has("branka"))
    assert.equal(lit, undefined)
  } finally {
    controller.dispose()
  }
})

// ── Companions the engine walks along behind a hero (gm-core sheet/companions.ts) ──

const tick = () => new Promise((r) => setTimeout(r, 5))
const LEADS = "thalbern"
const moveBeat = (character: string) =>
  ({ kind: "move" as const, by: { step: "reply" as const, character: LEADS }, character, path: [{ x: 0, y: 0 }, { x: 0, y: 20 }] }) as ChoreographyParagraph["beats"][number]

// Three heroes and an innkeeper, with a walk for Thalbern in paragraph 1.
function partyStage() {
  const mock = mockStage()
  const { stage } = mock
  const cast = stage.cast as unknown as { id: string; name: string; x: number; y: number; z: number; ry: number; height: number }[]
  const add = (id: string, x: number, z: number) => {
    cast.push({ id, name: id[0].toUpperCase() + id.slice(1), x, y: 0, z, ry: 0, height: 1.7 })
    mock.onStage.add(id)
  }
  cast.length = 0
  mock.onStage.clear()
  add(LEADS, 0, 0)
  add("branka", 1.5, 0)
  add("lyra", -1.5, 0)
  add("innkeeper", 9, 9)
  const calls: { id: string; to: [number, number]; how: { speed?: number; delay?: number; tempo?: number } }[] = []
  const move = stage.moveCast
  stage.moveCast = (id, to, how) => {
    calls.push({ id, to: to as [number, number], how: how ?? {} })
    return move(id, to, how)
  }
  const errors: string[] = []
  const c = new StageChoreographer(stage, { onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError: (m) => errors.push(m) })
  const heroes = [LEADS, "branka", "lyra"]
  const start: Record<string, [number, number]> = { [LEADS]: [0, 0], branka: [1.5, 0], lyra: [-1.5, 0], innkeeper: [9, 9] }
  type Extra = Partial<ChoreographySnapshot> & { at?: Record<string, [number, number]> }
  const snap = ({ at = {}, ...over }: Extra = {}) =>
    baseSnapshot({
      heroes,
      actorId: LEADS,
      actorCastId: LEADS,
      beatsView: null,
      shown: {
        adventureId: "adv-1",
        encounterId: "enc-1",
        mode: "exploration",
        characters: Object.keys(start).map((id) => ({ id, name: id, type: id === "innkeeper" ? ("npc" as const) : ("pc" as const), hitPoints: 10, maxHitPoints: 10 })),
      },
      paragraphs: [
        { text: "The inn is quiet.", beats: [] },
        { text: "Thalbern crosses the room.", beats: [LEADS, "branka", "lyra"].map((id) => moveBeat(id)) },
        { text: "The fire cracks.", beats: [] },
      ],
      spots: new Map(Object.entries({ ...start, ...at }).map(([id, to]) => [id, { character: id, at: to, ...(id === "innkeeper" ? {} : { walked: true as const }) }])),
      ...over,
    })
  const here = (id: string) => {
    const { x, z } = stage.castAt(id)
    return [x, z]
  }
  return { ...mock, stage, c, calls, errors, snap, here, start }
}
// Where the engine has the party once they have crossed the room.
const AWAY: Record<string, [number, number]> = { [LEADS]: [0, 6], branka: [0.95, 4.7], lyra: [-0.95, 4.5] }

test("a party the engine walks sets off one behind another, and stands where the engine has them", async () => {
  const { c, calls, snap, here, faced, errors } = partyStage()
  try {
    c.sync(snap())
    c.sync(snap({ paragraph: 1, at: AWAY }))
    assert.equal(calls[0].id, LEADS, "the hero sets off first")
    assert.equal(calls[0].how.delay, undefined)
    await tick()
    for (const id of ["branka", "lyra"]) {
      const { how } = calls.find((m) => m.id === id)!
      assert.ok(how.delay! >= 0.18 && how.delay! <= 0.45)
      assert.deepEqual(here(id), AWAY[id])
      // The innkeeper is within hearing, so the party looks where the hero would.
      assert.deepEqual(faced.findLast((f) => f.id === id)?.to, "innkeeper")
    }
    const before = calls.length
    c.sync(snap({ paragraph: 2, at: AWAY }))
    await tick()
    assert.equal(calls.length, before)
    assert.deepEqual(errors, [])
  } finally {
    c.dispose()
  }
})

test("with no one else to look at, companions turn to where the hero stands", async () => {
  const { c, snap, faced, onStage } = partyStage()
  onStage.delete("innkeeper")
  try {
    c.sync(snap())
    c.sync(snap({ paragraph: 1, at: AWAY }))
    await tick()
    for (const id of ["branka", "lyra"]) assert.deepEqual(faced.findLast((f) => f.id === id)?.to, AWAY[LEADS])
  } finally {
    c.dispose()
  }
})

test("no one is drawn anywhere the engine does not have them", async () => {
  const { c, calls, snap, here, start } = partyStage()
  try {
    c.sync(snap())
    c.sync(snap({ paragraph: 1, at: { [LEADS]: [0, 6] } }))
    await tick()
    assert.deepEqual([...new Set(calls.map((m) => m.id))], [LEADS])
    assert.deepEqual([here("branka"), here("lyra")], [start.branka, start.lyra])
    // Stepping back puts the party where the engine had them, and reading on walks them again.
    c.sync(snap({ paragraph: 1, at: AWAY }))
    await tick()
    c.sync(snap({ paragraph: 0 }))
    assert.deepEqual([here(LEADS), here("branka"), here("lyra")], [start[LEADS], start.branka, start.lyra])
    c.sync(snap({ paragraph: 1, at: AWAY }))
    await tick()
    assert.deepEqual([here(LEADS), here("branka"), here("lyra")], [AWAY[LEADS], AWAY.branka, AWAY.lyra])
  } finally {
    c.dispose()
  }
})

test("moves made one after another are walked as one way, from where the figure has come to", () => {
  const move = (path: { x: number; y: number; z?: number }[], more: object = {}) => ({ at: 0, from: path[0], to: path[path.length - 1], path, teleport: false, ...more })
  const first = move([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])
  const leap = move([{ x: 10, y: 10 }, { x: 14, y: 10 }, { x: 20, y: 10 }], { segments: [{ fromIndex: 1, toIndex: 2, method: "jump" as const, peakZ: 5 }] })
  const way = joinedWay([first, leap])
  assert.equal(way.path.length, 5)
  assert.equal(way.since, 2)
  assert.deepEqual(way.segments?.map((s) => [s.fromIndex, s.toIndex]), [[3, 4]])
  // Someone the engine set down elsewhere begins again there.
  assert.equal(joinedWay([first, move([{ x: 40, y: 40 }, { x: 50, y: 40 }], { teleport: true })]).path.length, 2)

  const path = way.path.map((p) => ({ x: p.x, z: p.y }))
  const was = { x: 10, z: 10 }
  assert.equal(pointReached(path, way.since, { x: 10, z: 10 }, was, false), 2)
  // Still on the first leg as the second click comes, they finish it and go on.
  assert.equal(pointReached(path, way.since, { x: 4, z: 0 }, was, true), 0)
  assert.equal(pointReached(path, way.since, { x: 10, z: 6 }, was, true), 1)
  // A single move is walked from its start, as ever.
  assert.equal(pointReached(path, 0, { x: 0, z: 0 }, null, false), 0)
})

test("an orbiting introduction is taken once a paragraph, however often the story syncs or the cast shifts", () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} })
  const plan = { moment: { kind: "introduction", who: "branka" }, side: 1, variant: 0 } as const
  try {
    c.sync(baseSnapshot({ paragraph: 0 }))
    const before = shotsCalled.length
    c.sync(baseSnapshot({ paragraph: 1, plan, heard: 0 }))
    assert.equal(shotsCalled.length, before + 1)
    assert.ok((shotsCalled.at(-1)?.which as { orbit?: number }).orbit)
    c.sync(baseSnapshot({ paragraph: 1, plan, heard: 1 }))
    // Someone steps into the first view, so composed afresh it would pick another.
    const other = stage.cast.find((m) => m.id === "owlbear")!
    Object.assign(other, { x: 0.8, z: 1.2 })
    c.sync(baseSnapshot({ paragraph: 1, plan, heard: 2 }))
    assert.equal(shotsCalled.length, before + 1)
    // The next paragraph, and a replay, take theirs.
    c.sync(baseSnapshot({ paragraph: 2, plan }))
    assert.equal(shotsCalled.length, before + 2)
    c.clearReplayShot()
    c.sync(baseSnapshot({ paragraph: 2, plan }))
    assert.equal(shotsCalled.length, before + 3)
  } finally {
    c.dispose()
  }
})

test("a boat that casts off carries the bank by: who is ashore goes with it, and no one walks till it rests", async () => {
  const { stage, drifts, arrive, moved, placed, shotsCalled } = mockStage()
  ;(stage.staging as unknown as { shots: Record<string, unknown> }).shots["cast-off"] = { position: [0, 2, 0], target: [4, 1, 4], fov: 45 }
  const c = new StageChoreographer(stage, { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} })
  const spot = (x: number, z: number) => ({ at: [x, z] as [number, number], since: null }) as unknown as ChoreographySnapshot["spots"] extends Map<string, infer S> ? S : never
  const who = (id: string) => ({ character: id })
  const at = (branka: [number, number], owlbear: [number, number]) => new Map([["branka", { ...spot(...branka), ...who("branka") }], ["owlbear", { ...spot(...owlbear), ...who("owlbear") }]])
  const shown = (drift?: { x: number; y: number; rounds: number }) => ({ adventureId: "adv-1", encounterId: "enc-1", characters: [], ...(drift ? { drift } : {}) })
  const feet = 0.3048
  try {
    c.sync(baseSnapshot({ shown: shown(), spots: at([0, 0], [4, 4]) }))
    assert.equal(drifts.length, 0)
    placed.length = 0
    // The round ends and the line is cut: Branka is ashore, and the owlbear, aboard, has gone for her.
    const drift = { x: -6, y: -8, rounds: 1 }
    const next = { turnId: "t2", shown: shown(drift), spots: at([-6 * feet, -8 * feet], [0, 1]) }
    c.sync(baseSnapshot(next))
    assert.equal(drifts.length, 1)
    assert.deepEqual(drifts[0].opts, { instant: false, ride: ["branka"] })
    assert.deepEqual(shotsCalled.at(-1), { which: "cast-off", opts: { instant: true, planted: true, ashore: true } })
    assert.equal(c.camera.phase, "cast_off")
    assert.deepEqual([moved, placed], [[], []], "nobody walks or is put anywhere while the bank goes by")
    c.sync(baseSnapshot(next))
    assert.equal(drifts.length, 1)
    arrive()
    await new Promise((r) => setTimeout(r, 5))
    assert.deepEqual(moved.map((m) => m.id), ["owlbear"], "the leap ashore waits for the bank")
    // Back at the round before, the bank is simply where it was then.
    c.requestRoundJump("t1", "end")
    c.sync(baseSnapshot({ shown: shown(), spots: at([0, 0], [4, 4]) }))
    assert.deepEqual([drifts.length, drifts[1].to, drifts[1].opts?.instant], [2, { x: 0, z: 0 }, true])
    assert.deepEqual(placed.map((p) => [p.id, p.at]), [["branka", [0, 0]], ["owlbear", [4, 4]]])
  } finally {
    c.dispose()
  }
})

const quiet = (): ChoreographerCallbacks => ({ onProwlingChange() {}, onHandedOver() {}, onActiveShotChange() {}, onError() {} })

test("a turn told again brings back who came on in its first words, and lets them come on again", async () => {
  for (const again of ["replay", "jump"] as const) {
    const { stage, moved, placed } = mockStage()
    const c = new StageChoreographer(stage, quiet())
    const snap = baseSnapshot({
      cues: [{ cast: "owlbear", from: "trees", speed: 2.4, sneak: false, here: false, at: 0, s: 0 }],
      spots: new Map([["owlbear", { character: "owlbear", at: [3, 3] }]]),
    })
    try {
      c.sync(snap)
      await tick()
      assert.deepEqual(moved.map((m) => m.to), [[3, 3]])
      // Without a replay, the same words do not bring them on twice.
      c.sync(snap)
      await tick()
      assert.equal(moved.length, 1)

      const before = placed.length
      if (again === "replay") c.replayTurn("t1")
      else c.requestRoundJump("t1", "start")
      c.sync(snap)
      await tick()
      assert.deepEqual(placed[before], { id: "owlbear", at: [8, 8] }, again)
      assert.deepEqual(moved.map((m) => m.to), [[3, 3], [3, 3]], again)
    } finally {
      c.dispose()
    }
  }
})

test("a turn told again stands whoever ran off or fell in its first words back up, to do it again", async () => {
  const { stage, moved, onStage, down } = mockStage()
  const c = new StageChoreographer(stage, quiet(), { timers: { fallMs: 5 } })
  const ran = baseSnapshot({ exits: new Map([["owlbear", { run: true, speed: 2.4, at: 0, s: 0, to: "trees" }]]) })
  try {
    c.sync(ran)
    await tick()
    assert.ok(!onStage.has("owlbear"))
    c.replayTurn("t1")
    c.sync(ran)
    assert.ok(onStage.has("owlbear"), "they are back to run off again")
    assert.equal(c.actorState("owlbear").kind, "exiting")
    await tick()
    assert.ok(!onStage.has("owlbear"))
    assert.equal(moved.filter((m) => m.id === "owlbear").length, 2)

    const fell = baseSnapshot({ turnId: "t2", exits: new Map([["owlbear", { run: false, speed: 2.4, at: 0, s: 0 }]]) })
    onStage.add("owlbear")
    c.sync(fell)
    await new Promise((r) => setTimeout(r, 15))
    assert.ok(down.has("owlbear"))
    c.replayTurn("t2")
    c.sync(fell)
    assert.ok(!down.has("owlbear"))
    await new Promise((r) => setTimeout(r, 15))
    assert.ok(down.has("owlbear"))

    // Going to a turn's end shows how it ended, with no one getting up.
    c.replayTurn("t2")
    c.requestRoundJump("t2", "end")
    c.sync(fell)
    assert.ok(down.has("owlbear"))
  } finally {
    c.dispose()
  }
})

test("someone arriving does not take the camera from the player, or from the take being shown", async () => {
  const at = (z: number) => new Map([["branka", { character: "branka", at: [0, z] as [number, number], walked: true as const }]])
  const arrive = async (before: (c: StageChoreographer, stage: ReturnType<typeof mockStage>["stage"]) => void) => {
    const { stage, shotsCalled } = mockStage()
    const move = stage.moveCast
    let land = () => {}
    stage.moveCast = (id, to, how) => new Promise<void>((done) => { land = () => void move(id, to, how).then(done) })
    const c = new StageChoreographer(stage, quiet())
    try {
      c.sync(baseSnapshot({ spots: at(0) }))
      c.sync(baseSnapshot({ paragraph: 1, spots: at(6), text: ["", ""], paragraphs: [{ text: "", beats: [] }, { text: "", beats: [] }] }))
      before(c, stage)
      const shots = shotsCalled.length
      land()
      await tick()
      assert.equal(stage.castAt("branka").z, 6)
      return shotsCalled.length - shots
    } finally {
      c.dispose()
    }
  }
  assert.equal(await arrive(() => {}), 1, "the camera settles on who it followed")
  assert.equal(await arrive((c) => c.selectShot("opening")), 0, "a view the player picked is kept")
  assert.equal(await arrive((_, stage) => { Object.assign(stage, { steered: true }) }), 0, "and so is one they turned to")
})

test("a player's own view holds while the people in the paragraph move", () => {
  const { stage, shotsCalled } = mockStage()
  const c = new StageChoreographer(stage, quiet())
  const snap = baseSnapshot({ beatsView: { pair: ["branka", "owlbear"] }, openingAt: -1 })
  try {
    c.sync(snap)
    c.selectShot("opening")
    const shots = shotsCalled.length
    stage.placeCast("owlbear", [6, 1])
    c.sync(snap)
    assert.equal(shotsCalled.length, shots)
    // The next paragraph is framed as usual.
    c.sync({ ...snap, paragraph: 1, text: ["", ""], paragraphs: [{ text: "", beats: [] }, { text: "", beats: [] }] })
    assert.equal(shotsCalled.length, shots + 1)
  } finally {
    c.dispose()
  }
})

test("a thief read past while still creeping up goes back to where they stood", async () => {
  const { stage, moved } = mockStage()
  const branka = stage.cast.find((m) => m.id === "branka")!
  const owlbear = stage.cast.find((m) => m.id === "owlbear")!
  Object.assign(owlbear, { x: 0, z: 2 })
  // The creep is slow, and is part of the way there when the reader moves on.
  stage.moveCast = async (id, to) => {
    moved.push({ id, to: to as [number, number] })
    if (moved.length === 1) Object.assign(branka, { x: 0, z: 0.5 })
  }
  const c = new StageChoreographer(stage, quiet())
  const plan = { moment: { kind: "theft", thief: "branka", mark: "owlbear", part: "try" }, side: 1, variant: 0 } as unknown as ChoreographySnapshot["plan"]
  try {
    c.sync(baseSnapshot({ plan }))
    assert.deepEqual(moved, [{ id: "branka", to: [0, 1.4] }])
    c.sync(baseSnapshot({ paragraph: 1, text: ["", ""], paragraphs: [{ text: "", beats: [] }, { text: "", beats: [] }] }))
    assert.deepEqual(moved.at(-1), { id: "branka", to: [0, 0] })
  } finally {
    c.dispose()
  }
})
