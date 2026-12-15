// Run with sh scripts/bake-ptt.sh, which copies this file to an isolated npm directory.
// No imports from this file enter the application.
import { copyFile, mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { Box3 } from "three"
import { ThreeJSTreeGen, createMeshLOD, planTreeLODs } from "threejs-tree-gen"
import { Document, NodeIO } from "@gltf-transform/core"
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions"
import { quantize } from "@gltf-transform/functions"
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"
import sharp from "sharp"

const out = process.argv[2]
if (!out) throw Error("Pass the output directory")
await mkdir(join(out, "textures"), { recursive: true })
await copyFile(new URL("./node_modules/threejs-tree-gen/LICENSE", import.meta.url), join(out, "LICENSE-ProcThreeTree.txt"))
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder })

// A separate kind reserves the wide tree for the door. Scots pine and spruce share bark but have different sprays.
const shapes = [
  ["forest-oak", "oak", "oak", "English Oak", { start: 0.48, spread: 0.26, branches: 17, forks: 6, radius: 0.26, leafSize: 0.12 }],
  ["hero-oak", "hero", "oak", "English Oak", { seed: 856, start: 0.46, spread: 0.39, branches: 19, forks: 7, surfaceRoots: 0.44, radius: 0.32, leafSize: 0.125 }],
  [
    "scots",
    "pine",
    "pine",
    "Scots Pine",
    { start: 0.5, spread: 0.21, branches: 20, forks: 6, height: 20, radius: 0.39, leafSize: 0.173, leaf: "#426337", tips: "#86a441" },
  ],
  ["spruce", "pine", "pine", "Norway Spruce", { start: 0.48, spread: 0.116, branches: 30, forks: 6, leafSize: 0.175 }],
  ["ash", "ash", "ash", "White Ash", { start: 0.43, leafSize: 0.26, spread: 0.245, branches: 17, forks: 6 }],
  ["aspen", "aspen", "aspen", "European Aspen", { start: 0.44, spread: 0.18, branches: 16, forks: 6, leafSize: 0.17 }],
  [
    "snag",
    "dead",
    "dead",
    "English Oak",
    { seed: 362, start: 0.48, spread: 0.24, density: 0, branches: 10, forks: 5, bark: "#84796e", deadStubs: { amount: 0.28, scale: 0.9 } },
  ],
]

const written = new Set()
async function texture(name, map, green = false) {
  if (written.has(name)) return
  written.add(name)
  const { data, width, height } = map.image
  const image = sharp(data, { raw: { width, height, channels: 4 } })
  if (green) image.extractChannel(1)
  else if (name.endsWith(".jpg")) image.removeAlpha().jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
  await image.toFile(join(out, "textures", name))
}

// Measure the first primary limb at its attachment ring, excluding surface roots and the appended dead stubs.
function firstBranch(g) {
  const {
    lodGrids,
    rigLinks,
    branchLayout,
    attributes: { position },
  } = g
  let low = Infinity,
    vertex = 0
  for (let i = 0; i < branchLayout.end; i++) {
    const [rows, sides] = lodGrids.subarray(3 * i, 3 * i + 2)
    if (i >= branchLayout.first && rigLinks[3 * i] === 0) {
      let y = 0
      for (let j = 0; j < sides; j++) y += position.getY(vertex + j)
      low = Math.min(low, y / sides)
    }
    vertex += (rows + 1) * (sides + 1)
  }
  return low
}

