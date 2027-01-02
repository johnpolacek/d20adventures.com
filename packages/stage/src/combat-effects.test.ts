import assert from "node:assert/strict"
import test, { type TestContext } from "node:test"
import { AnimationClip, BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, PointLight, type ShaderMaterial, Vector3 } from "three"
import { Effects } from "./effects"
import { ContactHolds, HIT_STOP } from "./figures/contact"
import { Models } from "./figures/models"
import { AFTERMATH_TIER, type AftermathSpec, MagicLayer, natureResidue, WEAR } from "./lasting-magic"
import { SimTimers } from "./sim-timers"
import { BODY } from "./spec/walk"
import { DUST_SECONDS, RESIDUE_STYLE } from "./spell-vfx"
import { DODGE_AHEAD, KNOCKBACK, Stage } from "./stage"

// Contact audit inspired by Meng To's Game VFX (MIT, see .agents/skills/d20-combat-effects).
// Use Stage's real targeting and Effects clock. Observe the events sent to sound,
// the reaction requested of the figure and the contact sent back to the story.
function encounter(t: TestContext) {
  let frame = 0
  const hits: [number, string][] = []
  const contacts: [number, string][] = []
  const cues: [number, string, string, boolean][] = []
  const flashes: number[] = []
  const impactPoints: Vector3[] = []
  const blocks: number[] = []
  const wards: number[] = []
  const bodies: [number, string, string][] = []
  const finishes: [number, string][] = []
  const down = new Set<string>()
  const holds = new ContactHolds()
  const effectTimers = new SimTimers()
  const effects = new Effects({
    camera: new PerspectiveCamera(),
    hit: id => hits.push([frame, id]),
    impact: ({ worldPos }) => {
      flashes.push(frame)
      impactPoints.push(worldPos.clone())
    },
    event: e => {
      if (e.type === "effect") cues.push([frame, e.kind, e.phase, e.struck])
    },
  })
  const magic = new MagicLayer(() => undefined, () => 0)
  t.after(() => {
    magic.clearAftermath()
    effects.dispose()
  })
  const idle = [...effects.group.children]
  effects.group.addEventListener("childadded", ({ child }) => {
    if (child.name === "weapon:block") blocks.push(frame)
    if (child.name === "ward:ripple") wards.push(frame)
    if (child.name.startsWith("finish:")) finishes.push([frame, child.name.slice(7)])
  })
  const stage: Stage = Object.assign(Object.create(Stage.prototype), {
    effects, magic, motion: true, lifecycle: { isDisposed: false }, footprints: [], moves: new Map(), shoves: new Map(),
    cast: ["caster", "guard", "scout"].map((id, i) => ({ id, x: i * 4, z: 0, height: 1.8 })),
    standees: { offstage: new Set(), down, lay: (id: string, on: boolean) => on ? down.add(id) : down.delete(id) },
    floor: { sample: () => null },
    models: { moveFor: () => null, act: () => 0, attackWith: () => null, active: () => true, settle() {}, holds, look: (_id: string, named: string) => named, ownWeapon: () => undefined },
    effectTimers, effectGen: 0, reeling: new Map(), jolts: [], endMending() {},
    combatCamera: { clear() {}, follow() {} }, pipeline: { impact: { reset() {} } },
    hit: (id: string) => hits.push([frame, id]),
    landed() {},
    body: (id: string, act: string) => bodies.push([frame, id, act]),
  })
  const options = { cinematic: false, onContact: (id: string) => contacts.push([frame, id]) }
  async function advance(frames: number) {
    for (let i = 0; i < frames; i++) {
      frame++
      effectTimers.tick(1 / 60)
      effects.update(1 / 60)
      // Flight completion starts the impact in a promise continuation.
      await Promise.resolve()
    }
  }
  function checkIdle() {
    assert.equal(effects.hasActive(), false)
    assert.equal(effects.light.intensity, 0)
    assert.deepEqual(effects.group.children, idle)
  }
  return { stage, effects, magic, options, advance, checkIdle, holds, bodies, finishes, hits, contacts, cues, flashes, impactPoints, blocks, wards }
}

for (const outcome of ["hit", "miss", "block", "cancel"] as const) {
  test(`fire bolt ${outcome} agrees across contact, flash, reaction and sound event`, async t => {
    const e = encounter(t)
    const done = e.stage.effect("bolt", "caster", "guard", "fire", {
      ...e.options, miss: outcome === "miss" || outcome === "block", blocked: outcome === "block",
      signature: { motion: "flight", mark: "flame", count: 4 },
    })
    await e.advance(6)
    if (outcome === "cancel") e.effects.clear()
    await e.advance(120)
    await done

    // At 14.5 m/s a 4 m shot arrives on frame 17. A miss travels past the guard.
    const arrival = outcome === "miss" ? 22 : 17
    const hit = outcome === "hit"
    const expected = hit ? [[arrival, "guard"]] : []
    assert.deepEqual(e.contacts, expected)
    assert.deepEqual(e.hits, expected)
    assert.deepEqual(e.blocks, outcome === "block" ? [arrival] : [])
    assert.deepEqual(e.wards, [])
    assert.deepEqual(e.flashes, outcome === "cancel" ? [] : [arrival])
    assert.deepEqual(e.cues, outcome === "cancel"
      ? [[0, "bolt", "start", true]]
      : [[0, "bolt", "start", hit], [arrival, "bolt", "land", hit]])
    e.checkIdle()
  })
}

