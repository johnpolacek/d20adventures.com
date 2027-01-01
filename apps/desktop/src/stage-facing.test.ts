import assert from "node:assert/strict"
import { test } from "node:test"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { StageChoreographer, type ChoreographerStage, type ChoreographyParagraph, type ChoreographySnapshot } from "./stage-choreographer"
import { conversationalActorShot, resolveCastFacings, type FacingCastMember } from "./stage-facing"

const by = (step: "intro" | "reply" | "banter" | "npc", character?: string) => ({ step, ...(character ? { character } : {}) })

function gatesCast(): FacingCastMember[] {
  // Exact Gates of Kordavos coordinates from welcome-to-kordavos/scenes.json.
  return [
    { id: "thalbern", x: 1.01, z: 16.93, ry: Math.PI, homeRy: Math.PI, height: 1.82 },
    { id: "lyra", x: -0.14, z: 16.57, ry: Math.PI, homeRy: Math.PI, height: 1.7 },
    { id: "poppen", x: 0.17, z: 17.61, ry: Math.PI, homeRy: Math.PI, height: 1.06 },
    { id: "oskar", x: -0.15, z: 18.45, ry: Math.PI, homeRy: Math.PI, height: 1.7, still: true },
  ]
}

test("resolveCastFacings turns PC speaker and PC addressee toward each other while leaving unaddressed PCs untouched", () => {
  const cast = gatesCast()
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: 'Poppen grins up at Thalbern. "We could stand together at the gate, tall-stuff."',
      beats: [
        { kind: "action", by: by("reply", "poppen"), actor: "poppen", target: "thalbern", text: "Poppen grins up at Thalbern." },
        { kind: "line", by: by("reply", "poppen"), speaker: "poppen", to: "thalbern", text: "We could stand together at the gate, tall-stuff." },
      ],
    },
  ]

  const goals = resolveCastFacings({
    cast,
    paragraphs,
    reading: false,
    paragraph: 0,
    heard: Number.POSITIVE_INFINITY,
    castOf: (id) => id,
    isOnStage: () => true,
    isDown: () => false,
    isHiddenCast: () => false,
    sameRoom: () => true,
  })

  assert.equal(goals.get("poppen")?.body, "thalbern")
  assert.equal(goals.get("poppen")?.gaze, "thalbern")
  assert.equal(goals.get("poppen")?.partner, "thalbern")
  assert.equal(goals.get("poppen")?.isListener, false)

  assert.equal(goals.get("thalbern")?.body, "poppen")
  assert.equal(goals.get("thalbern")?.gaze, "poppen")
  assert.equal(goals.get("thalbern")?.partner, "poppen")
  assert.equal(goals.get("thalbern")?.isListener, true)

  // Unaddressed third PC (Lyra) and still extra (Oskar) remain at homeRy with no gaze override.
  assert.equal(goals.get("lyra")?.fromStory, false)
  assert.equal(goals.get("lyra")?.gaze, null)
  assert.equal(goals.get("oskar")?.fromStory, false)
})

test("resolveCastFacings handles group address (alsoTo) via centroid body facing and primary eye contact", () => {
  const cast = gatesCast()
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: '"Festival surety means we go in together, friends."',
      beats: [{ kind: "line", by: by("banter"), speaker: "poppen", to: "thalbern", alsoTo: ["lyra"], text: "Festival surety means we go in together, friends." }],
    },
  ]

  const goals = resolveCastFacings({
    cast,
    paragraphs,
    reading: true,
    paragraph: 0,
    heard: 0,
    castOf: (id) => id,
    isOnStage: () => true,
    isDown: () => false,
    isHiddenCast: () => false,
    sameRoom: () => true,
  })

  const poppen = goals.get("poppen")!
  assert.ok(Array.isArray(poppen.body), "speaker turns body toward centroid of multiple addressees")
  assert.ok(Math.abs(poppen.body[0] - (1.01 + -0.14) / 2) < 1e-4)
  assert.ok(Math.abs(poppen.body[1] - (16.93 + 16.57) / 2) < 1e-4)
  assert.equal(poppen.gaze, "thalbern", "primary gaze stays on primary addressee")
  assert.equal(goals.get("thalbern")?.body, "poppen")
  assert.equal(goals.get("lyra")?.body, "poppen")
})

