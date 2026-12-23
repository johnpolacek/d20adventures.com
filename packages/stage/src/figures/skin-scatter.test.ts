import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createShared, stageMaterial } from "../materials/atmosphere"
import { createCapsuleShadows } from "../three-kit/capsule-shadows"
import { FigureConditions } from "./conditions"
import {
  applySkinScatter,
  createSkinSwitch,
  markSkinRegions,
  openSkinShadowsOf,
  patchSkinScatter,
  SKIN_REGION_ATTR,
  type SkinPart,
  type SkinSwitch,
  setSkin,
  skinBend,
  skinKey,
  skinPart,
} from "./skin-scatter"

const physical = () => ({
  uniforms: {} as Record<string, { value: unknown }>,
  vertexShader: THREE.ShaderLib.physical.vertexShader,
  fragmentShader: THREE.ShaderLib.physical.fragmentShader,
})
type Shader = ReturnType<typeof physical>
const compile = (m: THREE.Material) => {
  const s = physical()
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)
  return s
}
const count = (s: string, of: string) => s.split(of).length - 1

// As models.ts makes one: conditions, skin and a rim in the stage's own material, then the capsules, then the shadows.
function figure(is: SkinSwitch, part: SkinPart | null, capsules = true) {
  const conditions = new FigureConditions({ id: "a", x: 0, z: 0, height: 1.8 } as never, new THREE.Group())
  const m = stageMaterial(new THREE.MeshStandardMaterial(), createShared(), "figure-rigged-rim", (s) => {
    conditions.patch(s)
    if (part) patchSkinScatter(s as unknown as Shader, is, part)
    s.uniforms.uRim = { value: new THREE.Color("#8fa8c8") }
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += uRim;\n#include <opaque_fragment>")
  })
  if (part) skinKey(m, is, part)
  if (capsules) createCapsuleShadows().patch(m)
  openSkinShadowsOf(m, is)
  return m
}

test("only a person's paint and hands are skin", () => {
  assert.equal(skinPart("hand-card"), "all")
  assert.equal(skinPart("person"), "paint")
  assert.equal(skinPart("gear-sword"), null)
  assert.equal(skinPart("gear-earring"), null)
})