// A cut or a bolt that lands half a second in, and the frame the guard moves for it.
for (const [what, kind, blocked, expected] of [
  ["slips a cut before it lands", "slash", undefined, Math.ceil((0.5 - DODGE_AHEAD) * 60)],
  ["blocks a cut as it lands", "slash", true, 30],
  ["dodges a bolt as it is loosed", "bolt", undefined, 30],
] as const) {
  test(`whoever a blow misses ${what}`, async t => {
    const e = encounter(t)
    let frame = 0
    const moved: [number, string, string][] = []
    Object.assign((e.stage as unknown as { models: object }).models, {
      moveFor: (id: string) => id === "caster" ? "Cast" : null,
      attackWith: () => 0.5,
      handAt: () => null,
      act: (id: string, clip: string) => {
        if (id === "caster") return 0.5
        moved.push([frame, id, clip])
        return 0
      },
    })
    const done = e.stage.effect(kind, "caster", "guard", undefined, { ...e.options, miss: true, blocked, using: kind === "slash" ? "Longsword" : undefined })
    while (frame < 120) {
      frame++
      await e.advance(1)
      await Promise.resolve()
    }
    await done
    assert.deepEqual(moved, [[expected, "guard", blocked ? "Block" : "Sidestep"]])
    assert.deepEqual(e.contacts, [])
    e.checkIdle()
  })
}

test("an archer whose stat block names a shortsword looses an arrow, and the blow lands as it was rolled", async t => {
  const e = encounter(t)
  const struck: unknown[][] = []
  // An arrow's glow is drawn on a page, and there is none here.
  Object.assign(e.effects, { play: async (kind: string, _from: object, to: { contact: () => void }) => {
    struck.push([kind])
    to.contact()
  } })
  Object.assign((e.stage as unknown as { models: object }).models, {
    look: (id: string, named: string) => (id === "caster" ? "longbow" : named),
    attackWith: (...given: unknown[]) => void struck.push(given.slice(0, 3)),
    handAt: () => null,
  })
  const done = e.stage.effect("slash", "caster", "guard", undefined, { ...e.options, using: "Shortsword" })
  await e.advance(120)
  await done
  assert.deepEqual(struck, [["caster", "longbow", false], ["arrow"]])
  assert.deepEqual(e.contacts.map(([, id]) => id), ["guard"])
  e.checkIdle()
})

test("Shield catches a bolt on its near side, then the ripple spreads around the bearer", async t => {
  const e = encounter(t)
  const done = e.stage.effect("bolt", "caster", "guard", "fire", {
    ...e.options, miss: true, blocked: "ward", signature: { motion: "flight", mark: "flame", count: 4 },
  })
  await e.advance(17)
  assert.deepEqual(e.wards, [17])
  assert.deepEqual(e.blocks, [])
  const front = e.effects.group.getObjectByName("ward:ripple")!
  const echo = e.effects.group.getObjectByName("ward:echo")!
  assert.ok(front.position.x > 3 && front.position.x < 3.3)
  assert.equal(echo.visible, false)
  const start = front.scale.x
  await e.advance(10)
  assert.ok(front.scale.x > start)
  assert.ok(echo.visible && echo.scale.x < front.scale.x)
  await e.advance(40)
  await done
  assert.deepEqual(e.cues, [[0, "bolt", "start", false], [17, "bolt", "land", false]])
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.contacts, [])
  e.checkIdle()
})

test("interrupting a Shield block removes both waves and leaves the next attack alone", async t => {
  const e = encounter(t)
  const done = e.stage.effect("slash", "guard", "caster", undefined, { ...e.options, miss: true, blocked: "ward" })
  await e.advance(12)
  assert.deepEqual(e.wards, [9])
  assert.ok(e.effects.group.getObjectByName("ward:ripple")!.position.x > 0)
  e.effects.clear()
  await done
  e.checkIdle()
  const next = e.stage.effect("slash", "guard", "caster", undefined, e.options)
  await e.advance(60)
  await next
  assert.deepEqual(e.hits, [[21, "caster"]])
  assert.deepEqual(e.wards, [9])
  e.checkIdle()
})

const fireball = { motion: "fireball", mark: "flame", count: 1 } as const

test("Fireball streak starts in the hand and lands once at the chosen point, including on a held frame", async t => {
  const e = encounter(t)
  const hand = new Vector3(.5, 1, 0)
  Object.assign(e.stage.models, { moveFor: () => "Cast", handAt: () => hand })
  const done = e.stage.effect("burst", "caster", [7, 0], "fire", {
    ...e.options, victims: ["guard", "scout"], signature: fireball,
  })
  const volume = e.effects.group.getObjectByName("fireball:volume")!
  assert.ok(volume.position.equals(hand))
  assert.equal(e.effects.group.getObjectByName("spell-traces"), undefined)
  // 6.5 metres, 292 ms from release. The last in-flight frame is 17.
  await e.advance(17)
  assert.ok(volume.position.x > 6 && volume.position.x < 7)
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.flashes, [])
  await e.advance(1)
  e.effects.update(0)
  assert.deepEqual(volume.position.toArray(), [7, 1, 0])
  assert.deepEqual(e.hits, [[18, "guard"], [18, "scout"]])
  assert.deepEqual(e.contacts, e.hits)
  assert.deepEqual(e.flashes, [18])
  assert.deepEqual(e.cues, [[0, "burst", "start", false], [18, "burst", "land", false]])
  await e.advance(130)
  await done
  e.checkIdle()
})

test("cancelling a Fireball in flight leaves no late blast, sound or reaction", async t => {
  const e = encounter(t)
  const done = e.stage.effect("burst", "caster", [7, 0], "fire", {
    ...e.options, victims: ["guard"], signature: fireball,
  })
  await e.advance(10)
  e.effects.clear()
  await e.advance(150)
  await done
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.contacts, [])
  assert.deepEqual(e.flashes, [])
  assert.deepEqual(e.cues, [[0, "burst", "start", false]])
  e.checkIdle()
})

test("Fireball at an unharmed creature's position reacts only on supplied victims", async t => {
  const e = encounter(t)
  const done = e.stage.effect("burst", "caster", "guard", "fire", {
    ...e.options, victims: ["scout"], signature: fireball,
  })
  await e.advance(150)
  await done
  assert.deepEqual(e.contacts, [[15, "scout"]])
  assert.deepEqual(e.hits, e.contacts)
  e.checkIdle()
})

