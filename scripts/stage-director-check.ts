// Checks the stage's director (packages/stage/src/director.ts) and the reading of a turn's story into its moments
// (apps/desktop/src/moments.ts): each kind of moment gets the take it should, and the grammar holds across a turn.
import assert from "node:assert/strict"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { compose, type Moment, planTakes } from "@d20/stage/director"
import type { CastMember } from "@d20/stage/figures/standees"
import { Batch, box as addBox } from "@d20/stage/kit/geometry"
import { createRand } from "@d20/stage/kit/rng"
import { createShared } from "@d20/stage/materials/atmosphere"
import { createMaterialLibrary } from "@d20/stage/materials/library"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { bodiesHide, bodyGap, bodyPoints, measureBody, setBack } from "@d20/stage/spec/body"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { resolveCast } from "@d20/stage/spec/resolve"
import { auditShotSightline, buildSight, inRoom, roomAt, roomContaining, viewCost } from "@d20/stage/spec/sight"
import { stagingSpecSchema } from "@d20/stage/spec/staging"
import { clearView } from "@d20/stage/spec/view"
import { reachOver } from "@d20/stage/spec/walk"
import * as THREE from "three"
import { storyMoments, toneOf } from "../apps/desktop/src/moments"
import { asPlayed } from "./stage-played"

const member = (id: string, x: number, z: number, ry: number, height = 1.75, voice?: "beast"): CastMember => ({
  id,
  name: id,
  role: "",
  height,
  art: { front: "/stage/x.png" },
  x,
  z,
  ry,
  walking: false,
  walk: 0,
  stride: 0,
  voice,
})
// Hero and foe face each other four metres apart, a bear off to the side.
const cast = [member("hero", 0, 0, 0), member("foe", 0, 4, Math.PI), member("bear", 6, 4, -Math.PI / 2, 2.6, "beast")]
const ctx = { cast }
const shoot = (m: Moment, seed = "t") => {
  const [plan] = planTakes([m], seed)
  const take = compose(plan!, ctx)
  assert.ok(take, `no take for ${m.kind}`)
  return take
}
let checks = 0
const check = (name: string, fn: () => void) => {
  fn()
  checks++
  console.log(`ok ${name}`)
}

