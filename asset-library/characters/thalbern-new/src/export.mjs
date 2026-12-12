import { gltfIO, packMeshopt } from "../../../pipeline/gltf.ts"
import { measureGaits } from "../../../pipeline/gait.ts"
import { retarget } from "../../../pipeline/retarget.ts"
import { qmul, qinv, qmix, qunit } from "../../../pipeline/quat.ts"
import { createRequire } from "node:module"
const { cloneDocument, simplifyPrimitive, prune, weld, joinPrimitives } = createRequire(import.meta.url)("@gltf-transform/functions")
import { MeshoptSimplifier } from "meshoptimizer"
import { facial } from "./expression.mjs"
import { condition, contact, settle } from "./pose.mjs"
import sharp from "sharp"
import fs from "node:fs"

const io = await gltfIO()
await MeshoptSimplifier.ready
const rig = await io.read("work/bind.glb"),
  root = rig.getRoot()
const brief = JSON.parse(fs.readFileSync("character.json"))
const manifest = JSON.parse(fs.readFileSync("manifest.json"))
const ual = await io.read("../../moves/ual1.glb")
const joint = (n) => root.listNodes().find((j) => j.getName() === n)
function track(clip, n) {
  return clip
    .listChannels()
    .find((c) => c.getTargetNode() === joint(n) && c.getTargetPath() === "rotation")
    ?.getSampler()
}
function add(clip, bone, input, values) {
  const output = rig.createAccessor().setBuffer(root.listBuffers()[0]).setType("VEC4").setArray(values)
  const s = rig.createAnimationSampler().setInput(input).setOutput(output)
  clip.addSampler(s).addChannel(rig.createAnimationChannel().setTargetNode(joint(bone)).setTargetPath("rotation").setSampler(s))
}
function twists(clip, side) {
  const arm = side + "Arm",
    elbow = side + "ForeArm",
    hand = side + "Hand"
  const a = track(clip, arm),
    e = track(clip, elbow),
    h = track(clip, hand)
  const half = new Float32Array(a.getOutput().getArray().length),
    roll = new Float32Array(half.length)
  const rest = (n) => joint(n).getRotation()
  for (let i = 0; i < half.length / 4; i++) {
    const get = (s) => s.getOutput().getElement(i, [])
    const delta = qmul(get(a), qinv(rest(arm)))
    half.set(qmul(qmix([0, 0, 0, 1], delta, 0.72), rest(arm + "Half")), 4 * i)
    // In Blender a bone points along local Y. Leave the hinge motion at
    // the elbow, and pass long-axis pronation down toward the wrist.
    const rel = qmul(qinv(rest(elbow)), get(e))
    const twist = qunit([0, rel[1], 0, rel[3]])
    const raw = qmul(twist, get(h))
    const relHand = qmul(raw, qinv(rest(hand)))
    const axial = qunit([0, relHand[1], 0, relHand[3]])
    const swing = qmul(relHand, qinv(axial))
    const theta = 2 * Math.acos(Math.min(1, Math.abs(swing[3])))
    const handTurn = qmul(qmul(qmix([0, 0, 0, 1], swing, Math.min(1, 0.83 / (theta || 1))), axial), rest(hand))
    e.getOutput().setElement(i, qmul(get(e), qinv(twist)))
    h.getOutput().setElement(i, handTurn)
    const total = qmul(handTurn, qinv(rest(hand)))
    roll.set(qmul(qmix([0, 0, 0, 1], qunit([0, total[1], 0, total[3]]), 0.9), rest(side + "ForeArmRoll")), 4 * i)
  }
  add(clip, arm + "Half", a.getInput(), half)
  const mid = new Float32Array(roll.length)
  for (let i = 0; i < roll.length; i += 4) mid.set(qmix([0, 0, 0, 1], roll.subarray(i, i + 4), 0.5), i)
  add(clip, side + "ForeArmMid", a.getInput(), mid)
  add(clip, side + "ForeArmRoll", a.getInput(), roll)
}
for (const [name, source] of Object.entries(brief.borrowed)) {
  const parts = []
  for (const take of source.split("+"))
    parts.push(
      take.startsWith("ual1:") ? { library: ual, clip: take.slice(5) } : { library: await io.read("../../moves/" + take + ".glb") },
    )
  if (name === "Shoot") {
    parts[0].to = 1.5
    parts[1].to = 0.72
  }
  // UAL's two gaits have a repeated end sample.
  if (name === "Walk") parts[0].to = 40 / 30
  if (name === "Run") parts[0].to = 28 / 30
  const duration = retarget(rig, parts, name, { loop: name === "Idle" })
  if (!duration) throw Error(name)
  const clip = root.listAnimations().at(-1)
  condition(root, clip)
  for (const side of ["Left", "Right"]) twists(clip, side)
  settle(rig, clip)
  contact(root, clip)
  facial(rig, clip)
  const action = manifest.actions.find((v) => v.id === name)
  action.durationSeconds = +duration.toFixed(4)
  action.source = source
}
const tints = {
  Hands: [0.42, 0.36, 0.34],
  Hide: [0.78, 0.76, 0.76],
  Steel: [0.71, 0.72, 0.74],
  Skin: [0.77, 0.79, 0.84],
  Eye: [1, 1, 1],
  Profile: [0.92, 0.94, 0.97],
  Fibre: [0.69, 0.67, 0.65],
  Hair: [0.51, 0.65, 0.82],
  Linen: [0.34, 0.46, 0.38],
}
for (const mat of root.listMaterials()) {
  if (mat.getMetallicRoughnessTexture() && mat.getName() !== "Skin") mat.setMetallicFactor(mat.getName() === "Bronze" ? 0.89 : 0.73)
  mat.setBaseColorFactor([...(tints[mat.getName()] || [1, 1, 1]), 1])
}
function count(doc) {
  return doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + p.getIndices().getCount() / 3, 0)
}
const source = count(rig),
  lods = []