test("Fireball ignites exposed scenery inside the 20-foot sphere and respects elevation", async t => {
  const effects = new Effects({
    camera: new PerspectiveCamera(),
    flammables: [new Vector3(6.096, 2, 0), new Vector3(0, 8.1, 0), new Vector3(6.1, 2, 0)],
    hit: () => assert.fail("empty aim point"),
  })
  t.after(() => effects.dispose())
  const done = effects.play("burst", { at: new Vector3(-3, 2, 0) }, { at: new Vector3(0, 2, 0) }, "fire", undefined, fireball)
  effects.update(1.7)
  const ignition = effects.group.getObjectByName("fireball:ignition") as Mesh
  const origins = ignition.geometry.getAttribute("aOrigin")
  assert.ok(origins.count > 0)
  for (let i = 0; i < origins.count; i++) assert.ok(Math.abs(origins.getX(i) - 6.096) < .15)
  effects.clear()
  await done
  assert.equal(effects.group.children.length, 2)
  assert.equal(effects.light.intensity, 0)
})

test("a ground burst reacts only on the supplied victim, even beside another figure", async t => {
  const e = encounter(t)
  const done = e.stage.effect("burst", "caster", [7, 0], "fire", { ...e.options, victims: ["guard"] })
  await e.advance(120)
  await done
  assert.deepEqual(e.contacts, [[0, "guard"]])
  assert.deepEqual(e.hits, [[0, "guard"]])
  assert.deepEqual(e.flashes, [0])
  assert.deepEqual(e.cues, [[0, "burst", "start", false]])
  e.checkIdle()
})

test("a blocked sword sparks once without a wound or a hit sound event", async t => {
  const e = encounter(t)
  const done = e.stage.effect("slash", "caster", "guard", undefined, { ...e.options, miss: true, blocked: true })
  await e.advance(60)
  await done
  assert.deepEqual(e.blocks, [9])
  assert.deepEqual(e.cues, [[0, "slash", "start", false]])
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.contacts, [])
  e.checkIdle()
})

test("overlapping Magic Missile volleys land once per distinct target per cast and drain", async t => {
  const e = encounter(t)
  const casts = []
  const expected: [number, string][] = []
  for (let i = 0; i < 10; i++) {
    casts.push(e.stage.effect("bolt", "caster", "guard", "arcane", {
      ...e.options, darts: ["guard", "scout", "guard"],
    }))
    // All three darts use the longest flight (8 m) plus release, 0.759 s.
    const frame = 46 + i * 6
    expected.push([frame, "guard"], [frame, "scout"])
    await e.advance(6)
  }
  await e.advance(120)
  await Promise.all(casts)
  assert.deepEqual(e.contacts, expected)
  assert.deepEqual(e.hits, expected)
  assert.deepEqual(e.cues.filter(c => c[2] === "land"), expected.map(([frame]) => [frame, "bolt", "land", true]))
  e.checkIdle()
})

test("held staff follows the grip, borrows only spare lights and releases at the eye without striking the caster", async t => {
  const e = encounter(t)
  const held = e.effects.staffLights
  const eye = new Object3D()
  eye.position.set(1, 2, 3)
  const torch = new PointLight("red", 2)
  const free = new PointLight("white", 0)
  const wanted = new Map([["caster", "nature" as const]])
  const update = (dt: number) => {
    held.returnLights()
    held.update(dt, true, () => eye, [torch, free])
  }
  e.stage.setStaffLights(wanted)
  update(0)
  const orb = e.effects.group.getObjectByName("staff-light:caster")!
  assert.ok(orb.visible)
  assert.deepEqual(orb.position.toArray(), [1, 2, 3])
  assert.equal(torch.intensity, 2)
  const idle = free.intensity
  assert.ok(idle > 0)
  eye.position.x = 4
  e.effects.clear()
  e.stage.setStaffLights(wanted)
  update(0.5)
  assert.equal(orb.position.x, 4)
  assert.deepEqual(free.position, orb.position)
  assert.notEqual(free.intensity, idle)
  assert.equal(held.release("caster", "fire"), undefined)
  const done = e.stage.effect("burst", "caster", undefined, "nature", e.options)
  assert.deepEqual(e.impactPoints, [new Vector3(4, 2, 3)])
  update(1 / 60)
  assert.ok(free.intensity > idle * 2)
  assert.deepEqual(e.cues, [[0, "burst", "start", false]])
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.contacts, [])
  await e.advance(90)
  await done
  e.stage.setStaffLights(wanted)
  update(1)
  assert.equal(orb.visible, false)
  assert.equal(free.intensity, 0)
  e.effects.clear()
  e.checkIdle()
})

test("reduced motion holds steady light, with no flash or leftover illumination on a skip", t => {
  const e = encounter(t)
  const held = e.effects.staffLights
  const eye = new Object3D()
  const lamp = new PointLight("white", 0)
  const wanted = new Map([["caster", "nature" as const]])
  e.stage.setStaffLights(wanted)
  held.update(0, false, () => undefined, [lamp])
  assert.equal(lamp.intensity, 0)
  held.update(0, false, () => eye, [lamp])
  const idle = lamp.intensity
  assert.ok(idle > 0)
  held.returnLights()
  held.update(1, false, () => eye, [lamp])
  assert.equal(lamp.intensity, idle)
  held.release("caster", "nature")
  held.returnLights()
  held.update(0, false, () => eye, [lamp])
  assert.equal(lamp.intensity, 0)
  e.effects.clear()
  e.stage.setStaffLights(wanted)
  held.update(0, true, () => eye, [lamp])
  e.stage.setStaffLights(new Map())
  assert.equal(lamp.intensity, 0)
  e.checkIdle()
})

test("an untargeted wave without a visible staff never hits its caster", async t => {
  const e = encounter(t)
  const done = e.stage.effect("burst", "caster", undefined, "nature", e.options)
  await e.advance(75)
  await done
  assert.deepEqual(e.hits, [])
  assert.deepEqual(e.contacts, [])
  assert.deepEqual(e.cues, [[0, "burst", "start", false]])
  e.checkIdle()
})

