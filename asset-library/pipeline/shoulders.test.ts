import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { Document, type Node } from "@gltf-transform/core"
import { Matrix4 } from "three"
import { gltfIO } from "./gltf"
import { thin } from "./pilot"
import { enrollShoulders, fitShoulders, saveOriginal } from "./shoulders"

async function scratch(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "shoulder-spec-"))
  t.after(() => rm(dir, { force: true, recursive: true }))
  return dir
}

test("only first-time human rigs enroll, never an older rig, built model, variant, custom figure or trial", async (t) => {
  for (const brief of [
    { creature: true },
    { stance: "four" },
    { rig: "quadruped" },
    { variantOf: "a" },
    { body: "a" },
    { trialOf: "a" },
    { customBuild: "build.sh" },
  ]) {
    const dir = await scratch(t)
    await enrollShoulders(dir, brief)
    assert.ok(!existsSync(join(dir, "pilot-shoulders.json")))
  }
  for (const f of ["pilot-rig.json", "figure.json", "lod0.glb", "lod1.glb", "lod2.glb", "rig.json"]) {
    const dir = await scratch(t)
    await writeFile(join(dir, f), "old")
    await enrollShoulders(dir, { rig: "human" })
    assert.ok(!existsSync(join(dir, "pilot-shoulders.json")))
    assert.equal(await fitShoulders(dir, {}), undefined)
  }
})

// A synthetic 52-joint human with two animated shoulders. No production models
// or service calls are needed, even for the optional real-model smoke test.
async function fixture(dir: string, stress = false) {
  const doc = new Document(),
    scene = doc.createScene(),
    buffer = doc.createBuffer()
  const skin = doc.createSkin()
  const pos: number[] = [],
    joints: number[] = [],
    w: number[] = [],
    faces: number[] = []
  function joint(name: string, parent: Node | null, x: number, y: number, z = 0) {
    const b = doc.createNode("mixamorig:" + name).setTranslation([x, y, z])
    ;(parent ?? scene).addChild(b)
    skin.addJoint(b)
    return b
  }
  function blob(node: Node, dx: number, dy: number, rx: number, ry: number, rz: number) {
    const [x, y, z] = node.getWorldMatrix().slice(12)
    const start = pos.length / 3
    const rings = stress ? 32 : 8
    const around = stress ? 48 : 12
    for (let k = 0; k <= rings; k++)
      for (let i = 0; i < around; i++) {
        const a = (i * Math.PI * 2) / around,
          b = (k / rings - 0.5) * Math.PI
        pos.push(x + dx + rx * Math.cos(a) * Math.cos(b), y + dy + ry * Math.sin(b), z + rz * Math.sin(a) * Math.cos(b))
        const index = skin.listJoints().indexOf(node)
        const arm = node.getName().endsWith("Arm") && !node.getName().endsWith("ForeArm")
        joints.push(index, arm ? index - 1 : 0, 0, 0)
        // A half-share collapses at high rotation. Stray rings add stretch.
        const share = arm && (stress ? k % 3 !== 1 : i % 2 === 0) ? 0.5 : 1
        w.push(share, 1 - share, 0, 0)
        if (k < rings) {
          const l = start + around * k + i,
            r = start + around * k + ((i + 1) % around)
          faces.push(l, l + around, r, r, l + around, r + around)
        }
      }
  }
  const hips = joint("Hips", null, 0, 0.92),
    spine = joint("Spine", hips, 0, 0.15),
    mid = joint("Spine1", spine, 0, 0.16),
    chest = joint("Spine2", mid, 0, 0.19)
  const head = joint("Head", joint("Neck", chest, 0, 0.12), 0, 0.11)
  const acc = () => doc.createAccessor().setBuffer(buffer)
  for (const [side, d] of [
    ["Left", 1],
    ["Right", -1],
  ] as const) {
    const clav = joint(side + "Shoulder", chest, d * 0.07, 0.03),
      arm = joint(side + "Arm", clav, d * 0.13, 0)
    const elbow = joint(side + "ForeArm", arm, d * 0.29, -0.09)
    const hand = joint(side + "Hand", elbow, d * 0.26, -0.08)
    for (let i = 0; i < 5; i++) {
      let p = hand
      for (let k = 1; k <= 3; k++) p = joint(side + "Finger" + i + k, p, d * 0.035, 0, k === 1 ? (i - 2) * 0.02 : 0)
    }
    const leg = joint(side + "UpLeg", hips, d * 0.1, 0),
      knee = joint(side + "Leg", leg, 0, -0.43),
      foot = joint(side + "Foot", knee, 0, -0.41)
    joint(side + "ToeBase", foot, 0, -0.04, 0.16)
    blob(arm, d * 0.08, -0.025, 0.16, 0.075, 0.08)
    blob(elbow, d * 0.12, -0.04, 0.2, 0.06, 0.06)
    blob(leg, 0, -0.2, 0.095, 0.29, 0.085)
    blob(knee, 0, -0.2, 0.065, 0.28, 0.07)
    const clip = doc.createAnimation(side)
    const sampler = doc
      .createAnimationSampler()
      .setInput(
        acc()
          .setType("SCALAR")
          .setArray(new Float32Array([0, 1])),
      )
      .setOutput(
        acc()
          .setType("VEC4")
          .setArray(new Float32Array([0, 0, 0, 1, 0, 0, d * (stress ? Math.sqrt(0.99) : 0.8), stress ? 0.1 : 0.6])),
      )
    clip
      .addSampler(sampler)
      .addChannel(doc.createAnimationChannel().setTargetNode(arm).setTargetPath("rotation").setSampler(sampler))
  }
  blob(chest, 0, -0.2, 0.205, 0.34, 0.12)
  blob(head, 0, 0.025, 0.105, 0.13, 0.11)
  const bind = skin.listJoints().flatMap((b) => new Matrix4().fromArray(b.getWorldMatrix()).invert().toArray())
  skin.setInverseBindMatrices(acc().setType("MAT4").setArray(new Float32Array(bind)))
  const prim = doc.createPrimitive().setIndices(acc().setType("SCALAR").setArray(new Uint16Array(faces)))
  prim.setAttribute("POSITION", acc().setType("VEC3").setArray(new Float32Array(pos)))
  prim.setAttribute("JOINTS_0", acc().setType("VEC4").setArray(new Uint16Array(joints)))
  prim.setAttribute("WEIGHTS_0", acc().setType("VEC4").setArray(new Float32Array(w)))
  scene.addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)).setSkin(skin))
  await (await gltfIO()).write(join(dir, "lod0.glb"), doc)
}

