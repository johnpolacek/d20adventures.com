// An arm cut free of what it was modelled against. A generated figure is one skin, so an elbow that rests on a scabbard, a
// coat or the ribs is joined to it there, and the join is drawn out in a sheet as soon as the arm lifts.
//
//   pnpm exec tsx asset-library/pipeline/unfuse.ts thalbern-hand-sculpt --out=test-results/arms
//   pnpm exec tsx asset-library/pipeline/unfuse.ts thalbern-hand-sculpt
//
// The first writes every copy to a folder, to film beside the figure as it is. The second changes the figure. A second
// pass finds nothing left to cut.
//
// Film it before you keep it. Tried on twelve figures on 2026-12-31, it helped Thalbern alone, whose elbow was joined to
// his scabbard. The measures fell on all twelve, and on film the rest were worse: a cloak that hangs over an arm is torn
// where it is cut, and a sleeve modelled flat against the ribs leaves a hole in them.
//
// Below the armpit no skin should be shared by an arm and the body. There a point keeps to whichever holds it most, the
// triangles that join the two are cut, and each side is closed over with the triangles it lost.
import { existsSync } from "node:fs"
import { mkdir, readFile, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import type { Accessor, Document, Primitive } from "@gltf-transform/core"
import { checkDetail, inspectDetail } from "./detail"
import { gltfIO } from "./gltf"
import { mul, posed, skinPoint } from "./pose"

// How far down the upper arm the armpit ends, as a share of the way to the elbow. The skin is shared as it was above the
// first, and not at all below the second.
const ARMPIT = [0.3, 0.5]
// The most of a part's triangles a crumb may have.
const CRUMB = 0.004
const smooth = (x: number, [a, b]: number[]) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function unfuse(doc: Document, armpit = ARMPIT) {
  const did = { points: 0, joins: [] as number[], added: 0 }
  const parts = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).filter((p) => p.getAttribute("JOINTS_0"))
  if (!parts.length) throw new Error("No skinned body")
  for (const prim of parts) {
    const { points, joins, added } = unfusePart(doc, prim, armpit)
    did.points += points
    did.joins.push(...joins)
    did.added += added
  }
  return did
}