test("resolveCastFacings respects seated, private actions, hidden targets, and room boundaries", () => {
  const cast: FacingCastMember[] = [
    { id: "branka", x: -0.94, z: 1.88, ry: Math.PI, homeRy: Math.PI, height: 1.38 },
    { id: "kral", x: 0.83, z: -2.72, ry: 0, homeRy: 0, height: 1.44, seated: true },
    { id: "poppen", x: 0.74, z: 1.64, ry: Math.PI, homeRy: Math.PI, height: 1.06 },
    { id: "farNpc", x: 20, z: 20, ry: 0, homeRy: 0, height: 1.8 },
  ]
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: 'Branka addresses Kral. "Release us."',
      beats: [{ kind: "line", by: by("reply", "branka"), speaker: "branka", to: "kral", text: "Release us." }],
    },
    {
      text: "Poppen silently lifts a coin from Branka's belt.",
      beats: [{ kind: "action", by: by("reply", "poppen"), actor: "poppen", target: "branka", text: "Poppen silently lifts a coin from Branka's belt.", private: true }],
    },
    {
      text: 'Branka shouts to someone in another room. "Hey!"',
      beats: [{ kind: "line", by: by("reply", "branka"), speaker: "branka", to: "farNpc", text: "Hey!" }],
    },
  ]

  const goals = resolveCastFacings({
    cast,
    paragraphs,
    reading: false,
    paragraph: 2,
    heard: Number.POSITIVE_INFINITY,
    castOf: (id) => id,
    isOnStage: () => true,
    isDown: () => false,
    isHiddenCast: () => false,
    sameRoom: (a, b) => a !== "farNpc" && b !== "farNpc",
  })

  // Seated Captain Kral keeps his body at homeRy (0 deg) while aiming head/neck gaze at Branka.
  assert.equal(goals.get("kral")?.body, 0)
  assert.equal(goals.get("kral")?.gaze, "branka")

  // Private pickpocket action turned Poppen toward Branka, but did NOT turn Branka toward Poppen.
  assert.equal(goals.get("poppen")?.body, "branka")
  assert.notEqual(goals.get("branka")?.body, "poppen")

  // Different-room distant NPC did not spin around through a wall.
  assert.equal(goals.get("farNpc")?.fromStory, false)
})

test("resolveCastFacings orders trailing MoveBeat before its paragraph's dialogue beats", () => {
  const cast = gatesCast()
  const paragraphs: ChoreographyParagraph[] = [
    {
      text: 'Thalbern steps over to Poppen. "I stand with you."',
      beats: [
        { kind: "action", by: by("reply", "thalbern"), actor: "thalbern", target: "poppen", text: "Thalbern steps over to Poppen." },
        { kind: "line", by: by("reply", "thalbern"), speaker: "thalbern", to: "poppen", text: "I stand with you." },
        // Engine appends MoveBeat after the reply's prose beats.
        { kind: "move", by: by("reply", "thalbern"), character: "thalbern", path: [{ x: 3, y: 55 }, { x: 2, y: 57 }] },
      ],
    },
  ]

  const goals = resolveCastFacings({
    cast,
    paragraphs,
    reading: false,
    paragraph: 0,
    heard: Number.POSITIVE_INFINITY,
    castOf: (id) => id,
    isOnStage: () => true,
    isDown: () => false,
    isHiddenCast: () => false,
    sameRoom: () => true,
  })

  assert.equal(goals.get("thalbern")?.body, "poppen", "trailing MoveBeat must not wipe the reply's dialogue facing")
  assert.equal(goals.get("thalbern")?.gaze, "poppen")
})