test("an accepted patch is local, cached and leaves the original and unrelated vertices alone", async (t) => {
  const dir = await scratch(t)
  await enrollShoulders(dir, {})
  await fixture(dir)
  const before = await readFile(join(dir, "lod0.glb"))
  let calls = 0
  const run = async (folder: string) => {
    calls++
    const { names, clips } = JSON.parse(await readFile(join(folder, "rig.json"), "utf8"))
    assert.equal(names.length, 52)
    assert.deepEqual(clips, ["Left", "Right"])
    await writeFile(join(folder, "patch.f32"), new Float32Array([0, 7, 6, 3, 2, 0.75, 0.25, 0, 0]))
    await writeFile(join(folder, "result.json"), JSON.stringify({ seed: 17, frames: 22 }))
  }
  for (let i = 0; i < 2; i++) {
    const doc = await fitShoulders(dir, {}, run)
    assert.ok(doc)
    const w = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute("WEIGHTS_0")!
    assert.deepEqual(w.getElement(0, []), [0.75, 0.25, 0, 0])
    assert.deepEqual(w.getElement(108, []), [1, 0, 0, 0])
  }
  assert.equal(calls, 1)
  assert.deepEqual(await readFile(join(dir, "lod0.glb")), before)
  assert.equal(await fitShoulders(dir, { variantOf: "legacy" }, run), undefined)
})

