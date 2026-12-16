// In-game Thalbern. The face selection and both edges of the
// seam are authored on the packed SkinTokens meshes, before any reordering.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { MathUtils, Matrix4, Quaternion, Vector3 } from "three"
import fs from "node:fs"
import { KHRTextureBasisu } from "@gltf-transform/extensions"
import { BOW_NOCK_TIME } from "../../../packages/stage/src/figures/hold.ts"
import { gearBinder } from "../../pipeline/rigid-gear.ts"
import { posed } from "../../pipeline/pose.ts"
import { gltfIO } from "../../pipeline/gltf.ts"

const base = "thalbern-skintokens"
const id = "thalbern-scabbard"
const src = "../" + base + "/"
const cuts = [
  {
    sha: "f91aa4432921e0ac4ded190c5b0d36c6bb13d7fc3cfed82ea7a38152423300cc",
    faces: [
      [103262], [103264], [103266, 103283], [103287, 103314], [103317, 103320],
      [103322], [103324], [103350, 103419], [103428, 103586], [103613, 103620],
      [103670, 103674], [103712, 103784], [103820, 103823], [103827, 104099],
      [104107, 104861], [104903], [110294, 110296], [110315, 110328],
      [111583, 111606], [130949, 130965], [130967, 130971], [130977],
    ],
    front: [54417, 54453, 54419, 54420, 54422, 54423, 54435, 54437, 55274, 58047, 58043, 58041, 58039, 54757, 54755, 54753],
    back: [54529, 54616, 54617, 54634, 54635, 54638, 54667, 54668, 54669, 54691, 54692, 54733],
  },
  {
    sha: "553734129d51f6606c11f6b4e93012a2599630426e62438abfb7c286d4357330",
    faces: [[8059, 8105], [8258, 8265], [8267, 8299]],
    front: [5185, 5207, 5058],
    back: [5087, 5044, 5059],
  },
  {
    sha: "59032e651930ad01d02d57d4a9e59bfac0c574c1b0ba13b8df66b24b36a1600c",
    faces: [[2853, 2884]],
    front: [1930, 1921, 1920],
    back: [1798, 1919],
  },
]

// Author a pivot in the original mesh coordinates, then express it
// relative to the pelvis. Only the accessory moves around this joint.
function beltPivot(doc, name, center, direction) {
  const skin = doc.getRoot().listSkins()[0]
  const bind = skin.getInverseBindMatrices()
  const hips = new Matrix4().fromArray(bind.getElement(0, []))
  const pivot = new Vector3(...center).applyMatrix4(hips)
  const axis = new Vector3(...direction).transformDirection(hips)
  const node = doc.createNode(name).setTranslation(pivot.toArray())
  const index = skin.listJoints().length
  skin.listJoints()[0].addChild(node)
  skin.addJoint(node)
  const inverse = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(hips)
  bind.setArray(new Float32Array([...bind.getArray(), ...inverse.toArray()]))
  function rotate(clip, frames) {
    const values = frames.flatMap(([, angle]) => new Quaternion().setFromAxisAngle(axis, angle * Math.PI / 180).toArray())
    const stream = (type, data) => doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(bind.getBuffer())
    const sampler = doc.createAnimationSampler()
      .setInput(stream("SCALAR", frames.map(([t]) => t)))
      .setOutput(stream("VEC4", values))
    clip.addSampler(sampler)
    clip.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("rotation").setSampler(sampler))
  }
  return { index, rotate }
}

