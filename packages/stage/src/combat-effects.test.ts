import assert from "node:assert/strict"
import test, { type TestContext } from "node:test"
import { AnimationClip, BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, PointLight, Vector3 } from "three"
import { Effects } from "./effects"
import { ContactHolds, HIT_STOP } from "./figures/contact"
import { Models } from "./figures/models"
import { SimTimers } from "./sim-timers"
import { Stage } from "./stage"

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
  t.after(() => effects.dispose())
  const idle = [...effects.group.children]
  effects.group.addEventListener("childadded", ({ child }) => {
    if (child.name === "weapon:block") blocks.push(frame)
    if (child.name === "ward:ripple") wards.push(frame)
    if (child.name.startsWith("finish:")) finishes.push([frame, child.name.slice(7)])
  })
  const stage: Stage = Object.assign(Object.create(Stage.prototype), {
    effects, motion: true, lifecycle: { isDisposed: false },
    cast: ["caster", "guard", "scout"].map((id, i) => ({ id, x: i * 4, z: 0, height: 1.8 })),
    standees: { offstage: new Set(), down, lay: (id: string, on: boolean) => on ? down.add(id) : down.delete(id) },
    floor: { sample: () => null },
    models: { moveFor: () => null, act: () => 0, attackWith: () => null, active: () => true, settle() {}, holds },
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
  return { stage, effects, options, advance, checkIdle, holds, bodies, finishes, hits, contacts, cues, flashes, impactPoints, blocks, wards }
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

test("fireball and elemental bursts emit tier-scaled lingering aftermath that fades out and disposes cleanly", async t => {
  const { MagicLayer, AFTERMATH_TIER } = await import("./lasting-magic")
  const aftermaths: import("./lasting-magic").AftermathSpec[] = []
  const camera = new PerspectiveCamera()
  const magic = new MagicLayer(() => undefined, () => 0)
  const effects = new Effects({
    camera,
    hit() {},
    aftermath: (spec) => {
      aftermaths.push(spec)
      magic.addAftermath(spec)
    },
  })
  t.after(() => {
    magic.clearAftermath()
    effects.dispose()
  })

  // High tier Fireball spawns scorch crater + ember bed + 4 smoldering patches + ember particle cloud.
  magic.setTier("high")
  const fb = effects.play("burst", { at: new Vector3(0, 1, 0) }, { at: new Vector3(4, 1, 0), floor: 0 }, "fire", undefined, fireball)
  for (let i = 0; i < 20; i++) effects.update(1 / 60)
  assert.equal(aftermaths.length, 1)
  assert.equal(aftermaths[0].element, "fire")
  assert.equal(aftermaths[0].major, true)
  assert.equal(magic.aftermathCount, 1)
  const highRoot = magic.group.children[0]
  // 1 scorch decal + 1 core bed + 4 sub-patches + 1 ember cloud = 7 children on high tier.
  assert.equal(highRoot.children.length, 1 + 1 + AFTERMATH_TIER.high.patchCount + 1)

  // Track disposal when aftermath finishes its lifetime.
  let disposedMats = 0
  highRoot.traverse((o) => {
    const mat = (o as Mesh).material as import("three").Material | undefined
    mat?.addEventListener("dispose", () => disposedMats++)
  })
  // Step past full 7.5s lifetime.
  magic.update(4.0, camera)
  assert.equal(magic.aftermathCount, 1)
  magic.update(4.0, camera)
  assert.equal(magic.aftermathCount, 0)
  assert.equal(magic.group.children.length, 0)
  assert.ok(disposedMats >= 7, `expected all aftermath materials disposed, got ${disposedMats}`)

  // Mobile tier caps active aftermath at 2 and omits extra patches & ember clouds.
  magic.setTier("mobile")
  magic.addAftermath({ element: "fire", at: [0, 0, 0], major: true })
  magic.addAftermath({ element: "frost", at: [2, 0, 0], major: false })
  magic.addAftermath({ element: "radiant", at: [4, 0, 0], major: false })
  assert.equal(magic.aftermathCount, AFTERMATH_TIER.mobile.maxActive)
  // Oldest ("fire") was evicted, leaving frost + radiant.
  assert.deepEqual(
    magic.group.children.map((c) => c.name),
    ["aftermath:frost", "aftermath:radiant"]
  )
  // Frost on mobile has decal only (no particle cloud).
  assert.equal(magic.group.children[0].children.length, 1)

  effects.clear()
  await fb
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
