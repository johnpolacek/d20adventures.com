// Both Forest Drake rigs share the same packed mesh coordinates. Seat two
// curved lenses beneath the brow, with the edges buried in the scales.
import type { Document, TypedArray } from "@gltf-transform/core"
import sharp from "sharp"
import { BufferGeometry, Float32BufferAttribute } from "three"

const clamp = (v: number) => Math.min(1, Math.max(0, v))

async function iris() {
  const width = 256, height = 128
  const rgb = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) {
    const x = ((i % width) + 0.5) * 2 / width - 1
    const y = (Math.floor(i / width) + 0.5) * 2 / height - 1
    const pupil = x + 0.295 - 0.15 * y * y
    const r = Math.hypot(pupil * 1.5, y * 0.84)
    const a = Math.atan2(y * 0.84, pupil * 1.5)
    const rays = Math.sin(73 * a + 5 * r) + Math.sin(121 * a - 7 * r) + Math.cos(31 * a)
    const slit = clamp((Math.abs(pupil) + 0.20 * y * y - 0.125) * 90)
    const lid = clamp((0.8 + y - x * 0.21) * 5) * clamp((0.84 - Math.hypot(x, y)) * 8)
    const gold = slit * lid * clamp((0.94 - r) * 7) * clamp(0.89 + 0.5 * y + 0.12 * rays)
    const glint = Math.exp(-((x + 0.42) ** 2 * 260 + (y + 0.25) ** 2 * 115))
    const color = [255, 207 - 106 * r ** 2 + 10 * rays, 26 + 36 * (1 - r)]
    color.forEach((channel, c) => { rgb[i * 3 + c] = Math.min(255, 6 + gold * channel + 255 * glint) })
  }
  return sharp(rgb, { raw: { width, height, channels: 3 } }).webp({ quality: 95 }).toBuffer()
}

export async function addDrakeEyes(doc: Document) {
  const root = doc.getRoot()
  const mesh = root.listMeshes()[0]
  const head = root.listSkins()[0].listJoints().findIndex((n) => n.getName() === "Head")
  if (head < 0 || mesh.listPrimitives().length !== 1) throw new Error("Expected the original Forest Drake mesh and Head")
  const texture = doc.createTexture("Golden slit").setImage(await iris()).setMimeType("image/webp")
  const material = doc.createMaterial("Drake eyes")
    .setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(0.4)
    .setEmissiveTexture(texture).setEmissiveFactor([0.52, 0.42, 0.3])

  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  const joints: number[] = [], weights: number[] = []
  const segments = 24
  for (const side of [-1, 1]) {
    const start = positions.length / 3
    function vertex(u: number, v: number) {
      // u runs from snout to temple. The outer corner is higher and wider.
      const rise = 0.008 * v + 0.0044 * u
      const depth = 0.016 * u
      const bulge = 0.005 - 0.007 * (u * u + v * v)
      const width = 0.0389 + 0.45 * depth - 0.3 * rise + bulge
      positions.push(side * width, 0.2601 + rise, 0.87037 - depth)
      uv.push((1 + u) / 2, (1 - v) / 2)
      joints.push(head, 0, 0, 0)
      weights.push(1, 0, 0, 0)
    }
    vertex(0, 0)
    for (let ring = 1; ring <= 4; ring++) {
      const first = start + 1 + (ring - 1) * segments
      for (let i = 0; i < segments; i++) {
        const a = side * i * Math.PI * 2 / segments
        vertex(Math.cos(a) * ring / 4, Math.sin(a) * ring / 4)
        const p = first + i, q = first + (i + 1) % segments
        if (ring === 1) indices.push(start, p, q)
        else indices.push(p - segments, p, q, p - segments, q, q - segments)
      }
    }
  }
  const geometry = new BufferGeometry().setIndex(indices).setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  const accessor = (type: "SCALAR" | "VEC2" | "VEC3" | "VEC4", data: TypedArray) =>
    doc.createAccessor().setType(type).setArray(data).setBuffer(root.listBuffers()[0])
  mesh.addPrimitive(doc.createPrimitive().setMaterial(material)
    .setIndices(accessor("SCALAR", new Uint16Array(indices)))
    .setAttribute("POSITION", accessor("VEC3", new Float32Array(positions)))
    .setAttribute("NORMAL", accessor("VEC3", new Float32Array(geometry.getAttribute("normal").array)))
    .setAttribute("TEXCOORD_0", accessor("VEC2", new Float32Array(uv)))
    .setAttribute("JOINTS_0", accessor("VEC4", new Uint8Array(joints)))
    .setAttribute("WEIGHTS_0", accessor("VEC4", new Float32Array(weights))))
  return mesh.listPrimitives().reduce((n, p) => n + p.getIndices()!.getCount() / 3, 0)
}