check("no fight is shot from inside a drake or through it", () => {
  // Nine metres from nose to tail and three tall, its neck and head over its front feet: the forest drake.
  const body = measureBody([-4.4, -3.5, -2.6, -1.7, -0.7, 0.2, 1.1, 2, 2.9, 4.4].flatMap((z) => [-0.7, 0.7].flatMap((x) => [[x, z > 3 ? 2.2 : 0.9, z], [x, z > 2 ? 2.9 : 2, z]] as const)), 3)!
  assert.ok(body, "a drake is long")
  assert.equal(measureBody([[-0.4, 0, -0.2], [0.4, 1.8, 0.2]], 1.8), undefined, "a person is not")
  // In a fight it is drawn back, so a hero a step from its mark is at its jaws and not under its belly.
  const close = member("near", 0, 1.5, Math.PI)
  const stood = { ...member("drake", 0, 0, 0, 3, "beast"), body }
  const back = setBack(stood, () => false)
  assert.ok(bodyGap(stood, [close.x, 1, close.z]) < 0.3 && bodyGap({ ...stood, back }, [close.x, 1, close.z]) > 0.3)
  // A wall behind it stops it short.
  const walled = setBack(stood, (p) => p[2] < -6)
  assert.ok(walled > 0 && walled < back, `drawn back ${walled} of ${back}`)
  const open = buildSight([], {}, [-30, -30, 30, 30])
  const box = { min: [-30, 0.3, -30], max: [30, 12, 30] }
  for (const [x, z, set] of [[0, 6.5, 0], [3, 4, 0], [-3, 1, 0], [2.5, -3, 0], [0, 9, 0], [0, 1.6, back], [1.8, 0.4, back], [-1.8, -0.5, back], [0, 6, back]] as const) {
    const drake = { ...stood, back: set }
    const hero = member("hero", x, z, Math.atan2(-x, -z))
    const fight = [drake, hero, member("friend", x + 1.5, z + 2, Math.PI)]
    const moments: Moment[] = [
      ...(["hit", "miss", "crit", "fumble"] as const).flatMap((outcome): Moment[] => [
        { kind: "windup", actor: "drake", target: "hero", outcome },
        { kind: "strike", actor: "hero", target: "drake", outcome },
        { kind: "strike", actor: "drake", target: "hero", outcome },
        { kind: "spell", actor: "hero", target: "drake", outcome },
      ]),
      { kind: "check", actor: "hero", success: false, natural: 4 },
      { kind: "spell", actor: "drake", area: true, outcome: "hit" },
      { kind: "down", victim: "hero" },
    ]
    for (const plan of planTakes(moments, `${x}:${z}`)) {
      const take = compose(plan!, { cast: fight })!
      const ids = [...("subject" in take.shot ? [take.shot.subject] : []), ...take.follow]
      const at = clearView({ shot: take.shot, cast: fight, ids, sight: open, box, aspect: 1.78 }).shot.position
      const seen = fight.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, seen: { ...c, points: bodyPoints(c) } }))
      assert.ok(bodyGap(drake, at) >= 0.9, `${take.label} at ${x},${z} stands ${bodyGap(drake, at).toFixed(2)} m off the drake`)
      assert.ok(bodiesHide([drake], at, seen) <= 0.3, `${take.label} at ${x},${z} looks through the drake`)
    }
  }
})
check("a crit cuts in and lands hard", () => {
  const t = shoot({ kind: "strike", actor: "hero", target: "foe", outcome: "crit" })
  assert.equal(t.cut, true)
  assert.equal(t.impact?.on, "land")
  assert.equal(t.impact?.shake, 1)
  assert.ok((t.move?.push ?? 0) > 0.1)
  assert.ok(t.move?.roll)
})
check("a crit's blow hangs for a beat, and a plain hit's does not", () => {
  assert.ok((shoot({ kind: "strike", actor: "hero", target: "foe", outcome: "crit" }).impact?.slow ?? 0) > 0)
  assert.equal(shoot({ kind: "strike", actor: "hero", target: "foe", outcome: "hit" }).impact?.slow, undefined)
})
check("the party's 20 takes the light as the die lands, and a foe's does not", () => {
  const ours = shoot({ kind: "check", actor: "hero", success: true, natural: 20, ours: true })
  assert.equal(ours.label, "natural 20")
  assert.equal(ours.light?.on, "hero")
  // The jolt comes with the light, not before the die has landed.
  assert.equal(ours.impact?.delay, ours.light?.delay)
  assert.ok((ours.light?.delay ?? 0) >= 1)
  const theirs = shoot({ kind: "check", actor: "foe", success: true, natural: 20 })
  assert.equal(theirs.label, "natural 20")
  assert.equal(theirs.light, undefined)
  assert.equal(shoot({ kind: "windup", actor: "hero", target: "foe", outcome: "crit", ours: true }).light?.on, "hero")
  assert.equal(shoot({ kind: "windup", actor: "foe", target: "hero", outcome: "crit" }).light, undefined)
  assert.equal(shoot({ kind: "deathSave", hero: "hero", success: true, fate: "revived" }).light?.on, "hero")
})
check("a 20 that still fails its check is a check failed", () => {
  // SRD 5.2.1: a 20 on a check or a save is no success of itself.
  const t = shoot({ kind: "check", actor: "hero", success: false, natural: 20, ours: true })
  assert.equal(t.label, "check failed")
  assert.equal(t.light, undefined)
})
check("a plain hit snaps and jolts less", () => {
  const t = shoot({ kind: "strike", actor: "hero", target: "foe", outcome: "hit" })
  assert.equal(t.cut, false)
  assert.equal(t.ease, "snap")
  assert.ok((t.impact?.shake ?? 0) < 1)
})
check("a miss is side on, with no jolt", () => {
  const t = shoot({ kind: "strike", actor: "hero", target: "foe", outcome: "miss" })
  assert.equal(t.impact, undefined)
  assert.ok("position" in t.shot)
  // The camera stands off the line between them.
  if ("position" in t.shot) assert.ok(Math.abs(t.shot.position[0]) > 2)
})
check("a death lifts away after the fall", () => {
  const t = shoot({ kind: "kill", victim: "foe", killer: "hero" })
  assert.ok((t.move?.rise ?? 0) > 2)
  assert.ok((t.move?.push ?? 0) < 0)
  assert.ok((t.move?.delay ?? 0) > 0.5)
  assert.equal(t.cut, true)
})
check("a monster comes on from low", () => {
  const t = shoot({ kind: "entrance", who: "bear", monster: true, from: [14, 4], home: [6, 4] })
  assert.ok("position" in t.shot && t.shot.position[1] < 1)
  assert.equal(t.cut, true)
})
check("a monster that prowls on is one long take from low that holds its ground", () => {
  const t = shoot({ kind: "entrance", who: "bear", monster: true, from: [14, 4], home: [6, 4], speed: 0.45 })
  assert.equal(t.label, "monster prowls in")
  assert.equal(t.planted, true)
  assert.ok((t.move?.seconds ?? 0) >= 8 / 0.45)
  assert.ok((t.move?.push ?? 0) > 0)
  assert.ok("position" in t.shot && t.shot.position[1] < 1 && t.shot.position[0] < 6)
  assert.ok(Math.abs(t.shot.orbit ?? 0) > 0 && Math.abs(t.shot.orbit ?? 0) < 3)
  assert.ok(!t.impact && !t.move?.roll)
})
check("a tense line pushes in close and tilts", () => {
  const t = shoot({ kind: "line", speaker: "foe", listener: "hero", tone: "tense" })
  assert.ok("subject" in t.shot && t.shot.distance < 2.5 && t.shot.fov <= 34)
  assert.ok(t.move?.roll)
  assert.ok((t.move?.push ?? 0) >= 0.12)
})
check("a quiet word is over the listener's shoulder", () => {
  const t = shoot({ kind: "line", speaker: "foe", listener: "hero", tone: "calm" })
  assert.ok("position" in t.shot)
  if ("position" in t.shot) assert.ok(t.shot.position[2] < 0, "behind the hero, looking at the foe")
  assert.equal(t.move?.roll, undefined)
})
check("no shot over the shoulder with someone standing in the look", () => {
  const crowd = [...cast, member("guard", 0, 3, Math.PI)]
  const [plan] = planTakes([{ kind: "line", speaker: "foe", listener: "hero", tone: "calm" }], "t")
  const t = compose(plan!, { cast: crowd })
  assert.notEqual(t?.label, "over the shoulder")
})
check("a spell across a cabin keeps the camera inside its walls", () => {
  // Walls two metres either side of the pair: a spot beyond them is not clear.
  const [plan] = planTakes([{ kind: "spell", actor: "hero", target: "foe", outcome: "hit" }], "t")
  const t = compose(plan!, { cast, clear: (_from, at) => Math.abs(at.x) < 2 })
  assert.ok(t && "position" in t.shot && Math.abs(t.shot.position[0]) < 2)
})
check("a spell in a cabin keeps the seal in view when the walls rule out every side shot", () => {
  const [plan] = planTakes([{ kind: "spell", actor: "hero", target: "foe", outcome: "hit" }], "t")
  const t = compose(plan!, { cast: [member("hero", 0, 0, 0), member("foe", 0, 1.7, Math.PI, 1.92)], sees: () => false })
  assert.ok(t && "position" in t.shot)
  const { position, target, fov } = t.shot
  assert.ok(Math.abs(position[0]) <= 1.8)
  const lens = new THREE.PerspectiveCamera(fov, 1.6, 0.1, 50)
  lens.position.set(...position)
  lens.lookAt(...target)
  lens.updateMatrixWorld()
  const seal = new THREE.Vector3(0, 1.92 + 0.35 + 0.33, 1.7).project(lens)
  assert.ok(Math.abs(seal.x) < 1 && Math.abs(seal.y) < 1)
})
check("a spell at a mark frames the caster and the crate from a clear side", () => {
  const [plan] = planTakes([{ kind: "spell", actor: "lyra", point: [5.2, -1.3], outcome: "hit" }], "pier")
  const t = compose(plan!, {
    cast: [member("lyra", 5, 0.15, 0)],
    sees: (lens, _height, spots) => spots[0].x === 5 || lens.position[0] < 5,
  })
  assert.ok(t && "position" in t.shot && t.shot.position[0] < 5)
  assert.equal(t.shot.target[0], 5.1)
  assert.ok(Math.abs(t.shot.target[2] + 0.575) < 1e-6)
})
check("a party split across the set gets no establishing shot", () => {
  const [together] = planTakes([{ kind: "establish", party: ["hero", "foe"] }], "t")
  assert.ok(compose(together!, ctx))
  const split = [...cast, member("scout", 20, 9, 0)]
  const [apartPlan] = planTakes([{ kind: "establish", party: ["hero", "scout"] }], "t")
  assert.equal(compose(apartPlan!, { cast: split }), null)
})
check("a tense line and a quiet one look different", () => {
  const a = shoot({ kind: "line", speaker: "foe", listener: "hero", tone: "tense" })
  const b = shoot({ kind: "line", speaker: "foe", listener: "hero", tone: "calm" })
  assert.notEqual(a.label, b.label)
  assert.notDeepEqual(a.shot, b.shot)
})
check("shot and reverse shot keep the same side of the line", () => {
  const plans = planTakes(
    [
      { kind: "line", speaker: "foe", listener: "hero", tone: "calm" },
      { kind: "line", speaker: "hero", listener: "foe", tone: "calm" },
    ],
    "turn-1"
  )
  const [a, b] = plans.map((p) => compose(p!, ctx)!)
  assert.ok("position" in a.shot && "position" in b.shot)
  if (!("position" in a.shot && "position" in b.shot)) return
  // Hero and foe stand on x = 0. Both cameras stand off to the same side of that line.
  assert.equal(Math.sign(a.shot.position[0]), Math.sign(b.shot.position[0]))
})
check("the same framing twice gets a variant", () => {
  const m: Moment = { kind: "check", actor: "hero", success: true, natural: 12 }
  const [p, q] = planTakes([m, m], "seed")
  assert.equal(q!.variant, p!.variant + 1)
})
check("every player sees the same takes", () => {
  const ms: Moment[] = [
    { kind: "windup", actor: "hero", target: "foe", outcome: "hit" },
    { kind: "strike", actor: "hero", target: "foe", outcome: "hit" },
  ]
  assert.deepEqual(planTakes(ms, "turn-9"), planTakes(ms, "turn-9"))
})
check("tones", () => {
  assert.equal(toneOf("Come closer.", "whispered", false), "hushed")
  assert.equal(toneOf("Get down!", "shouting", false), "loud")
  assert.equal(toneOf("You will regret this.", "coldly", false), "tense")
  assert.equal(toneOf("Welcome, travellers.", undefined, false), "calm")
  assert.equal(toneOf("Welcome, travellers.", undefined, true), "tense")
})
check("a crit roll and the blow after it read as a crit", () => {
  const by = { step: "roll" as const, character: "h" }
  const paragraphs: { beats: StoryBeat[] }[] = [
    { beats: [{ kind: "roll", by, character: "h", name: "Hero", check: "Attack", natural: 20, total: 25, dc: 13, success: true, attack: { target: "f", critical: true } }] },
    { beats: [{ kind: "narration", by, text: "The blade bites deep." }] },
  ]
  const ids: Record<string, string> = { h: "hero", f: "foe" }
  const moments = storyMoments(paragraphs, {
    castOf: (id) => (id ? ids[id] : undefined),
    big: () => false,
    killed: () => [],
    dropped: () => [],
    arriving: () => undefined,
    effects: (i) => (i === 1 ? [{ actor: "hero", target: "foe", kind: "slash", miss: false }] : []),
    party: ["hero"],
  })
  assert.deepEqual(moments[0], { kind: "windup", actor: "hero", target: "foe", outcome: "crit", ours: true })
  assert.deepEqual(moments[1], { kind: "strike", actor: "hero", target: "foe", outcome: "crit", ranged: false })
})

