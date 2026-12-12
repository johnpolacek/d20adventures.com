import { posed } from "../../../pipeline/pose.ts"
import sharp from "sharp"
import fs from "node:fs"
import { execFileSync } from "node:child_process"

// Fit against the final skin, including the two reduced meshes. Author in
// posed space, then store the inverse deformation as a local shape key.
export async function correct(doc, l) {
  const root = doc.getRoot(),
    mesh = root.listMeshes()[0],
    skin = root.listSkins()[0]
  const clip = root.listAnimations().find((c) => c.getName() === "Shoot")
  const read = posed(clip),
    bind = posed(null)(0)
  const name = "work/correct" + l
  const joints = skin.listJoints()
  const part = mesh.listPrimitives()[0]
  const n = part.getAttribute("POSITION").getCount()
  const values = new Float32Array(n * 14)
  for (const [semantic, k] of [
    ["POSITION", 0],
    ["NORMAL", 3],
    ["JOINTS_0", 6],
    ["WEIGHTS_0", 10],
  ]) {
    const a = part.getAttribute(semantic)
    for (let i = 0; i < n; i++) values.set(a.getElement(i, []), i * 14 + k)
  }
  fs.writeFileSync(name + ".f32", new Uint8Array(values.buffer))
  fs.writeFileSync(name + ".u32", new Uint8Array(Uint32Array.from(part.getIndices().getArray()).buffer))
  fs.writeFileSync(
    name + ".json",
    JSON.stringify([
      joints.map(bind),
      joints.map(read(1.4)),
      joints.map(read(1.6)),
      joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, [])),
    ]),
  )
  execFileSync("work/env/bin/python", ["src/hands.py", name], { stdio: "inherit" })
  const buffer = root.listBuffers()[0]
  const color = Uint8Array.from(fs.readFileSync(name + "-color.u8"))
  await blendWebbing(part, color)
  // Three uses a vec4 varying when animating vertex colour. Keep
  // base alpha opaque and all four shape alpha deltas at zero.
  const rgba = new Uint8Array(n * 4).fill(255)
  for (let i = 0; i < n; i++) rgba.set(color.subarray(i * 3, i * 3 + 3), i * 4)
  part.setAttribute(
    "COLOR_0",
    doc.createAccessor().setBuffer(buffer).setType("VEC4").setNormalized(true).setArray(rgba),
  )
  const shapes = ["Curl.L", "Curl.R", "Open.R", "Elbow.R"]
  const sparse = (type, data) => doc.createAccessor().setType(type).setArray(data).setSparse(true).setBuffer(buffer)
  const readShape = (key, field) =>
    new Float32Array(Uint8Array.from(fs.readFileSync(name + key + field + ".f32")).buffer)
  // Explicit zeroes prevent the loader falling back to the base colours
  // on the hand targets. They can share the same sparse accessor.
  const noTint = sparse("VEC4", new Float32Array(n * 4))
  for (const p of mesh.listPrimitives())
    for (const [key, label] of shapes.entries()) {
      const target = doc.createPrimitiveTarget(label)
      for (const field of ["POSITION", "NORMAL"]) {
        const data = p === part ? readShape(key, field) : new Float32Array(p.getAttribute("POSITION").getCount() * 3)
        target.setAttribute(field, sparse("VEC3", data))
      }
      if (p === part)
        target.setAttribute("COLOR_0", label === "Elbow.R" ? sparse("VEC4", readShape(key, "COLOR_0")) : noTint)
      p.addTarget(target)
    }
  mesh.setWeights(shapes.map(() => 0))
  const input = clip.listSamplers()[0].getInput()
  // Blend corrective shapes in step with the animated joints. The open
  // pose keeps the palm width and knuckle spacing through the recovery.
  const curve = Array.from({ length: input.getCount() }, (_, i) => {
    const amount = Math.max(0, Math.min(1, (i - 4) / 11, (48 - i) / 3))
    const curl = amount * amount * (3 - 2 * amount)
    // The sleeve stays compressed as the hand opens, then relaxes.
    const bend = Math.max(0, Math.min(1, (i - 22) / 12, (60 - i) / 9))
    return [1, curl, 1 - curl, bend * bend * (3 - 2 * bend)]
  })
  const output = doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(Float32Array.from(curve.flat()))
  const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
  const node = root.listNodes().find((n) => n.getMesh() === mesh)
  clip
    .addSampler(sampler)
    .addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("weights").setSampler(sampler))
}

// The original finger patches have a single texel each. Sample the
// neighbouring islands at the shared edge and interpolate that pigment
// across the new skin patch in linear colour space.
async function blendWebbing(part, color) {
  const uv = part.getAttribute("TEXCOORD_0"),
    position = part.getAttribute("POSITION")
  const seam = new Map(),
    patch = []
  for (let i = 0; i < uv.getCount(); i++) {
    if (color[i * 3] === 255) continue
    const [u, v] = uv.getElement(i, [])
    const key = position.getElement(i, []).join(",")
    if (Math.hypot(u - 0.240421, v - 0.969421) < 0.00002 || Math.hypot(u - 0.780209, v - 0.517067) < 0.00002)
      patch.push([i, key])
    else seam.set(key, i)
  }
  const {
    data,
    info: { width: w },
  } = await sharp(part.getMaterial().getBaseColorTexture().getImage())
    .removeAlpha()
    .resize(1536)
    .raw()
    .toBuffer({ resolveWithObject: true })
  function sample(i, c) {
    const [x, y] = uv.getElement(i, []).map((v) => Math.min(w - 1, Math.floor(v * w)))
    return Math.max(1, data[3 * (y * w + x) + c])
  }
  for (const [i, k] of patch) {
    const src = seam.get(k)
    if (src === undefined) continue
    for (let c = 0; c < 3; c++) {
      const ratio = sample(src, c) / sample(i, c)
      color[3 * i + c] = Math.min(255, Math.round(color[3 * i + c] * Math.max(0.38, Math.min(1.36, ratio ** 1.9))))
    }
  }
}