test("a shriek animates and sounds the same live creature, never an ambiguous or absent one", () => {
  const calls: string[] = []
  const cast = [{ id: "a", voice: "owlbear" }, { id: "b", voice: "beast" }, { id: "hero" }]
  const stage: Stage = Object.assign(Object.create(Stage.prototype), {
    cast,
    standees: { down: new Set(), offstage: new Set() },
    act: (id: string, clip: string) => calls.push(id + "/" + clip),
    body: (id: string, act: string) => calls.push(id + "/" + act),
  })
  stage.sound("shriek")
  stage.sound("shriek", "hero")
  stage.sound("shriek", "unknown")
  assert.deepEqual(calls, [])
  stage.sound("shriek", "a")
  assert.deepEqual(calls, ["a/Roar", "a/shriek"])
  stage.standees.offstage.add("a")
  stage.sound("shriek", "a")
  stage.sound("shriek")
  stage.standees.down.add("b")
  stage.sound("shriek", "b")
  assert.deepEqual(calls, ["a/Roar", "a/shriek", "b/Roar", "b/shriek"])
})

test("pooled transient impact lights burst at impact coordinates, decay smoothly over 0.35-0.8s, and borrow spare slots without adding lights", async t => {
  const e = encounter(t)
  const spare = new PointLight("#ffffff", 0, 12, 1.6)
  const initialChildren = [...e.effects.group.children]

  // Split Magic Missile hits two distinct targets on the exact same arrival frame.
  const done = e.stage.effect("bolt", "caster", "guard", "arcane", {
    ...e.options,
    darts: ["guard", "scout"],
  })
  // Advance to arrival frame (frame 46) with a spare pre-allocated light supplied.
  for (let i = 0; i < 46; i++) {
    e.effects.update(1 / 60, [spare])
    await Promise.resolve()
  }
  assert.ok(e.effects.light.intensity > 4, `expected primary impact burst > 4, got ${e.effects.light.intensity}`)
  assert.ok(spare.intensity > 4, `expected spare pooled light to catch second concurrent impact, got ${spare.intensity}`)
  // No new lights added to the scene graph (zero per-cast shader recompile).
  assert.equal(
    e.effects.group.children.filter((c) => c instanceof PointLight).length,
    initialChildren.filter((c) => c instanceof PointLight).length
  )

  const peak = e.effects.light.intensity
  // Mid-decay (~0.25s later): still smoothly glowing, strictly below peak.
  for (let i = 0; i < 15; i++) {
    e.effects.update(1 / 60, [spare])
    await Promise.resolve()
  }
  assert.ok(e.effects.light.intensity > 0 && e.effects.light.intensity < peak)

  // Past 0.8s decay window: all pooled lights return cleanly to zero.
  for (let i = 0; i < 60; i++) {
    e.effects.update(1 / 60, [spare])
    await Promise.resolve()
  }
  await done
  assert.equal(e.effects.light.intensity, 0)
  assert.equal(spare.intensity, 0)
  e.checkIdle()
})

// ── What an impact leaves on the floor ──

const markOf = (root: Object3D) => (root.children[0] as Mesh).material as ShaderMaterial
const styleOf = (root: Object3D) => markOf(root).uniforms.uParams.value.x
// Counts what is freed under a root: every material, and the geometry of its particles, which nothing shares.
function freed(root: Object3D) {
  const count = { materials: 0, clouds: 0, wantMaterials: 0, wantClouds: 0 }
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return
    count.wantMaterials++
    o.material.addEventListener("dispose", () => count.materials++)
    if (!o.geometry.getAttribute("aOrigin")) return
    count.wantClouds++
    o.geometry.addEventListener("dispose", () => count.clouds++)
  })
  return count
}
function layer(t: TestContext) {
  const magic = new MagicLayer(() => undefined, () => 0)
  t.after(() => magic.clearAftermath())
  return magic
}

test("a Fireball leaves char whose embers go within seconds and whose mark stays for the encounter", async t => {
  const aftermaths: AftermathSpec[] = []
  const camera = new PerspectiveCamera()
  const magic = layer(t)
  const effects = new Effects({ camera, hit() {}, aftermath: (spec) => { aftermaths.push(spec); magic.addAftermath(spec) } })
  t.after(() => effects.dispose())
  const fb = effects.play("burst", { at: new Vector3(0, 1, 0) }, { at: new Vector3(4, 1, 0), floor: 0 }, "fire", undefined, fireball)
  for (let i = 0; i < 20; i++) effects.update(1 / 60)
  assert.deepEqual(aftermaths.map((a) => [a.element, a.major]), [["fire", true]])
  const [root] = magic.group.children
  // The mark, the coal bed, the patches and one cloud of embers.
  assert.equal(root.children.length, 1 + 1 + AFTERMATH_TIER.high.patchCount + 1)
  const cloud = root.children.at(-1) as Mesh
  const count = freed(root)
  magic.update(1, camera)
  // Particles are placed in the world, so they are told where the mark is.
  assert.deepEqual((cloud.material as ShaderMaterial).uniforms.uAnchor.value.toArray(), [4, 0, 0])
  const fresh = markOf(root).uniforms.uExtra.value.z
  magic.update(7, camera)
  assert.equal(root.children.length, 1)
  assert.deepEqual([count.materials, count.clouds], [count.wantMaterials - 1, 1])
  const embers = markOf(root).uniforms.uExtra.value.z
  assert.ok(embers > 0 && embers < 0.2 * fresh, `embers ${embers}`)
  // An hour on it is worn, and still there.
  for (let i = 0; i < 60; i++) magic.update(60, camera)
  assert.equal(magic.aftermathCount, 1)
  assert.ok(Math.abs(markOf(root).uniforms.uParams.value.z - 0.92 * WEAR.least) < 1e-9)
  assert.ok(markOf(root).uniforms.uExtra.value.z < 1e-6)
  magic.clearAftermath()
  assert.equal(magic.group.children.length, 0)
  assert.deepEqual([count.materials, count.clouds], [count.wantMaterials, count.wantClouds])
  effects.clear()
  await fb
})

