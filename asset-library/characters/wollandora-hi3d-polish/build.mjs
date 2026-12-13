import { cycle, clearance, hipTrack, plant } from "./motion.mjs"
import { measureGaits } from "../../pipeline/gait.ts"
import fs from "node:fs"
import { execFileSync } from "node:child_process"
import { Matrix4, Quaternion, Vector3 } from "three"
import { gltfIO } from "../../pipeline/gltf.ts"
import { wreath, portrait, far, folds } from "./detail.mjs"

execFileSync("shasum", ["-a", "256", "-c", "original.sha256"])
const io = await gltfIO()
const brief = JSON.parse(fs.readFileSync("character.json"))
const base = "../" + brief.trialOf + "/"
const figure = JSON.parse(fs.readFileSync(base + "figure.json"))
Object.assign(figure, {
  id: brief.id,
  compareLabel: brief.compareLabel,
  previous: brief.trialOf,
  note: "Staff grip, sleeves and portrait",
})
figure.source.built = "2026-12-12"

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// The staff solver reads the rest direction of Middle1. Hyper3D placed
// that joint in the sleeve. Keep the whole closed grip on RightHand.
function grip(root, skin) {
  const joints = skin.listJoints()
  const wrist = joints[28]
  const middle = joints[35]
  const knuckle = new Vector3(-0.478, 0.209, 0.291)
  middle.setTranslation(knuckle.applyMatrix4(new Matrix4().fromArray(wrist.getWorldMatrix()).invert()).toArray())
  for (let i = 35; i <= 37; i++) {
    skin.getInverseBindMatrices().setElement(i, new Matrix4().fromArray(joints[i].getWorldMatrix()).invert().toArray())
  }
  // The clips were retargeted against the old fist. Ease the roll and
  // wrist back toward the bind orientation when the staff IK releases.
  for (const clip of root.listAnimations()) {
    for (const ch of clip.listChannels()) {
      const node = ch.getTargetNode()
      if (ch.getTargetPath() !== "rotation" || (node !== wrist && node !== joints[55])) continue
      const track = ch.getSampler().getOutput()
      const rest = new Quaternion().fromArray(node.getRotation())
      for (let i = 0; i < track.getCount(); i++) {
        const q = new Quaternion().fromArray(track.getElement(i, []))
        track.setElement(i, rest.clone().slerp(q, 0.32).toArray())
      }
    }
  }
}

function sleeve(p) {
  const pos = p.getAttribute("POSITION")
  const j = p.getAttribute("JOINTS_0")
  const w = p.getAttribute("WEIGHTS_0")
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, [])
    const ids = j.getElement(i, [])
    const weights = w.getElement(i, [])
    if (x < -0.25 && y < 0.41 && y > -0.4 && (ids.some((k) => (k >= 27 && k <= 43) || k === 55) || x < -0.39)) {
      const hand = smooth(0.125, 0.213, z)
      const roll = smooth(0.02, 0.183, z) * (1 - hand)
      const seam = weights.reduce((s, v, n) => s + ([26, 53].includes(ids[n]) ? v : 0), 0) * (1 - smooth(0, 0.09, z))
      const drape = 0.64 * smooth(0.32, -0.18, y)
      const upper = (seam + (1 - seam) * drape) * (1 - hand - roll)
      const parts = [
        [28, hand],
        [55, roll],
        [26, upper],
        [27, Math.max(0, 1 - hand - roll - upper)],
      ].sort((a, b) => b[1] - a[1])
      j.setElement(
        i,
        parts.map((t) => t[0]),
      )
      w.setElement(
        i,
        parts.map((t) => t[1]),
      )
    }
  }
  // Match the four influences the viewer actually uses.
  for (const s of ["JOINTS_1", "WEIGHTS_1", "JOINTS_2", "WEIGHTS_2"]) {
    const attr = p.getAttribute(s)
    if (attr) attr.dispose()
  }
  for (let i = 0; i < w.getCount(); i++) {
    const values = w.getElement(i, [])
    const total = values.reduce((s, v) => s + v, 0)
    const bytes = values.map((v) => Math.round((v * 255) / total))
    bytes[bytes.indexOf(Math.max(...bytes))] += 255 - bytes.reduce((s, v) => s + v, 0)
    w.setElement(
      i,
      bytes.map((v) => v / 255),
    )
  }
}

const lifts = new Map()
for (const level of figure.lods.toReversed()) {
  const distant = level.file === "lod2.glb"
  const doc = await io.read(base + (distant ? "lod1.glb" : level.file))
  const root = doc.getRoot()
  const skin = root.listSkins()[0]
  figure.rig.bones = skin.listJoints().length
  grip(root, skin)
  for (const p of root.listMeshes()[0].listPrimitives()) sleeve(p)
  const [body, face] = root.listMeshes()[0].listPrimitives()
  wreath(body)
  await portrait(doc, face)
  if (level.file === "lod0.glb") folds([body, face])
  if (distant) await far(root)
  for (const clip of root.listAnimations()) {
    cycle(clip)
    const name = clip.getName()
    if (name === "Cast") plant(skin, clip)
    if (!["Sidestep", "Hit", "Fall"].includes(name)) continue
    if (distant) lifts.set(name, clearance(root, clip))
    const hip = hipTrack(clip)
    lifts.get(name).forEach((dy, i) => {
      const [x, y, z] = hip.getElement(i, [])
      hip.setElement(i, [x, y + dy, z])
    })
  }
  if (level.file === "lod0.glb") figure.motion.gaits = measureGaits(doc, figure.height)
  level.triangles = (body.getIndices().getCount() + face.getIndices().getCount()) / 3
  await io.write(level.file, doc)
  level.megabytes = +(fs.statSync(level.file).size / 1048576).toFixed(2)
  console.log(level)
}
fs.writeFileSync("figure.json", JSON.stringify(figure, null, 2) + "\n")