function belt(doc) {
  const root = doc.getRoot()
  const sheath = beltPivot(doc, "Scabbard.L", [0.17, 0.108, 0.117], [-0.92, 0, 0.392])
  // The two ground moves need clearance as the hips roll over.
  const keys = {
    Dodge: [[0.54, 0], [0.61, 4], [0.69, 20], [0.76, 43], [0.8, 47], [0.85, 44], [0.94, 25], [1.05, 5], [1.13, 0]],
    Fall: [[0.70, 0], [0.82, 5], [0.92, 13], [1.02, 8], [1.2, 0]],
  }
  for (const [name, frames] of Object.entries(keys)) {
    sheath.rotate(root.listAnimations().find(c => c.getName() === name), frames)
  }

  // A high step lifts the front knife out to the side. Bake this once
  // per clip in hip space, independent of the figure's turn or lean.
  const front = beltPivot(doc, "Knife.R", [-0.116, 0.195, 0.141], [-0.2, 0, -1])
  const joints = root.listSkins()[0].listJoints()
  const bone = name => joints.find(n => n.getName() === name)
  const hip = bone("RightUpLeg"), knee = bone("RightLeg")
  for (const clip of root.listAnimations()) {
    const pose = posed(clip)
    const end = Math.max(...clip.listSamplers().map(s => s.getInput().getMax([])[0]))
    const steps = Math.round(end * 30)
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const time = end * i / steps
      const world = pose(time)
      const leg = new Vector3().fromArray(world(knee), 12).sub(new Vector3().fromArray(world(hip), 12))
      leg.transformDirection(new Matrix4().fromArray(world(joints[0])).invert())
      const lift = Math.atan2(leg.z, -leg.y) * 180 / Math.PI
      return [time, Math.min(34, Math.max(0, lift - 12) * 0.38)]
    })
    if (frames.some(([, angle]) => angle > 0)) front.rotate(clip, frames)
  }
  return { scabbard: sheath.index, frontKnife: front.index }
}

// On his back the pack supports some of his weight. Ease the pelvis
// up through the contact and let the bow turn flat against the ground.
function groundContact(doc, socket) {
  const root = doc.getRoot()
  const hips = root.listSkins()[0].listJoints()[0]
  const smooth = MathUtils.smoothstep
  const lift = {
    Dodge: t => (0.064 * smooth(t, 0.49, 0.63) + 0.016 * smooth(t, 0.66, 0.73)) * (1 - smooth(t, 0.74, 0.86)),
    Fall: t => 0.066 * smooth(t, 0.81, 0.93) - 0.018 * smooth(t, 1.12, 1.26),
  }
  for (const [name, height] of Object.entries(lift)) {
    const clip = root.listAnimations().find(c => c.getName() === name)
    const track = clip.listChannels().find(c => c.getTargetNode() === hips && c.getTargetPath() === "translation").getSampler()
    const times = Array.from(track.getInput().getArray())
    const positions = track.getOutput()
    times.forEach((t, i) => {
      const [x, y, z] = positions.getElement(i, [])
      positions.setElement(i, [x, y + height(t), z])
    })
    const sample = posed(clip)
    const turns = times.flatMap(t => {
      const matrix = new Matrix4().fromArray(sample(t)(socket))
      const up = new Vector3(0, 1, 0).transformDirection(matrix)
      const flat = new Vector3(up.x, 0, up.z).normalize()
      const contact = 1 - smooth(matrix.elements[13], -0.79, -0.27)
      const world = new Quaternion().setFromRotationMatrix(matrix)
      const turn = new Quaternion().setFromUnitVectors(up, flat)
      const target = world.clone().invert().multiply(turn).multiply(world)
      return new Quaternion().fromArray(socket.getRotation()).multiply(new Quaternion().slerp(target, contact)).toArray()
    })
    const sampler = doc.createAnimationSampler().setInput(track.getInput())
      .setOutput(doc.createAccessor().setType("VEC4").setArray(new Float32Array(turns)).setBuffer(positions.getBuffer()))
    clip.addSampler(sampler)
    clip.addChannel(doc.createAnimationChannel().setTargetNode(socket).setTargetPath("rotation").setSampler(sampler))
  }
}