test("fire, frost, acid, lightning and steel each leave a mark of their own, under the turn ring", t => {
  const magic = layer(t)
  const camera = new PerspectiveCamera()
  const at: [number, number, number] = [0, 0, 0]
  for (const element of ["fire", "frost", "nature", "lightning", undefined] as const) magic.addAftermath({ element, at })
  magic.update(30, camera)
  const roots = magic.group.children
  assert.deepEqual(roots.map((r) => r.name), ["fire", "frost", "nature", "lightning", "steel"].map((n) => `aftermath:${n}`))
  assert.deepEqual(roots.map(styleOf), [RESIDUE_STYLE.char, RESIDUE_STYLE.ice, RESIDUE_STYLE.acid, RESIDUE_STYLE.cracks, RESIDUE_STYLE.cracks])
  // Only lightning leaves its cracks live.
  assert.deepEqual(roots.map((r) => markOf(r).uniforms.uExtra.value.w), [0, 0, 0, 1, 0])
  for (const r of roots) {
    assert.equal(r.children.length, 1)
    assert.ok(r.children[0].renderOrder < 3)
  }
  assert.equal(new Set(roots.map((r) => r.children[0].renderOrder)).size, roots.length)
})

test("a seal of light, shadow or the arcane, or of leaves, goes with its glow", t => {
  const magic = layer(t)
  const camera = new PerspectiveCamera()
  for (const element of ["radiant", "shadow", "arcane"] as const) magic.addAftermath({ element, at: [0, 0, 0], duration: 4 })
  magic.addAftermath({ element: "nature", residue: null, at: [0, 0, 0], duration: 4 })
  magic.update(3.5, camera)
  assert.equal(magic.aftermathCount, 4)
  magic.update(0.5, camera)
  assert.equal(magic.aftermathCount, 0)
  assert.equal(magic.group.children.length, 0)
  // Acid Splash, Poison Spray, Earthquake, Spike Growth.
  assert.deepEqual((["drop", "skull", "mountain", "leaf", undefined] as const).map((m) => natureResidue(m)), ["acid", "acid", "cracks", null, "acid"])
})

for (const tier of ["mobile", "balanced", "high", "ultra"] as const) {
  test(`${tier} keeps its newest marks and frees the oldest`, t => {
    const magic = layer(t)
    magic.setTier(tier)
    const cap = AFTERMATH_TIER[tier].maxActive
    const counts = Array.from({ length: cap + 3 }, (_, i) => {
      magic.addAftermath({ element: i % 2 ? "frost" : "fire", at: [i, 0, 0], major: true })
      assert.ok(magic.aftermathCount <= cap)
      return freed(magic.group.children.at(-1)!)
    })
    assert.deepEqual(magic.group.children.map((r) => r.position.x), Array.from({ length: cap }, (_, i) => i + 3))
    counts.forEach((c, i) => assert.deepEqual([c.materials, c.clouds], i < 3 ? [c.wantMaterials, c.wantClouds] : [0, 0]))
    if (tier === "mobile") assert.ok(magic.group.children.every((r) => r.children.length <= 2), "no particles on a phone")
    // A lower tier drops down to its own cap at once.
    magic.setTier("mobile")
    assert.equal(magic.aftermathCount, AFTERMATH_TIER.mobile.maxActive)
    magic.clearAftermath()
    for (const c of counts) assert.deepEqual([c.materials, c.clouds], [c.wantMaterials, c.wantClouds])
  })
}

// ── Knockback ──

type Blow = NonNullable<Parameters<Stage["effect"]>[4]> & { kind?: "slash" | "impact"; element?: "fire" }
// Lands a blow and follows where the guard is drawn, frame by frame from the blow.
async function knocked(e: ReturnType<typeof encounter>, { kind = "impact", element, ...options }: Blow) {
  const guard = e.stage.cast[1]
  const mark = { ...guard }
  const done = e.stage.effect(kind, "caster", "guard", element, { ...e.options, ...options })
  const seen: { x: number; z: number }[] = []
  const frame = (dt = 1 / 60) => {
    e.stage["drawShoved"](dt, dt, () => seen.push({ x: guard.x - mark.x, z: guard.z - mark.z }))
    // Between frames everyone is on their mark.
    assert.deepEqual(guard, mark)
  }
  for (let i = 0; i < 30 && !e.contacts.length; i++) await e.advance(1)
  assert.equal(e.contacts.length, 1)
  return { done, frame, seen, guard, mark, far: () => Math.max(...seen.map((p) => Math.hypot(p.x, p.z))) }
}
const dust = (e: ReturnType<typeof encounter>) => e.magic.group.children.filter((c) => c.name === "dust")
const finish = async (e: ReturnType<typeof encounter>, done: Promise<void>) => {
  await e.advance(90)
  await done
}