test("StageChoreographer applies facing before camera, frames close conversational pairs, and restores on rewind", async () => {
  const cast = gatesCast()
  const events: string[] = []
  const faced: { id: string; to: unknown }[] = []
  const looked: { id: string; to: unknown }[] = []
  const shotsCalled: { which: unknown; opts?: unknown }[] = []

  const stage: ChoreographerStage = {
    activeShot: null,
    cast: cast as never,
    loops: new Map() as never,
    set: { marks: {} } as never,
    staging: {
      shot: "gate",
      cast: cast.map((c) => ({ id: c.id, at: [c.x, c.z], facing: 180 })),
      shots: {},
    } as never,
    shots: { gate: { position: [0, 3, 12], target: [0, 1, 17], fov: 50 } } as never,
    castAt: (id) => {
      const c = cast.find((m) => m.id === id)!
      return { x: c.x, y: c.y ?? 0, z: c.z, ry: c.ry, height: c.height }
    },
    circleOn: () => {},
    overlook: () => null,
    drifting: false,
    isAshore: () => false,
    setDrift: async () => {},
    bodyCue: () => {},
    smile: () => {},
    setStaffLights: () => {},
    clearEffects: () => {},
    effect: async () => {},
    faceCast: (id, to) => {
      events.push(`face:${id}`)
      faced.push({ id, to })
      const c = cast.find((m) => m.id === id)!
      if (typeof to === "number") c.ry = (to * Math.PI) / 180
      else if (typeof to === "string") {
        const t = cast.find((m) => m.id === to)!
        c.ry = Math.atan2(t.x - c.x, t.z - c.z)
      } else {
        c.ry = Math.atan2(to[0] - c.x, to[1] - c.z)
      }
    },
    lookCast: (id, to) => {
      looked.push({ id, to })
    },
    sameRoom: () => true,
    isDown: () => false,
    isLow: () => false,
    isOnStage: () => true,
    keepObject: () => {},
    guard: () => {},
    moveCast: async () => {},
    onShotChange: () => () => {},
    placeCast: () => {},
    point: (p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : { x: 0, z: 0 }) as never,
    prop: async () => {},
    handTo: () => {},
    reach: () => ({ blocked: false, short: false, distance: 10, x: 10, z: 10 }) as never,
    readyWeapon: () => true,
    route: (_id, to) => [{ x: to.x, z: to.z }] as never,
    sees: () => true,
    setDown: () => {},
    setLow: () => {},
    setOnStage: () => {},
    setTurn: () => {},
    shot: (which, opts) => {
      events.push("shot")
      shotsCalled.push({ which, opts })
      return true
    },
    shotSettled: () => Promise.resolve(),
    steered: false,
    react: () => {},
    sound: () => {},
  }

  const c = new StageChoreographer(
    stage,
    { onProwlingChange: () => {}, onHandedOver: () => {}, onActiveShotChange: () => {}, onError: () => {} },
    { timers: { establishMs: 20, revealMs: 10, fallMs: 10, fxSettleMs: 10, listenLagMs: 15 } }
  )

  const paragraphs: ChoreographyParagraph[] = [
    { text: "The line waits outside Kordavos.", beats: [{ kind: "narration", by: by("intro"), text: "The line waits outside Kordavos." }] },
    {
      text: '"Stand with me at the gate?"',
      beats: [{ kind: "line", by: by("reply", "poppen"), speaker: "poppen", to: "thalbern", text: "Stand with me at the gate?" }],
    },
  ]

  const snap = (overrides: Partial<ChoreographySnapshot>): ChoreographySnapshot => ({
    turnId: "t1",
    shown: {
      adventureId: "welcome-to-kordavos",
      encounterId: "the-gates-of-kordavos",
      characters: cast.map((m) => ({ id: m.id, name: m.id, type: "pc" as const })),
    },
    isSameTurnAsShown: true,
    priorCharacters: undefined,
    reading: true,
    paragraph: 0,
    started: true,
    heard: Number.POSITIVE_INFINITY,
    holding: false,
    actorId: "thalbern",
    actorCastId: "thalbern",
    ringedCastId: "thalbern",
    openingAt: -1,
    heroes: ["thalbern", "lyra", "poppen"],
    text: paragraphs.map((p) => p.text),
    paragraphs,
    earlierBeats: [] as StoryBeat[],
    beatsView: null,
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
  })

  // Paragraph 0: intro narration — nobody turned yet.
  c.sync(snap({ paragraph: 0 }))
  assert.equal(faced.length, 0)

  // Paragraph 1: Poppen speaks to Thalbern -> Poppen turns immediately BEFORE the camera shot, Thalbern reacts after listenLagMs.
  events.length = 0
  c.sync(snap({ paragraph: 1, lead: "poppen" }))
  const faceIdx = events.indexOf("face:poppen")
  const shotIdx = events.indexOf("shot")
  assert.ok(faceIdx >= 0 && shotIdx > faceIdx, `expected Poppen to turn before camera shot, got ${events.join(",")}`)
  assert.equal(faced.some((f) => f.id === "thalbern"), false, "listener waits for reaction lag during live reading")

  await new Promise((r) => setTimeout(r, 30))
  assert.ok(faced.some((f) => f.id === "thalbern" && f.to === "poppen"), "Thalbern turns to face Poppen after reaction lag")
  assert.ok(looked.some((l) => l.id === "thalbern" && l.to === "poppen"), "Thalbern gazes at Poppen")

  // Reading ends -> prompt card opens for Thalbern -> conversational two-shot frames both from open plaza side (z < 16.5).
  shotsCalled.length = 0
  c.sync(snap({ reading: false, paragraph: 1 }))
  assert.equal(shotsCalled.length, 1)
  const actorShot = shotsCalled[0].which as { position?: [number, number, number]; target?: [number, number, number] }
  assert.ok(Array.isArray(actorShot.position), "close conversational partner triggers explicit 3/4 two-shot instead of single subject shot")
  assert.ok(actorShot.position[2] < 16.5, `camera should stand on open plaza side (z < 16.5), got z=${actorShot.position[2].toFixed(2)}`)
  assert.deepEqual((shotsCalled[0].opts as { follow?: string[] })?.follow, ["thalbern", "poppen"])

  // Verify conversationalActorShot directly rejects blocked/too-far pairs.
  assert.ok(conversationalActorShot(stage, "thalbern", "poppen"))
  assert.equal(conversationalActorShot(stage, "thalbern", "thalbern"), null)

  // Rewind back to paragraph 0 -> both Thalbern and Poppen return immediately to staging homeRy (180 deg) and neutral gaze.
  faced.length = 0
  looked.length = 0
  c.sync(snap({ reading: true, paragraph: 0 }))
  assert.ok(faced.some((f) => f.id === "poppen" && f.to === 180))
  assert.ok(faced.some((f) => f.id === "thalbern" && f.to === 180))
  assert.ok(looked.some((l) => l.id === "thalbern" && l.to === null))

  c.dispose()
})

test("one who walks up to a crate or a person turns to it, and to nothing they did not come for", () => {
  const facing = (faces?: string) =>
    resolveCastFacings({
      cast: gatesCast(),
      paragraphs: [{ text: "Lyra crosses to it.", beats: [{ kind: "move", by: by("reply", "lyra"), character: "lyra", path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], ...(faces ? { faces } : {}) }] }],
      reading: false,
      paragraph: 0,
      heard: Number.POSITIVE_INFINITY,
      castOf: (id) => (gatesCast().some((member) => member.id === id) ? id : undefined),
      isOnStage: () => true,
      isDown: () => false,
      isHiddenCast: () => false,
      sameRoom: () => true,
      hasMark: (id) => id === "crate",
    }).get("lyra")
  assert.equal(facing("crate")?.body, "crate")
  assert.equal(facing("thalbern")?.gaze, "thalbern")
  assert.equal(facing("nowhere")?.body, null)
  assert.equal(facing()?.body, null)
})