// The back socket follows exactly the same joint as the quiver. Author
// the transform in bind space, then express it relative to the upper back.
function bowSocket(doc) {
  const skin = doc.getRoot().listSkins()[0]
  const spine = skin.listJoints().findIndex(n => n.getName() === "Spine2")
  assert.ok(spine >= 0)
  const bind = new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(spine, []))
  const up = new Vector3(-0.59, 0.81, 0).normalize()
  const across = new Vector3(0, 0, 1)
  const basis = new Matrix4().makeBasis(across, up, across.clone().cross(up))
  const socket = doc.createNode("BowStow")
    .setTranslation(new Vector3(0.004, 0.421, -0.228).applyMatrix4(bind).toArray())
    .setRotation(new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(bind).multiply(basis)).toArray())
  skin.listJoints()[spine].addChild(socket)
  groundContact(doc, socket)
  return spine
}

// Signed distances in the source mesh's thousandths. Each knife runs
// diagonally down the right hip. The guards are wider than the handles.
function knife(x, y, z) {
  const along = z > 0 ? x + 178 - 0.31 * y : x + 168 - 0.39 * y
  const width = Math.max(23, 44 - Math.max(0, Math.abs(y - 150) - 21))
  const depth = z > 0 ? z - 128 : -z - (y < 60 ? 98 : 87)
  return Math.min(width - Math.abs(along), depth, y + 53, 280 - y)
}

// Follow the diagonal case up to the rim. Above the shoulder the fan
// of feathers is wider. The sloped inner edge leaves the hair untouched.
function quiver(x, y, z) {
  const flare = Math.max(0, Math.min(1, (y - 595) / 90))
  const band = 83 + 50 * flare - Math.abs(x + y * 0.5 - 182)
  const depth = -z - 114 - Math.max(0, Math.min(23, (y - 370) / 4)) + 45 * flare
  return Math.min(band, depth, y - 245, 3 * (-x - z - Math.min(222, y - 457)))
}

function separate(mesh, { faces, front, back }, { scabbard, frontKnife }, spine) {
  const pos = mesh.getAttribute("POSITION")
  const bind = gearBinder(mesh)
  const indices = mesh.getIndices()
  const triangles = Array.from(indices.getArray())
  const seam = [...front, ...back]
  const copies = []
  function copy(i) {
    return pos.getCount() + copies.push(i) - 1
  }
  // Keep the upper two corners sewn to the belt. Below that, give the
  // scabbard and trousers independent vertices, including all shape keys.
  const outside = new Map(seam.map(i => [i, i === front[0] || i === back[0] ? i : copy(i)]))
  const rigid = new Set()
  for (const [first, last = first] of faces) {
    for (let k = first * 3; k < (last + 1) * 3; k++) {
      const i = triangles[k]
      triangles[k] = outside.get(i) ?? i
      rigid.add(triangles[k])
    }
  }

  // Close both cut surfaces with opposite winding. Give the two interiors
  // their own UVs and normals so no triangle interpolates across the atlas.
  const cloth = new Map(seam.map(i => [i, copy(i)]))
  const lining = new Map(seam.map(i => [i, outside.get(i) === i ? cloth.get(i) : copy(i)]))
  const height = i => pos.getElement(i, [])[1]
  let a = 0, b = 0
  while (a + 1 < front.length || b + 1 < back.length) {
    const u = front[a], v = back[b]
    const w = b + 1 === back.length || (a + 1 < front.length && height(front[a + 1]) > height(back[b + 1]))
      ? front[++a] : back[++b]
    triangles.push(cloth.get(u), cloth.get(w), cloth.get(v), lining.get(u), lining.get(v), lining.get(w))
  }
  indices.setArray(new (indices.getArray().constructor)(triangles))
  for (const part of [mesh, ...mesh.listTargets()]) {
    for (const attr of part.listAttributes()) {
      const data = attr.getArray()
      const size = attr.getElementSize()
      const next = new data.constructor(data.length + copies.length * size)
      next.set(data)
      copies.forEach((i, k) => next.set(data.subarray(i * size, (i + 1) * size), data.length + k * size))
      attr.setArray(next)
    }
  }
  const uv = mesh.getAttribute("TEXCOORD_0")
  const normal = mesh.getAttribute("NORMAL")
  for (const i of seam) {
    // Project the newly exposed areas onto an intact strip of leather.
    const [, y, z] = pos.getElement(i, [])
    const patch = [(3630 + 1500 * y - 450 * z) / 4096, (522 - 730 * y - 1350 * z) / 4096]
    uv.setElement(cloth.get(i), patch)
    uv.setElement(lining.get(i), patch)
    // The original seam normals turn into the recess under the scabbard.
    // Smooth those edges into the thigh and shade the leather under the belt.
    const n = new Vector3(1, -0.07, (z - 0.026) * 10).normalize().toArray()
    normal.setElement(i, n)
    normal.setElement(cloth.get(i), n)
    const shade = 0.28 + Math.max(0, -y) * 1.6
    mesh.getAttribute("COLOR_0").setElement(cloth.get(i), [shade, shade, shade, 1])
    if (outside.get(i) !== i) normal.setElement(lining.get(i), [-0.9, -0.05, -0.433])
    rigid.add(lining.get(i))
  }

  // The original grip, guard and belt loop sit above the cut. Feather the
  // attachment into the surrounding leather, never into the free end.
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, []).map(n => n * 1000)
    const edge = Math.min(x - 70, 255 - x, y + 36, 345 - y, z - 48, x + 0.8 * z - 235)
    const blade = knife(x, y, z) / 35
    const pack = quiver(x, y, z) / 38
    const joint = rigid.has(i) || edge / 55 >= Math.max(blade, pack) ? scabbard
      : pack > blade ? spine : z > 0 ? frontKnife : 0
    const blend = rigid.has(i) ? 1 : Math.min(1, 1 + Math.max(edge / 55, blade, pack))
    if (blend <= 0) continue
    // Keep UV splits sewn together at the belt. Below the seam the
    // free end angles slightly away from the thigh.
    if (joint === scabbard && (rigid.has(i) || (y >= -10 && blend === 1)) && y < 0) {
      pos.setElement(i, [(x - y * 0.07) / 1000, y / 1000, z / 1000])
    }
    bind(i, joint, blend)
  }
  return 2 * (seam.length - 2)
}

