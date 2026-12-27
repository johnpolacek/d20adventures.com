import assert from "node:assert/strict"
import test, { type TestContext } from "node:test"
import { type Mesh, Object3D, PerspectiveCamera, PointLight, Vector3 } from "three"
import { Effects } from "./effects"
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
  })
  const stage: Stage = Object.assign(Object.create(Stage.prototype), {
    effects, motion: true, lifecycle: { isDisposed: false },
    cast: ["caster", "guard", "scout"].map((id, i) => ({ id, x: i * 4, z: 0, height: 1.8 })),
    standees: { offstage: new Set() }, floor: { sample: () => null },
    models: { moveFor: () => null, act: () => 0 },
    hit: (id: string) => hits.push([frame, id]),
    landed() {},
    body() {},
  })
  const options = { cinematic: false, onContact: (id: string) => contacts.push([frame, id]) }
  async function advance(frames: number) {
    for (let i = 0; i < frames; i++) {
      frame++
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
  return { stage, effects, options, advance, checkIdle, hits, contacts, cues, flashes, impactPoints, blocks, wards }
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