// TreeGen keeps a minimum number of sides on every branch even at distance. Simplify only wood.
// Preserve the four consecutive vertices and six indices per leaf for TreeSwap's far thinning.
function part(doc, scene, geometry, name, budget) {
  let index = Uint32Array.from(geometry.index.array)
  if (!index.length) return 0
  if (name === "bark" && index.length > budget * 3) {
    ;[index] = MeshoptSimplifier.simplify(index, geometry.attributes.position.array, 3, budget * 3, 0.08, ["Permissive", "Prune"])
  }
  const [remap, count] = MeshoptSimplifier.compactMesh(index)
  const primitive = doc.createPrimitive().setIndices(doc.createAccessor().setType("SCALAR").setArray(Uint16Array.from(index)))
  for (const [key, semantic] of [
    ["position", "POSITION"],
    ["normal", "NORMAL"],
    ["uv", "TEXCOORD_0"],
  ]) {
    const { itemSize, array } = geometry.attributes[key]
    const data = new Float32Array(count * itemSize)
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] >= count) continue
      data.set(array.subarray(i * itemSize, (i + 1) * itemSize), remap[i] * itemSize)
    }
    primitive.setAttribute(
      semantic,
      doc
        .createAccessor()
        .setType(itemSize === 2 ? "VEC2" : "VEC3")
        .setArray(data),
    )
  }
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)))
  return index.length / 3
}

const variants = []
for (const [name, kind, species, preset, options] of shapes) {
  const tree = new ThreeJSTreeGen({
    species: preset,
    resolution: 512,
    barkResolution: 1024,
    surfaceRoots: 0.5,
    deadStubs: { amount: 0.13, low: 0.16, high: 0.46, scale: 0.75 },
    ...options,
  })
  const leaves = name === "spruce" ? name : species
  const { bark, leaf } = tree.maps
  await texture(species + "-bark-color.jpg", bark.albedo)
  await texture(species + "-bark-normal.jpg", bark.normal)
  await texture(species + "-bark-roughness.jpg", bark.orm, true)
  if (tree.stats.leaves) await texture(leaves + "-leaves.png", leaf.albedo)
  const { levels } = planTreeLODs(tree, { profile: "mobile", system: "none" })
  const files = [],
    triangles = []
  let height, crownWidth
  for (const { level, factor, leaves: cards } of levels) {
    // Scale the mobile plan by TreeGen's card retention curve, capping enlargement at game detail.
    const target = [name === "hero-oak" ? 4900 : 3350, 1300, 340][level]
    // Retain the near spruce's twig grids to support the thin outer sprays.
    const nearSpruce = name === "spruce" && level === 0
    const detail = cards ? Math.min(nearSpruce ? 0.09 : 0.12, factor * (target / cards) ** (1 / 0.65)) : [0.16, 0.06, 0.003][level]
    const lod = createMeshLOD(tree, detail)
    const box = new Box3().setFromObject(lod, true)
    if (level === 0) {
      height = box.max.y
      crownWidth = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
    }
    const doc = new Document()
    doc.createBuffer()
    const scene = doc.createScene()
    const wood = part(doc, scene, lod.children[0].geometry, "bark", nearSpruce ? Infinity : [name === "hero-oak" ? 5800 : 4400, 1390, 438][level])
    const foliage = part(doc, scene, lod.children[1].geometry, "leaves")
    if (wood + foliage > [16000, 6000, 2000][level]) throw Error("Over budget: " + name + " LOD" + level)
    triangles.push({ total: wood + foliage, bark: wood, leaves: foliage })
    await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
    const file = name + "-lod" + level + ".glb"
    await io.write(join(out, file), doc)
    files.push(file)
    lod.dispose()
  }
  const lowestBranchShare = firstBranch(tree.children[0].geometry) / height
  if (!(lowestBranchShare >= 0.35 && lowestBranchShare <= 0.5)) throw Error("Crown out of range: " + name)
  const variant = {
    name,
    kind,
    species,
    leaves: tree.stats.leaves ? leaves : undefined,
    note: preset,
    files,
    triangles,
    height,
    crownWidth,
    widthToHeight: crownWidth / height,
    lowestBranchShare,
    alphaTest: 0.43,
  }
  console.log(
    name,
    triangles.map((t) => t.total),
    height,
    crownWidth / height,
    lowestBranchShare,
  )
  variants.push(variant)
  tree.dispose()
}
await writeFile(join(out, "trees.json"), JSON.stringify({ units: "metres, trunk foot at origin, +Y up", variants }, null, 2) + "\n")