// Keep the nocked frame, including the hand keys and corrective shapes.
// Breathe through the chest, with a small counterturn to steady the gaze.
function bowIdle(doc) {
  const clip = doc.createAnimation("Bow Idle")
  const shot = doc.getRoot().listAnimations().find(c => c.getName() === "Shoot")
  const buffer = doc.getRoot().listBuffers()[0]
  const stream = (type, values) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(new Float32Array(values))
  const times = Array.from({ length: 17 }, (_, i) => 2.5 * i / 16)
  const cycle = stream("SCALAR", times)
  const still = stream("SCALAR", [0, 2.5])
  for (const channel of shot.listChannels()) {
    const node = channel.getTargetNode()
    const path = channel.getTargetPath()
    const sampler = channel.getSampler()
    const output = sampler.getOutput()
    const frame = sampler.getInput().getArray().findIndex(t => Math.abs(t - BOW_NOCK_TIME) < 0.001)
    assert.ok(frame >= 0)
    const width = output.getArray().length / sampler.getInput().getCount()
    const key = Array.from(output.getArray().slice(frame * width, (frame + 1) * width))
    assert.ok(output.getArray() instanceof Float32Array)
    const tilt = path === "rotation" && ({ Spine1: 0.012, Spine2: 0.008, Neck: -0.015 })[node.getName()]
    const values = tilt ? times.flatMap(t => {
      const turn = tilt * Math.cos(2 * Math.PI * t / 2.5)
      return new Quaternion().fromArray(key).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), turn)).toArray()
    }) : [...key, ...key]
    const track = doc.createAnimationSampler().setInput(tilt ? cycle : still).setOutput(stream(output.getType(), values))
    clip.addSampler(track)
    clip.addChannel(doc.createAnimationChannel().setSampler(track).setTargetNode(node).setTargetPath(path))
  }
}

