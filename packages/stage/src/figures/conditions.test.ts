import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { FigureConditions } from "./conditions"

const cast = { id: "lyra", name: "Lyra", role: "", art: { front: "" }, x: 1, y: 2, z: 3, ry: 0, height: 1.8, walk: 0, walking: false, stride: 0 }

test("conditions share uniforms across skins, follow the figure and hold still without motion", () => {
  const group = new THREE.Group()
  const member = { ...cast }
  const state = new FigureConditions(member, group)
  const skin = () => {
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms
    state.patch(shader)
    return shader.uniforms
  }
  const near = skin()
  state.set(["burning", "invisible"])
  const far = skin()
  assert.equal(near.uConditions, far.uConditions)
  assert.notEqual(near.uConditions.value, 0)
  state.update(.25, true, 0)
  const cloud = group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  const u = cloud.material.uniforms
  assert.equal(u.uLoop.value, true)
  assert.deepEqual(u.uAnchor.value.toArray(), [1, 2, 3])
  assert.equal(u.uTime.value, .25)
  assert.ok(u.uGlobalAlpha.value < 1)
  member.x = 6
  state.update(0, true, 1)
  assert.equal(u.uAnchor.value.x, 6)
  assert.ok(u.uAnchor.value.y < 2)
  assert.equal(near.uConditionTime.value, .25)
  assert.equal(u.uTime.value, .25)
  state.update(0, false, 0)
  assert.equal(cloud.visible, false)
  state.set([])
  assert.equal(far.uConditions.value, 0)
  assert.equal(group.children.length, 0)
})

test("stacking, reordering and expiring marks leave unaffected particles running", () => {
  const group = new THREE.Group()
  const state = new FigureConditions(cast, group)
  state.set(["blessed", "poisoned", "blessed"])
  assert.equal(group.children.length, 2)
  const [gold, poison] = group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]
  let disposed = 0
  poison.material.addEventListener("dispose", () => disposed++)
  poison.geometry.addEventListener("dispose", () => disposed++)
  state.set(["poisoned", "blessed"])
  assert.equal(disposed, 0)
  state.set(["blessed", "frozen"])
  assert.equal(disposed, 2)
  assert.deepEqual(group.children, [gold])
  state.set([])
  assert.equal(group.children.length, 0)
})
