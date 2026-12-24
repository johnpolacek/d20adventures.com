import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { outsideTable, Tabletop } from "./vr-tabletop"
import { WyvernsRest } from "./vr-tavern"

test("the tavern stays in tracking space, outside the map cut, through a pan, turn and zoom", () => {
  const stage = new THREE.Group()
  const table = new Tabletop([], { position: [4, 2, 5], target: [0, 0, -2], fov: 60 }, () => 0, new THREE.Vector3(1, 1.6, 0), 0.65)
  const tavern = new WyvernsRest(table.anchor.y)
  stage.add(table.base)
  table.base.add(tavern.root)
  const track = () => {
    table.apply(stage)
    const point = tavern.root.localToWorld(new THREE.Vector3(0.3, 0.01, 0.8))
    return stage.worldToLocal(point)
  }
  const before = track()
  table.move(1, 0.5, 0.7, 1, 0.6)
  assert.ok(before.distanceTo(track()) < 1e-6)
  let draws = 0, triangles = 0, resources = 0
  tavern.root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    draws++
    triangles += o.geometry.attributes.position.count / 3
    assert.equal(o.material.onBeforeCompile, outsideTable)
    assert.equal(o.material.fog, false)
    assert.equal(o.castShadow, false)
    for (const resource of [o.geometry, o.material, o.material.map]) {
      if (!resource) continue
      resources++
      resource.addEventListener("dispose", () => resources--)
    }
  })
  assert.ok(draws > 0 && draws <= 15)
  assert.ok(triangles < 30000)
  tavern.dispose()
  table.dispose()
  assert.equal(resources, 0)
  assert.equal(stage.children.length, 0)
})