// Only geometry and animation changed. Reuse the already encoded textures.
async function packedCopy(doc, file) {
  const packed = file.replace(".glb", ".ktx2.glb")
  const textures = (await io.read(src + packed)).getRoot().listTextures()
  for (const [i, texture] of doc.getRoot().listTextures().entries()) {
    assert.equal(texture.getName(), textures[i].getName())
    assert.deepEqual(texture.getSize().map(n => Math.ceil(n / 4) * 4), textures[i].getSize())
    assert.equal(textures[i].getMimeType(), "image/ktx2")
    texture.setImage(textures[i].getImage()).setMimeType("image/ktx2")
  }
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === "EXT_texture_webp") ext.dispose()
  doc.createExtension(KHRTextureBasisu).setRequired(true)
  await io.write(packed, doc)
}

const read = file => JSON.parse(fs.readFileSync(src + file))
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n")
const fields = { id, name: "Thalbern (rigid gear and bow)", compareLabel: "Rigid gear", previous: base }
const figure = { ...read("figure.json"), ...fields }
const io = await gltfIO()
for (const [level, lod] of figure.lods.entries()) {
  const bytes = fs.readFileSync(src + lod.file)
  assert.equal(createHash("sha256").update(bytes).digest("hex"), cuts[level].sha, "Expected the packed SkinTokens mesh")
  const doc = await io.readBinary(bytes)
  const root = doc.getRoot()
  assert.equal(root.listSkins()[0].listJoints()[0].getName(), "Hips")
  bowIdle(doc)
  lod.triangles += separate(root.listMeshes()[0].listPrimitives()[0], cuts[level], belt(doc), bowSocket(doc))
  await io.write(lod.file, doc)
  if (level < 2) await packedCopy(doc, lod.file)
  lod.megabytes = +(fs.statSync(lod.file).size / 1024 ** 2).toFixed(2)
  console.log(lod)
}
figure.clips.push("Bow Idle")
figure.rig.bones += 2
figure.source.built = "2026-12-16"
figure.rig.weights = "SkinTokens seed 17 with rigid scabbard, belt knives and quiver"
save("figure.json", figure)
save("character.json", { ...read("character.json"), ...fields,
  stow: "His knives and scabbard hang from his belt. He carries his bow beside the quiver on his back." })
for (const file of [figure.front, figure.thumb]) fs.copyFileSync(src + file, file)
const manifest = read("manifest.json")
manifest.id = id
manifest.status = "runtime"
manifest.provenance.pipeline = "SkinTokens Thalbern with a pivoting scabbard, rigid knives and quiver, and a back socket for the stage bow"
manifest.provenance.source = manifest.files.sourceModel = manifest.files.mainModel
delete manifest.files.editableModel
for (const key of ["mainModel", "runtimeModel", "catalogPng"]) manifest.files[key] = manifest.files[key].replace(base, id)
manifest.actions.push({ ...manifest.actions.find(a => a.id === "Idle"), id: "Bow Idle", source: `${base}/Shoot at ${BOW_NOCK_TIME.toFixed(2)} s`, durationSeconds: 2.5 })
for (const action of manifest.actions) action.file = manifest.files.mainModel
manifest.rig.sockets.push({ role: "back-ranged", name: "BowStow" })
Object.assign(manifest.equipment.slots.find(slot => slot.id === "back-ranged"), {
  supported: true, asset: "packages/stage/src/figures/weapons.ts#bow", socket: "BowStow",
})
manifest.equipment.note = "The stage moves one bow between the BowStow socket and the left hand. The quiver and belt gear stay on the skin."
manifest.catalog.cardImage = manifest.files.catalogPng
manifest.catalog.inspectorRoute = manifest.catalog.inspectorRoute.replace(base, id)
Object.assign(manifest.verification, { browserNarrow: false, dragRotation: false, allActions: false })
manifest.verificationNote = "All 21 clips sampled at all three levels. The mesh check flags the same two folds as SkinTokens."
save("manifest.json", manifest)