for (const [name, blow, push, cracks] of [
  ["a maul", { using: "Maul" }, KNOCKBACK.heavy, 1],
  ["a greataxe", { kind: "slash", using: "Greataxe" }, KNOCKBACK.heavy, 0],
  ["a critical shortsword", { kind: "slash", using: "Shortsword", outcome: "crit" }, KNOCKBACK.crit, 1],
  ["a critical maul", { using: "Maul", outcome: "crit" }, KNOCKBACK.both, 1],
] as const) {
  test(`${name} shoves its target ${push} m straight back, and they settle on their mark`, async t => {
    const e = encounter(t)
    // Off the axis, so the way back is checked and not only its sign.
    e.stage.cast[1].z = 3
    const { done, frame, seen, far } = await knocked(e, blow)
    assert.equal(dust(e).length, 1)
    assert.equal(e.magic.aftermathCount, cracks)
    if (cracks) {
      const [root] = e.magic.group.children.filter((c) => c.name === "aftermath:steel")
      assert.deepEqual(root.position.toArray(), [4, 0, 3])
      assert.equal(styleOf(root), RESIDUE_STYLE.cracks)
    }
    for (let i = 0; i < 60; i++) frame()
    const want = push * Math.min(1.2, 1.85 / 1.8)
    assert.ok(Math.abs(far() - Math.min(want, KNOCKBACK.max)) < 0.012, `went ${far()}`)
    assert.ok(far() >= KNOCKBACK.min && far() <= KNOCKBACK.max)
    for (const p of seen) if (Math.hypot(p.x, p.z) > 1e-6) assert.ok(Math.abs(p.x / Math.hypot(p.x, p.z) - 0.8) < 1e-6 && p.z > 0)
    // Held by the hit-stop, out within a tenth of a second of it, and home inside 0.7 s with no swing past the mark.
    const peak = seen.findIndex((p) => Math.hypot(p.x, p.z) === far())
    assert.ok(peak >= 4 && peak <= 10, `peak on frame ${peak}`)
    const home = seen.findLastIndex((p) => p.x || p.z) / 60
    assert.ok(home >= 0.44 && home <= KNOCKBACK.seconds[1] + HIT_STOP.crit + 1 / 60, `home at ${home}`)
    for (let i = peak + 1; i < seen.length; i++) assert.ok(seen[i].x <= seen[i - 1].x)
    assert.equal(e.stage["shoves"].size, 0)
    // The dust goes and is freed. The cracks stay.
    const puff = freed(dust(e)[0])
    e.magic.update(DUST_SECONDS, new PerspectiveCamera())
    assert.equal(dust(e).length, 0)
    assert.deepEqual([puff.materials, puff.clouds], [1, 1])
    assert.equal(e.magic.aftermathCount, cracks)
    await finish(e, done)
  })
}

test("a flaming critical cut chars the floor, and a critical bolt shoves but leaves the floor to the spell", async t => {
  const e = encounter(t)
  const cut = await knocked(e, { kind: "slash", using: "Longsword", outcome: "crit", element: "fire" })
  assert.deepEqual(e.magic.group.children.filter((c) => c.name !== "dust").map(styleOf), [RESIDUE_STYLE.char])
  await finish(e, cut.done)
  e.stage.clearEffects()
  const bolt = e.stage.effect("bolt", "caster", "guard", "frost", { ...e.options, outcome: "crit" })
  await e.advance(60)
  assert.equal(e.magic.aftermathCount, 1)
  assert.equal(e.stage["shoves"].size, 1)
  await finish(e, bolt)
})

test("a plain hit, a miss, a block and a killing blow shove no one", async t => {
  for (const { kills = false, ...blow } of [
    { using: "Shortsword" }, { using: "Maul", miss: true }, { using: "Maul", miss: true, blocked: true },
    { using: "Maul", outcome: "crit" as const, kills: true },
  ]) {
    const e = encounter(t)
    const onContact = (id: string) => { if (kills) e.stage.setDown(id, true) }
    const done = e.stage.effect("impact", "caster", "guard", undefined, { cinematic: false, onContact, ...blow })
    await e.advance(20)
    assert.equal(e.stage["shoves"].size, 0)
    assert.equal(dust(e).length, 0)
    await finish(e, done)
  }
})

const walls = {
  // Its near face is 0.42 m behind the guard, so a body's width leaves 0.12 m to give.
  wall: [{ kind: "rect" as const, x: 4.92, z: 0, hw: 0.5, hd: 3, ry: 0 }],
  pillar: [{ kind: "circle" as const, x: 4.82, z: 0, r: 0.4 }],
}
for (const [name, footprints] of Object.entries(walls)) {
  test(`a ${name} at the target's back stops the shove a body short of it`, async t => {
    const e = encounter(t)
    Object.assign(e.stage, { footprints })
    const { done, frame, far } = await knocked(e, { using: "Maul", outcome: "crit" })
    for (let i = 0; i < 60; i++) frame()
    assert.ok(far() > 0.08 && far() <= 0.42 - BODY + 1e-6, `went ${far()}`)
    await finish(e, done)
  })
}

test("no one is shoved off a ledge, into a wall they stand against, or through someone behind them", async t => {
  const e = encounter(t)
  const { stage } = e
  // The floor ends 0.2 m behind the guard.
  Object.assign(stage, { floor: { sample: (x: number) => (x <= 4.2 ? { y: 0 } : null), follow: () => 0 } })
  const ledge = await knocked(e, { using: "Maul", outcome: "crit" })
  for (let i = 0; i < 60; i++) ledge.frame()
  assert.ok(ledge.far() > 0.1 && ledge.far() <= 0.2 + 1e-9, `went ${ledge.far()}`)
  await finish(e, ledge.done)

  Object.assign(stage, { floor: { sample: () => null }, footprints: [{ kind: "rect", x: 4.81, z: 0, hw: 0.5, hd: 3, ry: 0 }] })
  e.contacts.length = 0
  const pinned = await knocked(e, { using: "Maul", outcome: "crit" })
  for (let i = 0; i < 60; i++) pinned.frame()
  assert.equal(pinned.far(), 0)
  await finish(e, pinned.done)

  Object.assign(stage, { footprints: [] })
  stage.cast[2].x = 4.8
  e.contacts.length = 0
  const crowded = await knocked(e, { using: "Maul", outcome: "crit" })
  for (let i = 0; i < 60; i++) crowded.frame()
  assert.ok(crowded.far() > 0.1 && crowded.far() <= 0.8 - 2 * BODY + 1e-6, `went ${crowded.far()}`)
  await finish(e, crowded.done)
})

test("reduced motion neither shoves nor raises dust, and turned on mid-shove puts them on their mark", async t => {
  const e = encounter(t)
  Object.assign(e.stage, { motion: false })
  await e.stage.effect("impact", "caster", "guard", undefined, { ...e.options, using: "Maul", outcome: "crit" })
  e.stage["shove"]("guard", "caster", KNOCKBACK.both)
  assert.equal(e.stage["shoves"].size, 0)
  assert.equal(e.magic.group.children.length, 0)

  Object.assign(e.stage, { motion: true })
  const { done, frame, seen, far } = await knocked(e, { using: "Maul", outcome: "crit" })
  for (let i = 0; i < 9; i++) frame()
  assert.ok(far() > 0.4)
  Object.assign(e.stage, { motion: false })
  frame()
  assert.deepEqual(seen.at(-1), { x: 0, z: 0 })
  assert.equal(e.stage["shoves"].size, 0)
  await finish(e, done)
})