function unfusePart(doc: Document, prim: Primitive, armpit: number[]) {
  const skin = doc.getRoot().listSkins()[0]
  const bind = skin?.getInverseBindMatrices()
  const [P, J, W, N, I] = [prim.getAttribute("POSITION"), prim.getAttribute("JOINTS_0"), prim.getAttribute("WEIGHTS_0"), prim.getAttribute("NORMAL"), prim.getIndices()]
  if (!skin || !bind || !P || !J || !W || !N || !I) throw new Error("A part without a skin, normals or an index")
  const joints = skin.listJoints()
  const rest = posed(null)(0)
  const skinned = joints.map((joint, i) => mul(rest(joint), bind.getElement(i, [])))
  const count = P.getCount()
  const at = Array.from({ length: count }, (_, i) => skinPoint(P.getElement(i, []), J.getElement(i, []), W.getElement(i, []), skinned))
  const named = (name: string) => {
    const i = joints.findIndex((j) => new RegExp(`(^|:)${name}$`).test(j.getName()))
    if (i < 0) throw new Error(`No ${name} bone`)
    return i
  }
  const arms = ["Left", "Right"].map((side) => {
    const chain = new Set<number>()
    joints[named(`${side}Arm`)].traverse((n) => {
      if (joints.includes(n as (typeof joints)[number])) chain.add(joints.indexOf(n as (typeof joints)[number]))
    })
    const half = joints.findIndex((j) => j.getName().endsWith(`${side}ArmHalf`))
    if (half >= 0) chain.add(half)
    const [from, to] = [`${side}Arm`, `${side}ForeArm`].map((n) => rest(joints[named(n)]).slice(12, 15))
    const along = [0, 1, 2].map((k) => to[k] - from[k])
    const long = along.reduce((sum, v) => sum + v * v, 0)
    return { side, chain, down: (p: number[]) => along.reduce((sum, v, k) => sum + v * (p[k] - from[k]), 0) / long }
  })
  // Whose each point is: 0 the left arm's, 1 the right's, -1 the body's.
  const owner = new Int8Array(count).fill(-1)
  const each = (of: Accessor) => Array.from({ length: count }, (_, i): number[] => of.getElement(i, []))
  const [joint, weight] = [each(J), each(W)]
  let kept = 0
  for (let i = 0; i < count; i++)
    for (const [a, arm] of arms.entries()) {
      const share = joint[i].reduce((sum, j, k) => sum + (arm.chain.has(j) ? weight[i][k] : 0), 0)
      if (share >= 0.5) owner[i] = a
      const s = smooth(arm.down(at[i]), armpit)
      if (!s || share < 1e-4 || share > 1 - 1e-4) continue
      const next = weight[i].map((w, k) => (arm.chain.has(joint[i][k]) === share >= 0.5 ? w : w * (1 - s)))
      const total = next.reduce((sum, w) => sum + w, 0)
      weight[i] = next.map((w) => w / total)
      kept++
    }

  // The triangles that join an arm to anything else, below the armpit.
  const triangles: number[][] = []
  const joins: number[][] = []
  for (let f = 0; f < I.getCount(); f += 3) {
    const tri = [I.getScalar(f), I.getScalar(f + 1), I.getScalar(f + 2)]
    const own = tri.map((i) => owner[i])
    const arm = arms[Math.max(...own)]
    const mixed = own.some((o) => o !== own[0])
    ;(mixed && tri.reduce((sum, i) => sum + arm.down(at[i]) / 3, 0) > armpit[0] ? joins : triangles).push(tri)
  }
  // Those that touch make one join. Points are the same point where they lie together, whatever their texture says.
  const place = (i: number) => P.getElement(i, []).join()
  const group = new Map<string, string>()
  const root = (k: string): string => {
    const up = group.get(k) ?? k
    if (up === k) return k
    const top = root(up)
    group.set(k, top)
    return top
  }
  for (const tri of joins) for (const i of tri.slice(1)) group.set(root(place(i)), root(place(tri[0])))
  const sheets = new Map<string, number[][]>()
  for (const tri of joins) {
    const k = root(place(tri[0]))
    sheets.set(k, [...(sheets.get(k) ?? []), tri])
  }

  // Each side is closed over by its own copy of those triangles, their far points drawn in to the middle of the hole.
  const added: { like: number; p: number[]; n: number[]; j: number[]; w: number[] }[] = []
  for (const tris of sheets.values())
    for (const side of new Set(tris.flat().map((i) => owner[i]))) {
      const rim = [...new Set(tris.flat().filter((i) => owner[i] === side))]
      const own = [...new Map(rim.map((i) => [place(i), i])).values()]
      const mean = (of: (i: number) => number[]) => [0, 1, 2].map((k) => own.reduce((sum, i) => sum + of(i)[k], 0) / own.length)
      const n = mean((i) => N.getElement(i, []))
      const size = Math.hypot(...n) || 1
      const middle = mean((i) => P.getElement(i, []))
      const near = own.reduce((best, i) => {
        const far = (k: number) => Math.hypot(...P.getElement(k, []).map((v, c) => v - middle[c]))
        return far(i) < far(best) ? i : best
      })
      const made = new Map<number, number>()
      for (const tri of tris) {
        if (tri.filter((i) => owner[i] === side).length !== 2) continue
        triangles.push(
          tri.map((i) => {
            if (owner[i] === side) return i
            const had = made.get(i)
            if (had !== undefined) return had
            const at = count + added.push({ like: rim.includes(i) ? i : near, p: middle, n: n.map((v) => v / size), j: joint[near], w: weight[near] }) - 1
            made.set(i, at)
            return at
          })
        )
      }
    }

  // What the cut went all the way round belongs to neither side now, and would hang in the air: a crumb is dropped.
  const spot = (i: number) => (i < count ? place(i) : `added ${i}`)
  group.clear()
  for (const tri of triangles) for (const i of tri.slice(1)) group.set(root(spot(i)), root(spot(tri[0])))
  const sizes = new Map<string, number>()
  for (const tri of triangles) sizes.set(root(spot(tri[0])), (sizes.get(root(spot(tri[0]))) ?? 0) + 1)
  const cutAt = new Set([...sheets.values()].flat(2).map((i) => root(spot(i))))
  const crumbs = new Set([...cutAt].filter((k) => (sizes.get(k) ?? 0) < triangles.length * CRUMB))
  const whole = triangles.filter((tri) => !crumbs.has(root(spot(tri[0]))))

  const wider = (a: Accessor) => {
    const [from, width] = [a.getArray(), a.getElementSize()]
    if (!from) throw new Error("An empty attribute")
    const out = new (from.constructor as new (n: number) => NonNullable<typeof from>)((count + added.length) * width)
    out.set(from)
    for (const [k, { like }] of added.entries()) out.set(from.subarray(like * width, (like + 1) * width), (count + k) * width)
    return a.clone().setArray(out)
  }
  const swap = (owner: { listSemantics(): string[]; getAttribute(s: string): Accessor | null; setAttribute(s: string, a: Accessor): unknown }) => {
    for (const s of owner.listSemantics()) {
      const old = owner.getAttribute(s)
      if (!old) continue
      owner.setAttribute(s, wider(old))
      if (old.listParents().every((p) => p === doc.getRoot())) old.dispose()
    }
  }
  if (added.length || kept) {
    swap(prim)
    for (const target of prim.listTargets()) swap(target)
    const [p, n, j, w] = ["POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0"].map((s) => prim.getAttribute(s) as Accessor)
    const bytes = w.getArray() instanceof Uint8Array
    const shares = (v: number[]) => {
      if (!bytes) return v
      // Weights kept as bytes must still come to a whole.
      const out = v.map((x) => Math.round(x * 255))
      out[out.indexOf(Math.max(...out))] += 255 - out.reduce((a, b) => a + b, 0)
      return out.map((x) => x / 255)
    }
    for (let i = 0; i < count; i++) w.setElement(i, shares(weight[i]))
    for (const [k, a] of added.entries()) {
      p.setElement(count + k, a.p)
      n.setElement(count + k, a.n)
      j.setElement(count + k, a.j)
      w.setElement(count + k, shares(a.w))
      for (const target of prim.listTargets()) for (const s of target.listSemantics()) target.getAttribute(s)?.setElement(count + k, new Array(target.getAttribute(s)?.getElementSize() ?? 3).fill(0))
    }
    const list = count + added.length > 65535 ? new Uint32Array(whole.flat()) : new Uint16Array(whole.flat())
    const index = I.clone().setArray(list)
    prim.setIndices(index)
    if (I.listParents().every((q) => q === doc.getRoot())) I.dispose()
  }
  return { points: kept, joins: [...sheets.values()].map((tris) => tris.length), added: added.length }
}

