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
      const programs = warm.children.map((m) => ((m as THREE.Mesh).material as THREE.Material).customProgramCacheKey())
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
