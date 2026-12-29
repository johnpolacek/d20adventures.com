import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { EFFECT_KINDS, type EffectEvent, Effects } from "./effects"

function installCanvasStub() {
  const prev = (globalThis as { document?: unknown }).document
  ;(globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop: () => {} }),
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        fillStyle: "",
        globalCompositeOperation: "",
        filter: "",
      }),
    }),
  }
  return () => {
    ;(globalThis as { document?: unknown }).document = prev
  }
}

test("Effects.clear() and dispose() cancel a missile flight without emitting land or spawning burst/impact", async () => {
  const restore = installCanvasStub()
  try {
    const events: EffectEvent[] = []
    const hits: string[] = []
    const fx = new Effects({
      camera: new THREE.PerspectiveCamera(),
      hit: (id) => hits.push(id),
      event: (e) => events.push(e),
    })

    const done = fx.play("bolt", { at: new THREE.Vector3(0, 1, 0) }, { at: new THREE.Vector3(10, 1, 0), id: "target-1" }, "fire")
    assert.equal(events.length, 1)
    assert.equal(events[0].type, "effect")
    assert.equal(events[0].phase, "start")

    // Advance partway through flight, then clear (cancel).
    fx.update(0.1)
    fx.clear()
    await done

    // No land event, no hit flash, and no follow-up burst left in the scene graph (only the shared light + shader warmup group).
    assert.equal(events.length, 1)
    assert.deepEqual(hits, [])
    assert.equal(fx.group.children.length, 2)
    assert.ok(fx.group.children.includes(fx.light))

    // Repeat for arrow + dispose().
    const arrowDone = fx.play("arrow", { at: new THREE.Vector3(0, 1, 0) }, { at: new THREE.Vector3(10, 1, 0), id: "target-2" })
    fx.update(0.05)
    fx.dispose()
    await arrowDone

    assert.equal(events.filter((e) => e.type === "effect" && e.phase === "land").length, 0)
    assert.deepEqual(hits, [])
    assert.equal(fx.group.children.length, 1)
    assert.equal(fx.group.children[0], fx.light)
  } finally {
    restore()
  }
})

test("Magic Missile fans out, tracks its marks and lands once per target on the same frame", async () => {
  const hits: string[] = []
  const events: EffectEvent[] = []
  const fx = new Effects({ camera: new THREE.PerspectiveCamera(), hit: (id) => hits.push(id), event: (e) => events.push(e) })
  const from = { at: new THREE.Vector3(0, 1, 0), hand: true }
  const moved = new THREE.Vector3(4, 1.3, 1)
  const a = { id: "a", at: new THREE.Vector3(4, 1, 0), source: () => moved }
  const b = { id: "b", at: new THREE.Vector3(2, 1, -1) }
  const heads = () => fx.group.children.filter((o) => o.name === "arcane-dart")
  try {
    const cancelled = fx.magicMissile(from, [a, a, a])
    fx.update(0.34)
    const three = heads()
    assert.equal(three.length, 3)
    assert.ok(three.every((head) => head.position.x > 0 && head.position.x < 4))
    assert.ok(three.every((head, i) => head.position.distanceTo(three[(i + 1) % 3].position) > 0.3))
    fx.clear()
    await cancelled
    assert.deepEqual(hits, [])
    assert.equal(events.length, 1)
    assert.equal(fx.group.children.length, 2)

    const done = fx.magicMissile(from, [a, b, a, b])
    fx.update(0.5)
    assert.deepEqual(hits, [])
    moved.set(4.5, 1.5, 0.2)
    fx.update(0.15)
    assert.deepEqual(heads().map((head) => head.position), [moved, b.at, moved, b.at])
    assert.deepEqual(hits, ["a", "b"])
    fx.update(1)
    await done
    assert.deepEqual(hits, ["a", "b"])
    assert.equal(events.filter((e) => e.type === "effect" && e.phase === "land").length, 2)
    assert.equal(fx.group.children.length, 2)
    assert.equal(fx.light.intensity, 0)
  } finally {
    fx.dispose()
  }
})

test("Effects.play() after dispose() resolves at once and adds nothing to the scene", async () => {
  const restore = installCanvasStub()
  try {
    const fx = new Effects({ camera: new THREE.PerspectiveCamera(), hit: () => {}, event: () => {} })
    fx.dispose()
    const settled = await Promise.race([
      fx.play("bolt", { at: new THREE.Vector3(0, 1, 0) }, { at: new THREE.Vector3(10, 1, 0), id: "target-1" }, "fire").then(() => "done"),
      new Promise((r) => setTimeout(() => r("hung"), 50)),
    ])
    assert.equal(settled, "done")
    assert.equal(fx.group.children.length, 1)
    assert.equal(fx.group.children[0], fx.light)
  } finally {
    restore()
  }
})

