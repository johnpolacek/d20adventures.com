// Preserve the original bind space, animation clips and quantized UVs.
import { KHRMaterialsSpecular } from "@gltf-transform/extensions"
import { measureGaits } from "../../../pipeline/gait.ts"
import fs from "node:fs"
import { gltfIO } from "../../../pipeline/gltf.ts"
import { correct } from "../../thalbern-hi3d-polish/src/correct.mjs"
import { condition, floor, adjust, eyelids } from "../../thalbern-hi3d-polish/src/motion.mjs"
const io = await gltfIO()
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"))
const data = (name, kind = "f32") => {
  const b = fs.readFileSync("work/" + name + "." + kind)
  return new (kind === "u32" ? Uint32Array : Float32Array)(b.buffer, b.byteOffset, b.byteLength / 4)
}
const base = "work/project/asset-library/characters/study/",
  figure = read(base + "figure.json"),
  profile = read("character.json")
Object.assign(figure, {
  id: profile.id,
  name: profile.name,
  thumb: "thumb.webp",
  compareLabel: profile.compareLabel,
  previous: profile.trialOf,
  cast: profile.cast,
  party: profile.party,
})
figure.source = { ...read("../thalbern-rodin/figure.json").source, built: "2026-12-13" }
const origin = read("work/origin.json")
const { moves, lands } = profile
Object.assign(figure.motion, { moves, lands })
const offsets = new Map()
for (const l of [2, 1, 0]) {
  const doc = await io.read(base + "lod" + l + ".glb"),
    root = doc.getRoot(),
    buf = root.listBuffers()[0]
  const mesh = root.listMeshes()[0],
    prims = mesh.listPrimitives()
  const old = root.listTextures()
  for (const clip of root.listAnimations()) {
    condition(clip)
    if (l === 2) offsets.set(clip.getName(), floor(root, clip))
    adjust(clip, offsets.get(clip.getName()))
  }
  if (l === 2) {
    // Use the small original sole mesh for contact across the set. The
    // finished distant model is built from LOD1 in far.mjs.
    figure.motion.gaits = measureGaits(doc, figure.height)
    continue
  }
  const textures = new Map()
  function tex(name) {
    if (!textures.has(name))
      textures.set(
        name,
        doc
          .createTexture(name)
          .setImage(fs.readFileSync("work/" + name + l + ".webp"))
          .setMimeType("image/webp"),
      )
    return textures.get(name)
  }
  {
    const v = data("sculpt" + l),
      weights = data("weights" + l)
    const streams = prims[0].listSemantics().map((name) => [name, prims[0].getAttribute(name)])
    const face = doc.createPrimitive().setMaterial(prims[0].getMaterial().clone().setName("portrait"))
    mesh.addPrimitive(face)
    prims.push(face)
    for (const [i, p] of prims.entries()) {
      const idx = data((i ? "face" : "body") + l, "u32")
      const used = Array.from(new Set(idx)),
        map = new Map(used.map((i, j) => [i, j]))
      const prev = p.getIndices()
      p.setIndices(
        attr(
          "SCALAR",
          (used.length > 65535 ? Uint32Array : Uint16Array).from(idx, (id) => map.get(id)),
        ),
      )
      prev?.dispose()
      for (const [name, first] of streams) {
        if (name === "TEXCOORD_1" || name === "JOINTS_1" || name === "WEIGHTS_1") {
          p.setAttribute(name, null)
          continue
        }
        const n = first.getElementSize()
        const a = attr(
          first.getType(),
          new (name === "WEIGHTS_0" ? Uint16Array : first.getArray().constructor)(used.length * n),
          name === "WEIGHTS_0" || first.getNormalized(),
        )
        for (const [j, id] of used.entries()) {
          const k = 11 * id
          const x =
            name === "POSITION"
              ? [(v[k] - 0.5654) / 910, (v[k + 1] - 910) / 910, (v[k + 2] - 0.4957) / 910]
              : name === "WEIGHTS_0"
                ? weights.subarray(id * 8 + 4, id * 8 + 8)
                : name === "JOINTS_0"
                  ? weights.subarray(id * 8, id * 8 + 4)
                  : name === "NORMAL"
                    ? v.subarray(k + 3, k + 6)
                    : i && name === "TEXCOORD_0"
                      ? v.subarray(k + 8, k + 10)
                      : v.subarray(k + 6, k + 8)
          if (name === "WEIGHTS_0") {
            const sum = x[0] + x[1] + x[2] + x[3]
            const q = Array.from(x, (y) => Math.round((y / sum) * 65535))
            q[q.indexOf(Math.max(...q))] += 65535 - q.reduce((t, z) => t + z)
            a.getArray().set(q, 4 * j)
          } else a.setElement(j, x)
        }
        p.setAttribute(name, a)
      }
    }
    for (const [, attr] of streams) attr.dispose()
  }
  for (const [i, p] of prims.entries()) {
    const m = p.getMaterial().setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(1)
    if (i) {
      m.setBaseColorTexture(tex("head"))
        .setRoughnessFactor(0.62)
        .setMetallicRoughnessTexture(null)
        .setMetallicFactor(0)
      m.getBaseColorTextureInfo().setTexCoord(0)
      m.setNormalTexture(tex("bump")).setNormalScale(0.73)
      m.getNormalTextureInfo().setTexCoord(0)
    } else {
      m.setBaseColorTexture(tex("coat")).setMetallicRoughnessTexture(tex("finish"))
      m.setNormalTexture(tex("grain")).setNormalScale(0.76)
    }
  }
  for (const t of old) t.dispose()
  eyelids(doc)
  function attr(type, array, norm = false) {
    return doc.createAccessor().setBuffer(buf).setType(type).setArray(array).setNormalized(norm)
  }
  const specular = doc.createExtension(KHRMaterialsSpecular)
  for (const key of read("work/layers" + l + ".json")) {
    const name = key.slice(0, -1)
    const d = data(key),
      idx = data(key, "u32"),
      count = d.length / 11
    const p = doc.createPrimitive()
    const m = doc.createMaterial(name).setMetallicFactor(0).setDoubleSided(true)
    // Keep the room light as a small moving sheen. The colour plate
    // already carries the pupil glint and the shadow of the brow.
    m.setExtension(
      "KHR_materials_specular",
      specular.createSpecular().setSpecularFactor(name === "eye" ? 0.16 : 0.34),
    )
    if (name === "eye")
      m.setBaseColorTexture(tex("iris")).setRoughnessFactor(0.55).setBaseColorFactor([0.56, 0.54, 0.52, 1])
    else m.setBaseColorTexture(tex("iris")).setRoughnessFactor(0.68).setBaseColorFactor([0.95, 0.91, 0.91, 1])

    p.setMaterial(m)
    if (name === "lid") {
      const colour = new Float32Array(count * 3).fill(1)
      // Pigment at the lash line, fading to the paler skin below the brow.
      const rings = read("work/rings" + l + ".json")
      for (const [start, n] of rings)
        for (let row = 0; row < 5; row++) {
          const shade = [0.048, 0.077, 0.2, 0.46, 1][row]
          for (let j = 0; j <= n * 2; j++) {
            const k = start + row * (2 * n + 1) + j
            const c = j < n || j === 2 * n ? shade : [0.45, 0.6, 0.74, 0.83, 0.92][row]
            colour.set([c, c, c], 3 * k)
          }
        }
      p.setAttribute("COLOR_0", attr("VEC3", colour))
    }
    if (name === "eye") {
      const colour = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) {
        const offset = Math.abs(Math.abs(d[11 * i + 6] - 0.493) - 0.148) / 0.059
        const t = (Math.floor(i / (l ? 15 : 25)) % (l ? 5 : 8)) / (l ? 4 : 7)
        const shade = (1 - 0.56 * Math.exp(-5 * t)) * (1 - 0.28 * offset ** 2)
        colour.set([shade, shade, shade], i * 3)
      }
      p.setAttribute("COLOR_0", attr("VEC3", colour))
    }
    const v = new Int16Array(3 * count),
      n = new Int16Array(3 * count),
      uv = new Uint16Array(count * 2),
      j = new Uint8Array(4 * count),
      w = new Uint16Array(4 * count)
    for (let i = 0; i < count; i++) {
      const start = i * 11
      for (let k = 0; k < 3; k++) {
        v[3 * i + k] = Math.round(((d[start + k] - origin[k]) / 910) * 32767)
        n[3 * i + k] = Math.round(d[start + k + 3] * 32767)
      }
      for (let k = 0; k < 2; k++) {
        const q = d[start + 6 + k]
        const t = name === "eye" || name === "lid" ? (k === 0 ? (q - 0.2) / 0.6 : (q - 0.27) / 0.19) : q
        uv[i * 2 + k] = Math.round(Math.max(0, Math.min(1, t)) * 65535)
      }
      const weights = Array.from(d.subarray(start + 8, start + 11), (x) => Math.round(x * 65535))
      const head = 65535 - weights.reduce((a, b) => a + b, 0)
      if (head < 0) throw Error("Lid travel out of range")
      j.set(name === "lid" || name === "eye" ? [5, 56, 57, 58] : [5, 0, 0, 0], 4 * i)
      w.set([head, ...weights], 4 * i)
    }
    p.setAttribute("POSITION", attr("VEC3", v, true))
      .setAttribute("NORMAL", attr("VEC3", n, true))
      .setAttribute("TEXCOORD_0", attr("VEC2", uv, true))
    p.setAttribute("JOINTS_0", attr("VEC4", j))
      .setAttribute("WEIGHTS_0", attr("VEC4", w, true))
      .setIndices(attr("SCALAR", count < 65536 ? new Uint16Array(idx) : idx))
    mesh.addPrimitive(p)
  }
  if (l === 1) await io.write("work/reduce.glb", doc)
  await correct(doc, l)
  const meta = figure.lods[l]
  await io.write("work/out.glb", doc)
  fs.renameSync("work/out.glb", meta.file)
  meta.triangles = root
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((s, p) => s + p.getIndices().getCount() / 3, 0)
  meta.megabytes = +(fs.statSync(meta.file).size / 1048576).toFixed(2)
  meta.texture = [4096, 1536, 768][l]
  if (l === 0) figure.rig.bones = root.listSkins()[0].listJoints().length
  console.log(meta)
}
await import("./far.mjs").then(({ far }) => far(io, figure))
fs.writeFileSync("figure.json", JSON.stringify(figure, null, 2) + "\n")