// Build an enclosed 3D room (4 walls + low ceiling) in the sight grid so we can machine-check wall occlusion and
// outside-wall camera framing without a GPU.
function enclosedRoomSight(box: readonly [number, number, number, number, number, number]) {
  const [x0, y0, z0, x1, y1, z1] = box
  const t = 0.35
  const h = y1 - y0
  const w = x1 - x0
  const d = z1 - z0
  const wallMat = new THREE.MeshBasicMaterial()
  wallMat.name = "wall"
  const batch = new Batch()
  // Four walls + ceiling slab.
  addBox(batch, wallMat, x0 - t / 2, y0 + h / 2, (z0 + z1) / 2, t, h, d + t * 2)
  addBox(batch, wallMat, x1 + t / 2, y0 + h / 2, (z0 + z1) / 2, t, h, d + t * 2)
  addBox(batch, wallMat, (x0 + x1) / 2, y0 + h / 2, z0 - t / 2, w + t * 2, h, t)
  addBox(batch, wallMat, (x0 + x1) / 2, y0 + h / 2, z1 + t / 2, w + t * 2, h, t)
  addBox(batch, wallMat, (x0 + x1) / 2, y1 + t / 2, (z0 + z1) / 2, w + t * 2, t, d + t * 2)
  const sight = buildSight(batch.entries(), { wall: { type: "masonry", a: "#555555", b: "#555555", c: "#555555" } }, [x0 - 8, z0 - 8, x1 + 8, z1 + 8])
  wallMat.dispose()
  return sight
}