test("ported slash, impact, and fire burst play, trigger hit flash, and clean up every mesh on completion", async () => {
  const restore = installCanvasStub()
  try {
    const hits: { id: string; color: string; strength: number }[] = []
    const cam = new THREE.PerspectiveCamera()
    cam.position.set(0, 1.6, 4.5)
    const fx = new Effects({
      camera: cam,
      hit: (id, color, strength) => hits.push({ id, color, strength }),
    })

    const target = { at: new THREE.Vector3(0, 1.1, 0), id: "goblin-1" }

    for (const [kind, element] of [
      ["slash", undefined],
      ["impact", undefined],
      ["burst", "fire"],
    ] as const) {
      const done = fx.play(kind, target, target, element)
      assert.ok(fx.group.children.length > 2, `${kind} should add effect meshes while active`)
      for (let i = 0; i < 30; i++) fx.update(0.05)
      await done
      assert.equal(fx.group.children.length, 2, `${kind} should clean up all meshes on completion`)
    }

    assert.equal(hits.length, 3)
    assert.equal(fx.light.intensity, 0)
    fx.dispose()
  } finally {
    restore()
  }
})

test("divination warms the shell, follows a point or the caster and disposes on finish and cancellation", async () => {
  const restore = installCanvasStub()
  try {
    for (const kind of ["sense", "inspect"] as const) {
      assert.ok(EFFECT_KINDS.includes(kind))
      const impacts: THREE.Vector3[] = []
      const fx = new Effects({ camera: new THREE.PerspectiveCamera(), hit: () => assert.fail("utility cast hit a figure"), impact: (p) => impacts.push(p.worldPos) })
      const warm = fx.group.getObjectByName("spell-vfx-warmup")!
      assert.ok(warm.getObjectByName("scan-shell"))
      const programs = warm.children.flatMap((m) => (m instanceof THREE.Mesh ? [m.material.customProgramCacheKey()] : []))
      fx.warmed()
      const from = { at: new THREE.Vector3(5, 1.05, 0.15), id: "lyra" }
      const point = { at: new THREE.Vector3(5.2, 1, -1.3) }
      for (const cancel of [true, false]) {
        const done = fx.play(kind, from, cancel ? undefined : point, "arcane")
        const ring = fx.group.getObjectByName("resonance-ring")!
        const focus = cancel ? from.at : point.at
        assert.deepEqual([ring.position.x, ring.position.z], [focus.x, focus.z])
        const pending = new Set<THREE.Material>()
        for (const mesh of fx.group.children) {
          if (!(mesh instanceof THREE.Mesh)) continue
          const material = mesh.material
          assert.ok(programs.includes(material.customProgramCacheKey()))
          pending.add(material)
          material.addEventListener("dispose", () => pending.delete(material))
        }
        fx.update(0.19)
        fx.update(0)
        assert.equal(impacts.length, 0)
        assert.ok(fx.light.intensity > 0)
        if (cancel) fx.clear()
        else for (let i = 0; i < 45; i++) fx.update(0.05)
        await done
        assert.equal(impacts.length, cancel ? 0 : 1)
        assert.equal(pending.size, 0)
        assert.equal(fx.group.children.length, 2)
        assert.equal(fx.light.intensity, 0)
      }
      fx.dispose()
    }
  } finally {
    restore()
  }
})