test("a skip, a new place or a walk ends the shove without leaving anyone off their mark", async t => {
  const e = encounter(t)
  const guard = e.stage.cast[1]
  const drawn = () => {
    let x = Number.NaN
    e.stage["drawShoved"](1 / 60, 1 / 60, () => { x = guard.x })
    return x
  }
  const start = () => {
    e.stage["shove"]("guard", "caster", KNOCKBACK.both)
    for (let i = 0; i < 6; i++) drawn()
    assert.ok(drawn() > guard.x + 0.3)
  }
  start()
  e.stage.clearEffects()
  assert.equal(drawn(), 4)
  assert.equal(e.magic.group.children.length, 0)

  start()
  guard.x = 6
  assert.equal(drawn(), 6)
  guard.x = 4

  // Walking off, they ease back onto their line and never jump.
  start()
  e.stage["moves"].set("guard", {} as never)
  let last = drawn() - guard.x
  for (let i = 0; i < 9; i++) {
    guard.x += 1.4 / 60
    const off = drawn() - guard.x
    assert.ok(off >= 0 && last - off < 0.09, `jumped ${last - off}`)
    last = off
  }
  assert.equal(last, 0)
  assert.equal(e.stage["shoves"].size, 0)
  // Nor is anyone shoved while they walk.
  e.stage["shove"]("guard", "caster", KNOCKBACK.both)
  assert.equal(e.stage["shoves"].size, 0)
})

test("a throw in the middle of a frame still puts the shoved back on their mark", t => {
  const e = encounter(t)
  e.stage["shove"]("guard", "caster", KNOCKBACK.both)
  assert.throws(() => e.stage["drawShoved"](0.05, 0.05, () => { throw new Error("draw") }))
  assert.equal(e.stage.cast[1].x, 4)
})

// ── Killing blows and hit-stop ──

// A real figure on the holds a blow leaves, stepped a frame at a time after the effects, as Stage steps it.
function figure(e: ReturnType<typeof encounter>, id = "guard") {
  const root = new Group()
  root.add(new Mesh(new BoxGeometry(0.5, 1.8, 0.3), new MeshStandardMaterial()))
  const actor = { id, height: 1.8, x: 0, z: 0, ry: 0, walk: 0 }
  const models = new Models([actor as never], {} as never, { down: e.stage.standees.down, offstage: new Set(), low: new Set() } as never)
  const animations = ["Idle", "Hit", "Fall"].map((name) => new AnimationClip(name, 1, []))
  models["make"](actor as never, { model: "", idle: "Idle", hit: "Hit", fall: "Fall" }, { scene: root, animations }, null)
  models["on"] = true
  Object.assign(models, { holds: e.holds })
  const camera = new PerspectiveCamera()
  const m = models.items.get(id)!
  return { m, step: (dt = 1 / 60, motion = true, real = dt) => models.update(dt, motion, camera, real) }
}

for (const [element, stands] of [["fire", 0], ["frost", 0.21], ["lightning", 0.24], [undefined, 0], ["arcane", 0]] as const) {
  test(`a lethal ${element ?? "steel"} strike downs its target at once and lets it fall after ${stands * 1000} ms`, async t => {
    const e = encounter(t)
    const { m, step } = figure(e)
    const done = e.stage.effect("slash", "caster", "guard", element, {
      ...e.options,
      onContact: id => {
        e.stage.setDown(id, true)
        // Out of reach of the next aim in the same breath, before any of the show.
        assert.equal(e.stage.isDown(id), true)
      },
    })
    await e.advance(8)
    assert.equal(e.stage.isDown("guard"), false)
    assert.deepEqual(e.finishes, [])
    await e.advance(1)
    const special = element === "fire" || element === "frost" || element === "lightning"
    assert.deepEqual(e.finishes, special ? [[9, element]] : [])
    assert.equal(!!e.effects.group.getObjectByName("scorch"), element === "fire")

    m.hitT = 0.1
    step()
    let stood = 1
    let shook = 0
    const struck = m.hitT
    while (m.fallT === 0) {
      shook = Math.max(shook, Math.abs(m.root.position.x))
      if (element === "frost") assert.equal(m.hitT, struck, "a frozen figure holds its pose")
      await e.advance(1)
      step()
      stood++
      assert.ok(stood < 30, "it must fall")
    }
    // It starts down on the frame its hold runs out.
    assert.equal(stood, stands ? Math.floor(stands * 60 + 1e-6) + 1 : 1)
    assert.equal(shook > 0, element === "lightning")
    assert.equal(m.root.position.x, 0)
    await e.advance(180)
    await done
    const heard = e.bodies.filter(b => b[2] === "fall")
    assert.equal(heard.length, 1)
    assert.ok(Math.abs(heard[0][0] - 9 - stands * 60) <= 1, `fall heard on frame ${heard[0][0]}`)
    assert.equal(e.holds.size, 0)
    e.checkIdle()
  })
}

test("each creature a volley fells gets one finish, and a survivor gets none", async t => {
  const e = encounter(t)
  const done = e.stage.effect("burst", "caster", [7, 0], "frost", {
    ...e.options, victims: ["guard", "scout"], onContact: id => id === "guard" && e.stage.setDown(id, true),
  })
  assert.deepEqual(e.finishes, [[0, "frost"]])
  assert.equal(e.stage.isDown("scout"), false)
  // Told of again, a body already down does not shatter twice.
  e.stage.setDown("guard", true)
  // Nor does one laid down later, by no blow at all.
  e.stage.setDown("scout", true)
  await e.advance(150)
  await done
  assert.deepEqual(e.finishes, [[0, "frost"]])
  e.checkIdle()
})

