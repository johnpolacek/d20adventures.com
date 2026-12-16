// Check the exported files, including any quantization or reordering on write.
import assert from "node:assert/strict"
import fs from "node:fs"
import { Vector3 } from "three"
import { bow, disposeWeaponGroup } from "../../../packages/stage/src/figures/weapons.ts"
import { gltfIO } from "../../pipeline/gltf.ts"
import { mul, posed, positionsAt, skinPoint } from "../../pipeline/pose.ts"

// Include the actual stage bow in the contact test. Only its socket
// lives in the GLB, and the nocked arrow is hidden when stowed.
const prop = bow(undefined, undefined, true).group
const stowed = []
prop.updateMatrixWorld(true)
prop.traverseVisible(node => {
  if (!node.isMesh) return
  const pos = node.geometry.getAttribute("position")
  for (let i = 0; i < pos.count; i++) stowed.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld))
})
disposeWeaponGroup(prop)
const io = await gltfIO()
const figure = JSON.parse(fs.readFileSync("figure.json"))
for (const lod of figure.lods) {
  const doc = await io.read(lod.file)
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const binds = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []))
  const joint = name => joints.findIndex(j => j.getName() === name)
  for (const name of ["Scabbard.L", "Knife.R"]) assert.equal(joints[joint(name)].getParentNode().getName(), "Hips")
  const socket = root.listNodes().find(n => n.getName() === "BowStow")
  assert.equal(socket.getParentNode(), joints[joint("Spine2")])
  assert.equal(joints.length, figure.rig.bones)
  const mesh = root.listMeshes()[0]
  assert.equal(mesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0), lod.triangles)
  const body = mesh.listPrimitives()[0]
  const position = body.getAttribute("POSITION")
  const indices = body.getAttribute("JOINTS_0")
  const weights = body.getAttribute("WEIGHTS_0")
  const rest = positionsAt(doc, body, null)(0)
  // UV splits and the two new faces have distinct vertices. Across every
  // edge of the repair, both sides must agree on position and skinning.
  const keys = []
  for (let i = 0; i < position.getCount(); i++) {
    const [x, y, z] = rest(i)
    if (x < 0.15 || x > 0.36 || y < -0.49 || y > 0.025 || z < -0.08) continue
    keys[i] = [x, y, z, ...indices.getElement(i, []), ...weights.getElement(i, [])].join(",")
  }
  const faces = body.getIndices().getArray()
  const open = new Set()
  for (let i = 0; i < faces.length; i++) {
    const a = keys[faces[i]], b = keys[faces[i % 3 === 2 ? i - 2 : i + 1]]
    if (a && b && a !== b && !open.delete(b + " " + a)) open.add(a + " " + b)
  }
  assert.equal(open.size, 0, "Open seam at the left thigh")
  // Pick by position so we also catch a vertex mistakenly assigned to the thigh.
  const groups = {
    scabbard: ["Scabbard.L", [[122, 306, 164], [139, 206, 152], [175, 103, 132], [234, -105, 65], [263, -244, 26], [330, -445, -28]]],
    front: ["Knife.R", [[-98, 270, 151], [-133, 155, 173], [-154, 65, 149], [-193, -45, 157]]],
    rear: ["Hips", [[-76, 253, -103], [-124, 148, -146], [-144, 60, -116], [-190, -40, -125]]],
    quiver: ["Spine2", [[20, 279, -218], [-53, 463, -209], [-130, 635, -206], [-194, 780, -200], [-206, 880, -157], [-261, 815, -123]]],
  }
  const vertices = Array.from({ length: position.getCount() }, (_, i) => new Vector3(...rest(i)))
  const groupsToCheck = Object.entries(groups).map(([name, [bone, marks]]) => {
    const samples = marks.map(mark => {
      const target = new Vector3(...mark).multiplyScalar(0.001)
      let distance = Infinity, index = -1
      for (const [i, vertex] of vertices.entries()) {
        const d = target.distanceTo(vertex)
        if (d < distance) {
          distance = d
          index = i
        }
      }
      assert.ok(distance < 0.045, name)
      const j = indices.getElement(index, []), w = weights.getElement(index, [])
      assert.equal(j[0], joint(bone), name)
      assert.equal(w[0], 1, name)
      return { index, j, w }
    })
    return { name, samples }
  })
  const points = (at, world) => {
    const matrices = joints.map((joint, i) => mul(world(joint), binds[i]))
    return groupsToCheck.map(({ samples }) => samples.map(({ index, j, w }) =>
      new Vector3(...skinPoint(at(index), j, w, matrices))))
  }
  const original = points(rest, posed(null)(0))
  const clips = root.listAnimations()
  assert.deepEqual(clips.map(c => c.getName()).sort(), figure.clips.slice().sort())
  let drift = 0, frames = 0, low = Infinity
  for (const clip of clips) {
    const sample = posed(clip)
    const shape = positionsAt(doc, body, clip)
    const duration = Math.max(...clip.listSamplers().map(s => s.getInput().getMax([])[0]))
    for (let f = 0; f <= Math.ceil(duration * 60); f++) {
      const time = Math.min(duration, f / 60)
      const world = sample(time)
      if (clip.getName() !== "Shoot") {
        const m = world(socket)
        for (const v of stowed) low = Math.min(low, m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13])
      }
      for (const [g, p] of points(shape(time), world).entries()) {
        for (const point of p) low = Math.min(low, point.y)
        for (let i = 0; i < p.length; i++) {
          for (let k = 0; k < i; k++) {
            drift = Math.max(drift, Math.abs(p[i].distanceTo(p[k]) - original[g][i].distanceTo(original[g][k])))
          }
        }
      }
      frames++
    }
  }
  console.log(lod.file, frames, "samples, max change", (1000 * drift).toFixed(5), "mm, lowest point", low.toFixed(4))
  assert.ok(drift < 0.0001, "Gear flexes by more than 0.1 mm")
  assert.ok(low > -0.91, "Gear passes through the floor")
}