check("machine sight-line audit catches outside-wall, in-wall, and wall-occluded shots", () => {
  const roomBox = [-2.5, 0, -3.5, 2.5, 2.8, 3.5] as const
  const sight = enclosedRoomSight(roomBox)
  const rooms = [{ box: roomBox }]
  const subject = { x: 0, z: 0, height: 1.75 }

  // Outside the east wall looking through it.
  const outside = auditShotSightline(sight, { position: [5, 1.5, 0], target: [0, 1.2, 0], fov: 45, aspect: 1.6 }, [subject], rooms)
  assert.equal(outside.ok, false)
  assert.equal(outside.outsideRoom, true)
  assert.ok(outside.hidden > 0.2)

  // Embedded inside the east wall.
  const inWall = auditShotSightline(sight, { position: [2.65, 1.5, 0], target: [0, 1.2, 0], fov: 45, aspect: 1.6 }, [subject], rooms)
  assert.equal(inWall.ok, false)
  assert.equal(inWall.inSolid, true)

  // Inside the room with a clear view.
  const clear = auditShotSightline(sight, { position: [1.5, 1.5, 2], target: [0, 1.2, 0], fov: 45, aspect: 1.6 }, [subject], rooms)
  assert.equal(clear.ok, true)
  assert.equal(clear.inSolid, false)
  assert.equal(clear.outsideRoom, false)
  assert.equal(clear.hidden, 0)
})