test("a cancelled flight never fells, finishes or stops anyone, and a finish cut short leaves nothing", async t => {
  const e = encounter(t)
  const lethal = { ...e.options, outcome: "crit" as const, onContact: (id: string) => e.stage.setDown(id, true) }
  const flight = e.stage.effect("bolt", "caster", "guard", "frost", lethal)
  await e.advance(8)
  e.stage.clearEffects()
  await e.advance(120)
  await flight
  assert.equal(e.stage.isDown("guard"), false)
  assert.deepEqual(e.finishes, [])
  assert.equal(e.holds.size, 0)
  e.checkIdle()

  for (const element of ["fire", "frost", "lightning"] as const) {
    e.stage.setDown("guard", false)
    e.bodies.length = 0
    const blow = e.stage.effect("slash", "caster", "guard", element, lethal)
    await e.advance(12)
    assert.ok(e.effects.group.getObjectByName(`finish:${element}`))
    e.stage.clearEffects()
    await blow
    await e.advance(30)
    assert.equal(e.holds.size, 0)
    assert.equal(e.stage.isDown("guard"), true)
    // Fire drops them as it lands. The others are cut off before the body would be heard to go.
    assert.equal(e.bodies.filter(b => b[2] === "fall").length, element === "fire" ? 1 : 0)
    e.checkIdle()
  }
})

test("standing a frozen figure up again, or laying it down at once, drops the hold", t => {
  const e = encounter(t)
  for (const [down, instant] of [[false, false], [true, true]] as const) {
    e.holds.finish("guard", "frost")
    e.stage.setDown("guard", down, instant)
    assert.equal(e.holds.size, 0)
  }
})

for (const [name, kind, using, outcome, stop] of [
  ["a maul", "impact", "Maul", undefined, HIT_STOP.heavy],
  ["a critical shortsword", "slash", "Shortsword", "crit", HIT_STOP.crit],
  ["a plain shortsword", "slash", "Shortsword", undefined, 0],
  ["a missed maul", "impact", "Maul", "miss", 0],
] as const) {
  test(`${name} stops attacker and target for ${stop * 1000} ms and nothing else`, async t => {
    const e = encounter(t)
    const miss = outcome === "miss"
    // The take's own hold would stop the particles too.
    const waiting = { shake: 0.5, on: "land", until: 1, local: false }
    Object.assign(e.stage, { waiting, landed: Stage.prototype["landed"], shared: { time: { value: 0 } }, stop: 0 })
    const done = e.stage.effect(kind, "caster", "guard", undefined, { ...e.options, using, miss, outcome: outcome === "crit" ? "crit" : undefined })
    await e.advance(9)
    if (!miss) e.stage["landed"]()
    assert.equal(e.stage["stop"] > 0, !miss && !stop)
    assert.ok(stop === 0 || (stop >= 0.045 && stop <= 0.065))
    for (const id of ["caster", "guard", "scout"]) {
      let lost = 0
      // Slow motion stretches what a figure does, never how long it is stopped.
      for (let i = 0; i < 12; i++) lost += 1 / 60 - e.holds.pace(id, 0.3 / 60, 1 / 60).dt / 0.3
      assert.ok(Math.abs(lost - (id === "scout" ? 0 : stop)) < 1e-9, `${id} lost ${lost}`)
    }
    await e.advance(90)
    await done
    e.checkIdle()
  })
}

test("no volley stops a figure past the cap, however many blows land", async t => {
  const e = encounter(t)
  const casts = [
    e.stage.effect("bolt", "caster", "guard", "arcane", { ...e.options, outcome: "crit", darts: ["guard", "scout", "guard"] }),
    e.stage.effect("burst", "caster", "guard", "fire", { ...e.options, outcome: "crit", victims: ["guard", "scout"] }),
  ]
  const lost = new Map([["caster", 0], ["guard", 0], ["scout", 0]])
  const tally = () => { for (const [id, s] of lost) lost.set(id, s + 1 / 60 - e.holds.pace(id, 1 / 60).dt) }
  tally()
  for (let i = 0; i < 20; i++) {
    // A new crit on the same two every frame.
    casts.push(e.stage.effect("impact", "caster", "guard", undefined, { ...e.options, outcome: "crit" }))
    await e.advance(1)
    tally()
  }
  assert.ok(Math.abs(lost.get("caster")! - HIT_STOP.cap) < 1e-9)
  assert.ok(Math.abs(lost.get("guard")! - HIT_STOP.cap) < 1e-9)
  assert.ok(lost.get("scout")! <= HIT_STOP.cap + 1e-9)
  for (let i = 0; i < 130; i++) {
    await e.advance(1)
    tally()
  }
  await Promise.all(casts)
  // The darts land later as one volley, and stop each figure they reach once.
  assert.ok(lost.get("scout")! <= HIT_STOP.crit * 2 + 1e-9)
  assert.equal(e.holds.size, 0)
  e.checkIdle()
})

test("a stopped figure picks its move up where it left it, and reduced motion never stops or freezes one", async t => {
  const e = encounter(t)
  const { m, step } = figure(e)
  m.hitT = 0.1
  e.holds.stop("guard", HIT_STOP.heavy)
  step(0.02)
  step(0.02)
  assert.equal(m.hitT, 0.1)
  step(0.02)
  assert.ok(Math.abs(m.hitT! - 0.11) < 1e-9)

  Object.assign(e.stage, { motion: false })
  await e.stage.effect("slash", "caster", "guard", "frost", { ...e.options, outcome: "crit", using: "Maul" })
  e.stage.setDown("guard", true)
  assert.deepEqual(e.contacts, [])
  assert.deepEqual(e.finishes, [])
  // Even a hold already running gives way, and the figure is put at the end of its fall.
  e.holds.finish("guard", "frost")
  step(1 / 60, false)
  assert.equal(e.holds.size, 0)
  assert.equal(m.fallT, 1)
  e.checkIdle()
})