test("a malformed result cannot change an elbow or leave a partially edited file", async (t) => {
  const dir = await scratch(t)
  await enrollShoulders(dir, {})
  await fixture(dir)
  const before = await readFile(join(dir, "lod0.glb"))
  const warnings = t.mock.method(console, "warn", () => {})
  const doc = await fitShoulders(dir, {}, async (folder) => {
    await writeFile(
      join(folder, "patch.f32"),
      new Float32Array([0, 7, 6, 3, 2, 0.75, 0.25, 0, 0, 108, 7, 6, 3, 2, 0.75, 0.25, 0, 0]),
    )
    await writeFile(join(folder, "result.json"), JSON.stringify({ seed: 41, frames: 22 }))
  })
  assert.equal(doc, undefined)
  assert.equal(warnings.mock.callCount(), 1)
  assert.deepEqual(await readFile(join(dir, "lod0.glb")), before)
  assert.equal(JSON.parse(await readFile(join(dir, "pilot-shoulders.json"), "utf8")).hash, undefined)
})

test("a no-improvement decision keeps the source and is cached", async (t) => {
  const dir = await scratch(t)
  await enrollShoulders(dir, {})
  await fixture(dir)
  let runs = 0
  for (let i = 0; i < 2; i++) {
    assert.equal(
      await fitShoulders(dir, {}, async (folder) => {
        runs++
        await writeFile(join(folder, "patch.f32"), "")
        await writeFile(join(folder, "result.json"), JSON.stringify({ seed: null, frames: 22 }))
      }),
      undefined,
    )
  }
  assert.equal(runs, 1)
})

test("original shoulder comparison stays a local trial and keeps all three levels", async (t) => {
  const dir = await scratch(t)
  const target = dir + "-original-shoulders"
  t.after(() => rm(target, { force: true, recursive: true }))
  await writeFile(join(dir, "front.webp"), "test")
  await enrollShoulders(dir, {})
  await fixture(dir)
  const io = await gltfIO()
  const originalDoc = await io.read(join(dir, "lod0.glb"))
  const edited = await fitShoulders(dir, {}, async (folder) => {
    await writeFile(join(folder, "patch.f32"), new Float32Array([0, 7, 6, 3, 2, 0.75, 0.25, 0, 0]))
    await writeFile(join(folder, "result.json"), JSON.stringify({ seed: 17, frames: 22 }))
  })
  assert.ok(edited)
  const lods = await thin(undefined, dir, edited)
  assert.equal(lods.length, 3)
  const figure = {
    id: "new",
    name: "New",
    cast: ["new"],
    party: true,
    rig: { weights: "edited", bones: 52 },
    lods,
    front: "front.webp",
    height: 1.8,
    clips: ["Idle"],
    source: { generator: "test", made: "today", cost: 0, triangles: 3 },
  }
  await saveOriginal(dir, figure, "base", (folder) => thin(undefined, folder, originalDoc))
  for (const { file } of lods) {
    for (const path of [dir, target]) {
      const artifact = (await io.read(join(path, file))).getRoot()
      assert.equal(artifact.listAnimations().length, 2)
      const weights = artifact.listMeshes()[0].listPrimitives()[0].getAttribute("WEIGHTS_0")!
      const editedVertex = Array.from({ length: weights.getCount() }, (_, i) => weights.getElement(i, [])[0]).some(
        (v) => Math.abs(v - 0.75) < 0.01,
      )
      assert.equal(editedVertex, path === dir)
    }
  }
  const brief = JSON.parse(await readFile(join(target, "character.json"), "utf8"))
  assert.equal(brief.trialOf, figure.id)
  const original = JSON.parse(await readFile(join(target, "figure.json"), "utf8"))
  assert.deepEqual(original.cast, [])
  assert.equal(original.rig.weights, "base")
  assert.deepEqual(original.lods, lods)
  await saveOriginal(dir, figure, "other", async () => assert.fail("would overwrite the baseline"))
})

test("real SkinTokens on a synthetic human", { skip: process.env.D20_TEST_SKINTOKENS !== "1" }, async (t) => {
  const dir = await scratch(t)
  await enrollShoulders(dir, { rig: "human" })
  await fixture(dir, true)
  const doc = await fitShoulders(dir, { rig: "human" })
  const { result } = JSON.parse(await readFile(join(dir, "pilot-shoulders.json"), "utf8"))
  assert.deepEqual(
    result.candidates.map((s: { seed: number }) => s.seed),
    [17, 41, 83],
  )
  assert.equal(result.frames, 22)
  assert.equal(!!doc, result.seed !== null)
  console.log(JSON.stringify(result))
})
