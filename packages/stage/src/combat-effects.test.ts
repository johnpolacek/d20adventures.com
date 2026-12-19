import assert from "node:assert/strict"
import test, { type TestContext } from "node:test"
import { PerspectiveCamera } from "three"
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
  const blocks: number[] = []
  const wards: number[] = []
  const effects = new Effects({
    camera: new PerspectiveCamera(),
    hit: id => hits.push([frame, id]),
    impact: () => flashes.push(frame),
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
  return { stage, effects, options, advance, checkIdle, hits, contacts, cues, flashes, blocks, wards }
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