check("every director moment in a tight enclosed room stays inside its walls and clear of occlusion", () => {
  const roomBox = [-2.5, 0, -3.5, 2.5, 2.8, 3.5] as const
  const sight = enclosedRoomSight(roomBox)
  const rooms = [{ box: roomBox }]
  const camBox = { min: [-10, 0.3, -10], max: [10, 12, 10] }
  // Two figures inside a tight room, one close to a wall.
  const indoorCast = [member("hero", -1.4, -1.2, 0.3), member("foe", 1.1, 1.2, -2.5)]
  const indoorCtx = {
    cast: indoorCast,
    clear: (_from: CastMember, at: { x: number; z: number }) => inRoom([at.x, 1.4, at.z], roomBox, 0.35),
    sees: (lens: { position: [number, number, number]; target: [number, number, number]; fov: number }, height: number, spots: { x: number; z: number }[]) => {
      const room = roomContaining(rooms, spots)
      if (room && !inRoom(lens.position, room)) return false
      const v = viewCost(sight, { ...lens, aspect: 1.6 }, spots.map((p) => ({ x: p.x, z: p.z, height })))
      return roomAt(sight, lens.position[0], lens.position[1], lens.position[2], 0.4) && v.hidden <= 0.15 && v.cover <= 0.25
    },
  }
  const moments: Moment[] = [
    { kind: "establish", party: ["hero", "foe"] },
    { kind: "line", speaker: "hero", listener: "foe", tone: "calm" },
    { kind: "line", speaker: "foe", listener: "hero", tone: "tense" },
    { kind: "line", speaker: "hero", listener: "foe", tone: "hushed" },
    { kind: "line", speaker: "foe", listener: "hero", tone: "loud" },
    { kind: "windup", actor: "hero", target: "foe", outcome: "crit", ours: true },
    { kind: "windup", actor: "hero", target: "foe", outcome: "fumble" },
    { kind: "strike", actor: "hero", target: "foe", outcome: "hit" },
    { kind: "strike", actor: "hero", target: "foe", outcome: "crit" },
    { kind: "strike", actor: "hero", target: "foe", outcome: "miss" },
    { kind: "spell", actor: "hero", target: "foe", outcome: "hit" },
    { kind: "spell", actor: "hero", area: true, outcome: "hit" },
    { kind: "kill", victim: "foe", killer: "hero" },
    { kind: "down", victim: "hero" },
    { kind: "deathSave", hero: "hero", success: true },
    { kind: "check", actor: "hero", success: true, natural: 20, ours: true },
    { kind: "check", actor: "hero", success: false, natural: 1 },
    { kind: "heal", actor: "hero" },
    { kind: "exit", who: "hero" },
    { kind: "introduction", who: "hero" },
    { kind: "action", actor: "hero", target: "foe" },
  ]
  for (const plan of planTakes(moments, "indoor")) {
    const take = compose(plan!, indoorCtx)
    if (!take) continue
    const ids = [
      ...("subject" in take.shot ? [take.shot.subject] : "subjects" in take.shot ? take.shot.subjects : []),
      ...take.follow,
    ]
    const resolved = clearView({ shot: take.shot, cast: indoorCast, ids, sight, box: camBox, rooms, aspect: 1.6 })
    const figures = ids.map((id) => indoorCast.find((c) => c.id === id)!).map((m) => ({ x: m.x, z: m.z, y: m.y, height: m.height }))
    const audit = auditShotSightline(
      sight,
      { position: resolved.shot.position as [number, number, number], target: resolved.shot.target as [number, number, number], fov: resolved.shot.fov, aspect: 1.6 },
      figures,
      rooms
    )
    assert.ok(audit.ok, `${take.label} (${plan!.moment.kind}) failed sight-line audit: ${audit.reasons.join(", ")}`)
  }
})