for (const lod of process.argv.includes("--draft") ? [0] : [0, 1, 2]) {
  const d = cloneDocument(rig)
  if (lod) {
    for (const node of d.getRoot().listNodes()) {
      if (!node.getMesh()) continue
      const id = parseInt(node.getName())
      if (id === 4 || (lod === 2 && [2, 5].includes(id) && !node.getName().includes("Wetline"))) {
        node.dispose()
        continue
      }
      for (const p of node.getMesh().listPrimitives()) {
        simplifyPrimitive(p, {
          simplifier: MeshoptSimplifier,
          ratio: id === 8 ? [1, 0.61, 0.24][lod] : id === 1 ? [1, 0.39, 0.076][lod] : [1, 0.184, 0.052][lod],
          error: lod === 1 ? 0.024 : 0.11,
        })
      }
    }
  }
  // Restore the very top of the hair after simplification.
  const scalp = d
    .getRoot()
    .listNodes()
    .filter((n) => /^0[15] /.test(n.getName()))
    .flatMap((n) => n.getMesh().listPrimitives())
    .map((p) => p.getAttribute("POSITION"))
  const peak = Math.max(...scalp.map((a) => a.getMax([])[1]))
  for (const a of scalp)
    for (let i = 0; i < a.getCount(); i++) {
      const p = a.getElement(i, [])
      if (p[1] > 1.754) {
        p[1] += ((1.82 - peak) * (p[1] - 1.754)) / (peak - 1.754)
        a.setElement(i, p)
      }
    }
  // One bind matrix set for the whole actor, including the lower copies.
  // Consolidate soft materials into the first primitive with per-vertex tint.
  const groups = new Map(),
    nodes = d
      .getRoot()
      .listNodes()
      .filter((n) => n.getMesh())
  const body = d
    .getRoot()
    .listMaterials()
    .find((m) => m.getName() === "Hide")
  for (const n of nodes)
    for (const p of n.getMesh().listPrimitives()) {
      let m = p.getMaterial()
      if (["Hide", "Hands", "Profile"].includes(m.getName())) {
        const tint = n.getName().includes("Upper lid")
          ? [0.41, 0.33, 0.32]
          : n.getName().includes("Neck")
            ? [0.39, 0.32, 0.29]
            : m.getBaseColorFactor().slice(0, 3)
        const rgb = new Float32Array(p.getAttribute("POSITION").getCount() * 3)
        for (let j = 0; j < rgb.length; j++) rgb[j] = tint[j % 3]
        p.setAttribute("COLOR_0", d.createAccessor().setType("VEC3").setArray(rgb).setBuffer(d.getRoot().listBuffers()[0]))
        p.setMaterial(body)
        m = body
      }
      if (!groups.has(m)) groups.set(m, [])
      groups.get(m).push(p)
    }
  body.setBaseColorFactor([1, 1, 1, 1])
  const merged = d.createMesh("Ranger")
  for (const m of [body, ...Array.from(groups.keys()).filter((m) => m !== body)]) {
    merged.addPrimitive(joinPrimitives(groups.get(m)))
  }
  nodes.shift().setMesh(merged).setName("Thalbern")
  for (const n of nodes) n.dispose()
  await d.transform(prune({ keepLeaves: true }), weld())
  for (const t of d.getRoot().listTextures()) {
    const isHead = t.getName().includes("head"),
      normal = t.getName().includes("-n")
    const size = (t.getName().includes("-mr") ? 0.5 : 1) * (isHead ? [3584, 2048, 768] : [4096, 2048, 768])[lod]
    t.setImage(
      await sharp(t.getImage())
        .resize(size, size, { fit: "inside" })
        .jpeg({ quality: normal ? [84, 76, 66][lod] : [94, 88, 79][lod], chromaSubsampling: normal ? "4:2:0" : "4:4:4" })
        .toBuffer(),
    ).setMimeType("image/jpeg")
  }
  const triangles = count(d),
    file = "lod" + lod + ".glb"
  await packMeshopt(d)
  await io.write(file, d)
  lods.push({ file, triangles, megabytes: +(fs.statSync(file).size / 1e6).toFixed(2), texture: [4096, 2048, 768][lod] })
}
const { id, name, role, cast, height } = brief
const fig = {
  id,
  name,
  role,
  cast,
  height,
  party: false,
  front: "front.webp",
  thumb: "thumb.webp",
  source: {
    generator: "Blender 5.3, rigged by Codex",
    triangles: source,
    made: "2026-12-12",
    built: new Date().toISOString().slice(0, 10),
    cost: 0,
  },
  rig: { weights: "authored", bones: root.listSkins()[0].listJoints().length },
  clips: Object.keys(brief.borrowed),
  motion: {
    idle: "Idle",
    walk: "Walk",
    hit: "Hit",
    fall: "Fall",
    gaits: measureGaits(rig, height),
    moves: { melee: "Swing", ranged: "Shoot", dodge: "Dodge" },
  },
  lods,
}
for (const [f, obj] of Object.entries({ figure: fig, manifest })) fs.writeFileSync(f + ".json", JSON.stringify(obj, null, 2) + "\n")
console.log(lods)
