import assert from "node:assert/strict"
import test from "node:test"
import { BufferGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, Skeleton, SkinnedMesh } from "three"
import { EXPRESSIONS, Face, blinkAt } from "./face"

test("idle blinks vary across actors and stop on a fallen figure", () => {
  const samples = (seed: number) => Array.from({ length: 600 }, (_, i) => blinkAt(i / 60, seed))
  assert.notDeepEqual(samples(1), samples(2))
  assert.ok(samples(1).includes(1))
  assert.ok(samples(1).every(x => x >= 0 && x <= 1))
  const face = new Face(new Group(), "actor", { mouth: [0, 0, 24], eyes: [0, 60, 60, 15, 5] })
  face.update(0.1, { yaw: 0.6, pitch: -0.2 }, { open: 0.7, round: 0.35 }, 1, true)
  assert.ok(face.gaze.x > 0 && face.gaze.y > 0)
  assert.equal(face.pose.x, 0.7)
  face.update(1, null, undefined, 0, false)
  assert.ok(face.pose.length() === 0 && face.gaze.length() < 0.001)
})

function fittedCard(names: string[]) {
  const root = new Group()
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute([], 3))
  geometry.morphAttributes.position = names.map(name => {
    const attribute = new Float32BufferAttribute([], 3)
    attribute.name = name
    return attribute
  })
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
  mesh.material.name = "face-card"
  mesh.bind(new Skeleton([]))
  root.add(mesh)
  const face = new Face(root, "actor", { mouth: [0, 0, 24], eyes: [0, 60, 60, 15, 5] })
  face.prepare(root)
  return { face, weights: mesh.morphTargetInfluences! }
}

test("named face slots follow speech and reset after preview without disturbing other targets", () => {
  const names = ["Curl.L", ...Object.keys(EXPRESSIONS).reverse()]
  const { face, weights } = fittedCard(names)
  assert(face.hasExpressions)
  weights[0] = 0.3
  face.preview("smile")
  assert.equal(weights[names.indexOf("smile")], 1)
  face.update(0.1, null, { open: 0.7, round: 0.4 }, 1, false)
  assert.equal(weights[names.indexOf("smile")], 0)
  assert.equal(weights[names.indexOf("jawOpen")], 0.7)
  assert.equal(weights[names.indexOf("mouthFunnel")], 0.4)
  face.preview(null)
  assert.deepEqual(weights, names.map((_, i) => i === 0 ? 0.3 : 0))
})

test("a partial target set leaves the shader and authored slots in control", () => {
  const { face, weights } = fittedCard(["jawOpen", "Curl.L"])
  assert(!face.hasExpressions)
  face.preview("jawOpen")
  assert.equal(face.pose.x, 1)
  assert.deepEqual(weights, [0, 0])
})

test("speech preview clears a smile, matches the shader and returns to neutral", () => {
  const names = Object.keys(EXPRESSIONS)
  const trial = fittedCard(names)
  const original = fittedCard(["Curl.L"])
  const speech = { open: 0.62, round: 0.3, blink: 0.1 }
  trial.face.preview("smile")
  trial.face.preview(speech)
  original.face.preview(speech)
  assert.deepEqual(trial.face.pose, original.face.pose)
  assert.equal(trial.weights[names.indexOf("smile")], 0)
  assert.equal(trial.weights[names.indexOf("jawOpen")], speech.open)
  assert.equal(trial.weights[names.indexOf("mouthFunnel")], speech.round)
  trial.face.preview(null)
  assert(trial.weights.every(w => w === 0))
  assert.equal(trial.face.pose.length(), 0)
})

test("shader brows stay pinned to the lid rim and regain movement away from it", () => {
  const root = new Group()
  function part(name: string, heights: number[]) {
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(heights.flatMap(y => [0, y, 0]), 3))
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
    mesh.material.name = name
    mesh.getVertexPosition = (i, target) => target.fromBufferAttribute(geometry.attributes.position, i)
    root.add(mesh)
    return geometry
  }
  const card = part("face-card", [0.07, 0.07, 0.074, 0.08])
  part("lid", [0.07])
  const face = new Face(root, "actor", { mouth: [0, 0, 24], eyes: [0, 60, 60, 15, 5] })
  face.prepare(root)
  const points = card.attributes.facePoint
  assert.equal(points.getW(0), 0)
  assert.equal(points.getW(1), 0)
  assert.ok(points.getW(2) > 0 && points.getW(2) < 1)
  assert.equal(points.getW(3), 1)
})