test("three still has every place the patch goes", () => {
  for (const at of ["#include <lights_physical_pars_fragment>", "#include <lights_physical_fragment>", "#include <dithering_fragment>", "#include <common>"])
    assert.equal(count(THREE.ShaderLib.physical.fragmentShader, at), 1, at)
  assert.match(THREE.ShaderChunk.map_fragment, /vec4 sampledDiffuseColor/)
  assert.match(THREE.ShaderChunk.roughnessmap_fragment, /vec4 texelRoughness/)
  assert.match(THREE.ShaderChunk.lights_physical_pars_fragment, /#define RE_Direct\s+RE_Direct_Physical/)
  assert.match(THREE.ShaderChunk.lights_physical_pars_fragment, /diffuseContribution/)
})

test("the patch adds diffuse light and leaves three's own lighting whole", () => {
  const s = physical()
  const skin = createSkinSwitch(true)
  patchSkinScatter(s, skin, "paint")
  assert.equal(s.uniforms.uSkinDistance, skin.uniforms.uSkinDistance)
  assert.match(s.vertexShader, new RegExp(`attribute vec3 ${SKIN_REGION_ATTR};`))
  assert.match(s.fragmentShader, /RE_Direct_Physical\(directLight,/)
  assert.match(s.fragmentShader, /#undef RE_Direct\n#define RE_Direct RE_Direct_Skin/)
  assert.match(s.fragmentShader, /reflectedLight\.directDiffuse \+= skinShare/)
  assert.doesNotMatch(s.fragmentShader, /directSpecular \+=/)
  const hand = physical()
  patchSkinScatter(hand, skin, "all")
  assert.match(hand.fragmentShader, /skinShare = 1\.0;/)
  assert.doesNotMatch(hand.fragmentShader, /sampledDiffuseColor\.rgb/)
})

// The same sums as the GLSL, to hold what it promises: no more light where skin faces the lamp, and an unbroken edge.
test("the wrapped cosine only lights the edge", () => {
  const soft = (x: number, w: number) => (x >= w ? Math.max(x, 0) : Math.max(x + w, 0) ** 2 / Math.max(4 * w, 1e-6))
  for (const w of [0, 0.02, 0.2, 0.5]) {
    for (let x = -1; x <= 1; x += 0.01) {
      const more = soft(x, w) - Math.max(x, 0)
      assert.ok(more >= -1e-9)
      if (Math.abs(x) >= w + 1e-9) assert.ok(Math.abs(more) < 1e-9, `${x} ${w}`)
      assert.ok(more <= w / 4 + 1e-9)
    }
    assert.ok(Math.abs(soft(w - 1e-6, w) - soft(w + 1e-6, w)) < 1e-4)
  }
})

test("off, a skin material compiles to the shader and key of one that never had skin", () => {
  const off = figure(createSkinSwitch(false), "paint")
  const none = figure(createSkinSwitch(false), null)
  assert.equal(off.customProgramCacheKey(), none.customProgramCacheKey())
  const [a, b] = [compile(off), compile(none)]
  assert.equal(a.fragmentShader, b.fragmentShader)
  assert.equal(a.vertexShader, b.vertexShader)
  // three keeps the uniforms of the last program compiled, so the other side of the switch has to hold them too.
  assert.ok(a.uniforms.uSkinView && a.uniforms.uSkinDistance)
})

test("each side of the switch, and each part, has a program of its own", () => {
  const skin = createSkinSwitch(false)
  const [face, hand, cloth] = [figure(skin, "paint"), figure(skin, "all"), figure(skin, null)]
  const before = face.customProgramCacheKey()
  const version = face.version
  setSkin(skin, [face, hand], true)
  assert.ok(face.version > version)
  assert.equal(new Set([before, face.customProgramCacheKey(), hand.customProgramCacheKey()]).size, 3)
  assert.equal(cloth.customProgramCacheKey(), before)
  setSkin(skin, [face, hand], true, true)
  assert.equal(skin.uniforms.uSkinView.value, 1)
  setSkin(skin, [face, hand], false)
  assert.equal(face.customProgramCacheKey(), before)
})

test("it sits with conditions, a rim and the capsule shadows, and opens their lookups to the soft edge", () => {
  const s = compile(figure(createSkinSwitch(true), "paint"))
  assert.match(s.fragmentShader, /uConditions/)
  assert.match(s.fragmentShader, /outgoingLight \+= uRim;/)
  assert.match(s.fragmentShader, /float capsuleShadow\(/)
  assert.match(s.fragmentShader, /RE_Direct_Skin/)
  assert.equal(count(s.fragmentShader, "dot( geometryNormal, directLight.direction ) > 0.0"), 0)
  assert.ok(count(s.fragmentShader, "dot( geometryNormal, directLight.direction ) > skinEdge") >= 3)
  assert.ok(s.fragmentShader.indexOf("float skinEdge") < s.fragmentShader.indexOf("> skinEdge"))
  // With no capsules three looks every shadow up, so there is nothing to open.
  assert.match(compile(figure(createSkinSwitch(true), "paint", false)).fragmentShader, /#include <lights_fragment_begin>/)
})

function person() {
  const bones = ["Hips", "Head", "LeftArm", "LeftHand"].map((name) => Object.assign(new THREE.Bone(), { name }))
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3))
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(12), 3))
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 2, 0, 0, 3, 0, 0, 0]), 4))
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0, 1, 0, 0, 0]), 4))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: "person" }))
  mesh.bind(new THREE.Skeleton(bones))
  return mesh
}

test("points are marked by the bones they go with", () => {
  const mesh = person()
  assert.ok(markSkinRegions(mesh))
  assert.deepEqual([...mesh.geometry.attributes[SKIN_REGION_ATTR].array], [0, 0, 0, 0, 255, 0, 0, 0, 128, 128, 0, 0, 0, 0, 0, 0])
  assert.equal(markSkinRegions(new THREE.Mesh(new THREE.BoxGeometry())), false)
})

test("a ball turns by one over its radius, in metres, whatever the mesh is packed in", () => {
  const bone = new THREE.Bone()
  bone.scale.setScalar(0.5)
  const g = new THREE.SphereGeometry(0.08, 48, 32)
  const mesh = new THREE.SkinnedMesh(g)
  mesh.bind(new THREE.Skeleton([bone], [new THREE.Matrix4()]))
  const bend = skinBend(mesh)
  for (const b of bend) assert.ok(Math.abs(b - 25) < 0.5, `${b}`)
})

test("outside a stage it patches a figure's own materials and leaves its gear alone", () => {
  const gear = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: "gear-sword" }))
  const mesh = person()
  const root = new THREE.Group().add(mesh, gear)
  const skin = createSkinSwitch()
  const { materials, set } = applySkinScatter(root, skin)
  assert.deepEqual(materials, [mesh.material])
  assert.equal(compile(materials[0]).fragmentShader, THREE.ShaderLib.physical.fragmentShader)
  set(true)
  assert.match(compile(materials[0]).fragmentShader, /RE_Direct_Skin/)
  assert.equal(compile(gear.material).fragmentShader, THREE.ShaderLib.physical.fragmentShader)
})