// Every copy on disk of a figure's levels, cut free and written to `out`. Nothing is written until all have passed.
export async function unfuseFigure<L extends { file: string; megabytes: number }>(dir: string, lods: L[], out = dir) {
  const io = await gltfIO()
  const writes: { name: string; bytes: Uint8Array; did: ReturnType<typeof unfuse> }[] = []
  const next: L[] = []
  for (const lod of lods) {
    next.push({ ...lod })
    for (const name of [lod.file, lod.file.replace(/\.glb$/, ".ktx2.glb")]) {
      if (!existsSync(join(dir, name))) continue
      const doc = await io.read(join(dir, name))
      const before = inspectDetail(doc)
      const did = unfuse(doc)
      const bytes = await io.writeBinary(doc)
      checkDetail(inspectDetail(await io.readBinary(bytes)), before, [])
      writes.push({ name, bytes, did })
      // Some builds count a megabyte as 1000 KB and some as 1024, so the old figure is scaled.
      if (name === lod.file) next[next.length - 1].megabytes = Math.round(((lod.megabytes * bytes.length) / (await stat(join(dir, name))).size) * 100) / 100
    }
  }
  for (const { name, bytes } of writes) {
    await mkdir(dirname(join(out, name)), { recursive: true })
    await writeFile(join(out, name), bytes)
  }
  return { lods: next, copies: writes.map(({ name, did }) => ({ name, ...did })) }
}

async function main() {
  const [id] = process.argv.slice(2).filter((a) => !a.startsWith("--"))
  const out = process.argv.find((a) => a.startsWith("--out="))?.slice(6)
  if (!id) throw new Error("Name a figure")
  const dir = `asset-library/characters/${id}`
  let shelf = await readFile(`${dir}/figure.json`, "utf8")
  const { lods } = JSON.parse(shelf) as { lods: { file: string; megabytes: number }[] }
  const { lods: next, copies } = await unfuseFigure(dir, lods, out)
  for (const { name, points, joins, added } of copies) console.log(name, `${points} points kept to one side, ${joins.length} joins of ${joins.reduce((a, b) => a + b, 0)} triangles cut, ${added} points added to close them`)
  if (out) return
  for (const { file, megabytes } of next) shelf = shelf.replace(new RegExp(`("file": "${file}"[^}]*"megabytes": )[\\d.]+`), `$1${megabytes}`)
  await writeFile(`${dir}/figure.json`, shelf)
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