async function checkRealInteriors() {
  for (const stagingKey of ["welcome-to-kordavos/the-dragonbone-inn", "covert-cargo/battle-on-the-boat"] as const) {
    const staging = stagingSpecSchema.parse(await STAGINGS[stagingKey]())
    const set = parseSet(await asPlayed(await SETS[staging.set as keyof typeof SETS]()))
    const shared = createShared()
    const lib = createMaterialLibrary(set.materials, shared, createRand(set.seed))
    const built = buildSetGeometry(set, lib)
    lib.dispose()
    shared.noiseMap.value.dispose()
    shared.cobbleMap.value?.dispose()
    const cast = resolveCast(set, staging)
    const indoor = cast.filter((c) => roomContaining(set.rooms, [c]))
    assert.ok(indoor.length >= 2, `${stagingKey}: expected at least 2 indoor cast members`)
    const [a, b] = indoor
    const dctx = {
      cast,
      clear: (from: CastMember, at: { x: number; z: number }) => !reachOver(built.footprints, from, at, Math.hypot(at.x - from.x, at.z - from.z) + 0.1).blocked,
      sees: (lens: { position: [number, number, number]; target: [number, number, number]; fov: number }, height: number, spots: { x: number; z: number }[]) => {
        const room = roomContaining(set.rooms, spots)
        if (room && !inRoom(lens.position, room)) return false
        const v = viewCost(built.sight, { ...lens, aspect: 1.6 }, spots.map((p) => ({ x: p.x, z: p.z, height })))
        return roomAt(built.sight, lens.position[0], lens.position[1], lens.position[2], 0.4) && v.hidden <= 0.15 && v.cover <= 0.25
      },
    }
    const moments: Moment[] = [
      { kind: "establish", party: [a.id, b.id] },
      { kind: "line", speaker: a.id, listener: b.id, tone: "calm" },
      { kind: "line", speaker: b.id, listener: a.id, tone: "tense" },
      { kind: "strike", actor: a.id, target: b.id, outcome: "hit" },
      { kind: "strike", actor: a.id, target: b.id, outcome: "crit" },
      { kind: "check", actor: a.id, success: false, natural: 1 },
      { kind: "down", victim: a.id },
      { kind: "deathSave", hero: a.id, success: true },
      { kind: "exit", who: a.id },
      { kind: "introduction", who: a.id },
    ]
    for (const plan of planTakes(moments, stagingKey)) {
      const take = compose(plan!, dctx)
      if (!take) continue
      const ids = [
        ...("subject" in take.shot ? [take.shot.subject] : "subjects" in take.shot ? take.shot.subjects : []),
        ...take.follow,
      ]
      const resolved = clearView({ shot: take.shot, cast, ids, sight: built.sight, box: set.camera, rooms: set.rooms, aspect: 1.6 })
      const figures = ids.map((id) => cast.find((c) => c.id === id)!).map((m) => ({ x: m.x, z: m.z, y: m.y, height: m.height, down: m.down }))
      const audit = auditShotSightline(
        built.sight,
        { position: resolved.shot.position as [number, number, number], target: resolved.shot.target as [number, number, number], fov: resolved.shot.fov, aspect: 1.6 },
        figures,
        set.rooms
      )
      assert.ok(audit.ok, `${stagingKey} ${take.label} failed: ${audit.reasons.join(", ")}`)
    }
    checks++
    console.log(`ok real interior wall-occlusion check: ${stagingKey}`)
  }
}

void checkRealInteriors().then(
  () => {
    console.log(`${checks} checks passed`)
  },
  (err) => {
    console.error(err)
    process.exit(1)
  }
)