test("Before preserves glow dots, After splits flame, smoke, sparks and matte debris on the target floor", async () => {
  const fx = new Effects({ camera: new THREE.PerspectiveCamera(), hit() {} })
  const from = { at: new THREE.Vector3(0, 3, 0), floor: 2 }
  const to = { at: new THREE.Vector3(2, 5, 0), floor: 4 }
  const warm = fx.group.getObjectByName("spell-vfx-warmup")!
  const keys = new Set(warm.children.flatMap(m => m instanceof THREE.Mesh ? [m.material.customProgramCacheKey()] : []))
  fx.warmed()
  for (const before of [true, false]) {
    fx.beforeVfx = before
    for (const kind of ["burst", "impact"] as const) {
      const done = fx.play(kind, from, kind === "burst" ? to : { at: to.at }, kind === "burst" ? "fire" : undefined)
      const kinds = new Set<number>()
      let matte = false, dark = false, fire = false
      for (const mesh of fx.group.children) {
        if (!(mesh instanceof THREE.Mesh)) continue
        const mat = mesh.material as THREE.ShaderMaterial
        assert.ok(keys.has(mat.customProgramCacheKey()))
        const u = mat.uniforms
        if (!u.uFloorY) continue
        assert.equal(u.uFloorY.value, before ? 0 : kind === "burst" ? 4 : 2)
        assert.equal(u.uBeforeVfx.value, before)
        if (u.uRoundSparks) {
          fx.beforeVfx = !before
          assert.equal(u.uRoundSparks.value, !before)
          fx.beforeVfx = before
          assert.equal(u.uRoundSparks.value, before)
        }
        if (u.uMatte?.value) matte = true
        if (u.uTone?.value.w) dark = true
        if (u.uTone?.value.y) fire = true
        const attr = mesh.geometry.attributes.aMisc
        if (attr) for (let i = 0; i < attr.count; i++) kinds.add(attr.getX(i))
      }
      assert.deepEqual(kinds, new Set(before ? [6] : kind === "burst" ? [0, 1, 4] : [1, 4]))
      assert.equal(dark, !before)
      assert.equal(matte, !before && kind === "impact")
      assert.equal(fire, !before && kind === "burst")
      fx.update(2)
      await done
      assert.equal(fx.hasActive(), false)
    }
  }
  fx.dispose()
})

test("a beam arrival and a connecting slash each pulse once, never on a held frame or in Before", async () => {
  let hits = 0
  const fx = new Effects({ camera: new THREE.PerspectiveCamera(), hit() {}, impact: () => hits++ })
  const start = { at: new THREE.Vector3(-1, 1, 0) }
  for (const before of [false, true]) {
    fx.beforeVfx = before
    for (const kind of ["beam", "slash"] as const) {
      hits = 0
      const done = fx.play(kind, start, { at: new THREE.Vector3(1, 1, 0), id: "test" }, "lightning")
      fx.update(0.1)
      fx.update(0)
      assert.equal(hits, 0)
      fx.update(0.1)
      fx.update(0)
      fx.update(2)
      await done
      assert.equal(hits, before ? 0 : 1)
    }
  }
  fx.dispose()
})

test("a missile measures the distance to its origin and then to the landing from the current camera", async () => {
  const restore = installCanvasStub()
  const camera = new THREE.PerspectiveCamera()
  const distances: number[] = []
  const fx = new Effects({
    camera,
    hit() {},
    event(e) {
      if (e.type === "effect" && e.near !== undefined) distances.push(e.near)
    },
  })
  try {
    const done = fx.play("bolt", { at: new THREE.Vector3(0, 1, 0) }, { at: new THREE.Vector3(12, 0, 0) }, "fire")
    camera.position.z = 5
    fx.update(2)
    await Promise.resolve() // Landing starts the burst on the next microtask.
    fx.update(2)
    await done
    assert.deepEqual(distances, [1, 13])
  } finally {
    fx.dispose()
    restore()
  }
})

test("prop cues emit camera-relative stereo pan and distance for the holder", async () => {
  const restore = installCanvasStub()
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.3, 100)
  camera.position.set(0, 2, 10)
  camera.lookAt(0, 2, 0)
  camera.updateMatrixWorld(true)
  const events: EffectEvent[] = []
  const fx = new Effects({
    camera,
    hit() {},
    event(e) {
      events.push(e)
    },
  })
  try {
    fx.announce("key", false, new THREE.Vector3(-5, 2, 0))
    const done = fx.prop("pouch", { at: new THREE.Vector3(5, 2, 0) })
    fx.clear()
    await done

    assert.equal(events.length, 2)
    assert.equal(events[0].type, "prop")
    assert.equal(events[1].type, "prop")
    if (events[0].type === "prop" && events[1].type === "prop") {
      assert.ok((events[0].pan ?? 0) < -0.4, `expected left pan, got ${events[0].pan}`)
      assert.ok((events[1].pan ?? 0) > 0.4, `expected right pan, got ${events[1].pan}`)
      assert.ok(Math.abs((events[0].pan ?? 0) + (events[1].pan ?? 0)) < 1e-6)
      assert.ok((events[0].near ?? 0) > 10 && (events[1].near ?? 0) > 10)
    }
  } finally {
    fx.dispose()
    restore()
  }
})
