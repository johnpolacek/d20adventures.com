// Whether a rigged figure holds its weapons cleanly through its clips, measured by numbers rather than by eye.
// Mirrors the exact runtime seating of packages/stage/src/figures/hold.ts against the real baked arming-sword GLB.
//
//   pnpm assets:weapons thalbern-hi3d                 all sword/dagger clips on one figure
//   pnpm assets:weapons thalbern-hi3d "Swing,Combo"   named clips only
//   pnpm assets:weapons                               every fingered figure on disk with a weapon clip
//   pnpm assets:weapons --json                        machine-readable JSON summary
//
// It exits 1 when any figure is over a limit.
//
// Checks per figure & weapon clip:
//   palm    grip-to-palm clearance at rest: dist(seat, palm skin) - gripRadius. 0 mm = flush against palm;
//           positive = floating off palm; negative = buried in palm. Limit: |palm| <= 10 mm.
//   rest°   blade-to-forearm angle at rest (socket orientation). Limit: 60°..110°.
//   angle   blade-to-forearm angle across the clip. Limit: 60°..110° in guard/idle, 30°..135° in strikes.
//   clip    blade vertices (y >= 11.5 cm, clear of guard/hand) strictly inside the posed non-hand body mesh
//           by > 5 mm (dual-ray parity + surface distance). Limit: 0 vertices.
//   floor   how far the blade tip dips below the figure's rest ground plane. Limit: <= 20 mm.

import { existsSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { apart } from "./extras/one-draw"
import { gltfIO } from "./gltf"
import { angle, type Mat, mul, posed, skinPoint } from "./pose"

const FRAMES = 30
const LIMITS = { palmMm: 10, restAngle: [60, 110] as const, strikeAngle: [30, 135] as const, clipDepthMm: 5, floorMm: 20 }
const ROUND = { sword: 0.0142, dagger: 0.0125 } as const
const SWORD_GLB = "asset-library/props/arming-sword/lod0.glb"

type WeaponKind = "sword" | "dagger"
type Vec3 = [number, number, number]

const HOLDS: Record<string, { what: WeaponKind; hand: "L" | "R"; guard?: boolean }> = {
  Swing: { what: "sword", hand: "R" },
  Combo: { what: "sword", hand: "R" },
  Block: { what: "sword", hand: "R", guard: true },
  "Sword Idle": { what: "sword", hand: "R", guard: true },
  Stab: { what: "dagger", hand: "R" },
}
const weaponFor = (clip: string) => HOLDS[clip] ?? (clip.startsWith("Cut ") ? HOLDS.Swing : null)

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const xformPt = (m: Mat, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
]
const xformDir = (m: Mat, v: Vec3): Vec3 => norm([m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]])

function basisMat(x: Vec3, y: Vec3, z: Vec3, t: Vec3): Mat {
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1]
}

// Inverse of a column-major 4x4 affine matrix (last row [0, 0, 0, 1]).
function invAffine(m: Mat): Mat {
  const [a00, a10, a20, , a01, a11, a21, , a02, a12, a22, , tx, ty, tz] = m
  const c00 = a11 * a22 - a12 * a21
  const c01 = -(a10 * a22 - a12 * a20)
  const c02 = a10 * a21 - a11 * a20
  const det = a00 * c00 + a01 * c01 + a02 * c02 || 1
  const inv = 1 / det
  const r00 = c00 * inv
  const r01 = -(a01 * a22 - a02 * a21) * inv
  const r02 = (a01 * a12 - a02 * a11) * inv
  const r10 = c01 * inv
  const r11 = (a00 * a22 - a02 * a20) * inv
  const r12 = -(a00 * a12 - a02 * a10) * inv
  const r20 = c02 * inv
  const r21 = -(a00 * a21 - a01 * a20) * inv
  const r22 = (a00 * a11 - a01 * a10) * inv
  const itx = -(r00 * tx + r01 * ty + r02 * tz)
  const ity = -(r10 * tx + r11 * ty + r12 * tz)
  const itz = -(r20 * tx + r21 * ty + r22 * tz)
  return [r00, r10, r20, 0, r01, r11, r21, 0, r02, r12, r22, 0, itx, ity, itz, 1]
}

// Load blade sample points (clear of the guard/hand) from the baked arming-sword GLB or fallback profile.
let cachedSwordSamples: Vec3[] | null = null
async function bladeSamples(what: WeaponKind): Promise<Vec3[]> {
  if (what === "dagger") {
    const pts: Vec3[] = []
    for (let i = 1; i <= 12; i++) {
      const u = i / 12
      const y = 0.068 + u * 0.204
      const w = 0.018 * (1 - u ** 1.2)
      pts.push([0, y, 0], [w, y, 0], [-w, y, 0])
    }
    return pts
  }
  if (cachedSwordSamples) return cachedSwordSamples
  if (existsSync(SWORD_GLB)) {
    const io = await gltfIO()
    const doc = await io.read(SWORD_GLB)
    const raw: Vec3[] = []
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute("POSITION")
        if (!pos) continue
        for (let i = 0; i < pos.getCount(); i++) {
          const p = pos.getElement(i, [0, 0, 0]) as Vec3
          // Blade only (skip grip, ferrules, pommel, and crossguard; keep >= 11 cm above grip center)
          if (p[1] >= 0.115) raw.push(p)
        }
      }
    }
    if (raw.length > 0) {
      // Sort by Y and pick ~96 spatially distributed samples including the tip.
      raw.sort((a, b) => a[1] - b[1])
      const step = Math.max(1, Math.floor(raw.length / 95))
      const picked: Vec3[] = []
      for (let i = 0; i < raw.length; i += step) picked.push(raw[i])
      const tip = raw[raw.length - 1]
      if (picked[picked.length - 1] !== tip) picked.push(tip)
      cachedSwordSamples = picked
      return picked
    }
  }
  // Procedural fallback matching weapons.ts sword()
  const pts: Vec3[] = []
  for (let i = 1; i <= 24; i++) {
    const u = i / 24
    const y = 0.115 + u * 0.757
    const w = 0.024 * (u < 0.74 ? 1 - 0.2 * (u / 0.74) : 0.8 * (1 - ((u - 0.74) / 0.26) ** 1.5))
    pts.push([0, y, 0], [w, y, 0], [-w, y, 0])
  }
  cachedSwordSamples = pts
  return pts
}

// Moller-Trumbore ray-triangle hit test (ray P + t*D, t > 1e-6).
function rayTri(p: Vec3, d: Vec3, a: Vec3, b: Vec3, c: Vec3): boolean {
  const e1 = sub(b, a)
  const e2 = sub(c, a)
  const h = cross(d, e2)
  const det = dot(e1, h)
  if (Math.abs(det) < 1e-9) return false
  const inv = 1 / det
  const s = sub(p, a)
  const u = inv * dot(s, h)
  if (u < 0 || u > 1) return false
  const q = cross(s, e1)
  const v = inv * dot(d, q)
  if (v < 0 || u + v > 1) return false
  const t = inv * dot(e2, q)
  return t > 1e-6
}

// Minimum squared distance from point P to triangle (A, B, C) (Ericson, Real-Time Collision Detection).
function pointTriDistSq(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const ab = sub(b, a)
  const ac = sub(c, a)
  const ap = sub(p, a)
  const d1 = dot(ab, ap)
  const d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return dot(ap, ap)
  const bp = sub(p, b)
  const d3 = dot(ab, bp)
  const d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return dot(bp, bp)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    const d = sub(p, add(a, scale(ab, v)))
    return dot(d, d)
  }
  const cp = sub(p, c)
  const d5 = dot(ab, cp)
  const d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return dot(cp, cp)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    const d = sub(p, add(a, scale(ac, w)))
    return dot(d, d)
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    const d = sub(p, add(b, scale(sub(c, b), w)))
    return dot(d, d)
  }
  const denom = 1 / (va + vb + vc || 1)
  const v = vb * denom
  const w = vc * denom
  const closest = add(a, add(scale(ab, v), scale(ac, w)))
  const d = sub(p, closest)
  return dot(d, d)
}

const RAY_A: Vec3 = norm([0.971, 0.173, 0.165])
const RAY_B: Vec3 = norm([-0.219, 0.151, 0.964])

interface ClipReport {
  clip: string
  what: WeaponKind
  palmMm: number
  palmOk: boolean
  angleMin: number
  angleMax: number
  angleWorstAt: number
  angleOk: boolean
  clipFrames: number
  clipMaxVerts: number
  clipWorstMm: number
  clipWorstAt: number
  clipPart: string
  clipOk: boolean
  floorMm: number
  floorAt: number
  floorOk: boolean
  ok: boolean
}

interface FigureReport {
  id: string
  file: string
  palmMm: number
  restAngleDeg: number
  clips: ClipReport[]
  ok: boolean
}

async function checkFigure(id: string, only: Set<string> | null): Promise<FigureReport | null> {
  const dir = `asset-library/characters/${id}`
  if (!existsSync(`${dir}/figure.json`)) return null
  const fig = JSON.parse(await readFile(`${dir}/figure.json`, "utf8")) as { lods?: { file: string }[] }
  // Use lightest LOD (lod2.glb) when present for fast body-clipping tests, like legcheck.ts.
  const lods = fig.lods ?? []
  const pick = [...lods].reverse().find((l) => existsSync(`${dir}/${l.file}`))
  if (!pick) return null

  const io = await gltfIO()
  const doc = apart(await io.read(`${dir}/${pick.file}`))
  const skin = doc.getRoot().listSkins()[0]
  const prim = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .find((p) => p.getAttribute("JOINTS_0"))
  const [pos, J, W, idx, bind] = [
    prim?.getAttribute("POSITION"),
    prim?.getAttribute("JOINTS_0"),
    prim?.getAttribute("WEIGHTS_0"),
    prim?.getIndices(),
    skin?.getInverseBindMatrices(),
  ]
  if (!skin || !pos || !J || !W || !idx || !bind) return null

  const joints = skin.listJoints()
  const names = joints.map((j) => j.getName().replace(/^.*:/, ""))
  const boneIndex = (name: string) => names.indexOf(name)

  // Fingered Mixamo-named rig required for hold.ts
  const [iWrist, iFore, iMid, iIdx, iPinky] = ["RightHand", "RightForeArm", "RightHandMiddle1", "RightHandIndex1", "RightHandPinky1"].map(boneIndex)
  if ([iWrist, iFore, iMid, iIdx, iPinky].some((i) => i < 0)) return null

  const clips = doc.getRoot().listAnimations().filter((a) => {
    const name = a.getName()
    if (!weaponFor(name)) return false
    return !only || only.has(name)
  })
  if (!clips.length) return null

  const binds = joints.map((_, i) => bind.getElement(i, new Array(16).fill(0)))
  const restWorld = posed(null)(0)
  const restJoints = joints.map((j) => restWorld(j))
  const restSkinned = joints.map((_, i) => mul(restJoints[i], binds[i]))

  const pt = (m: Mat): Vec3 => [m[12], m[13], m[14]]
  const wristPos = pt(restJoints[iWrist])
  const midPos = pt(restJoints[iMid])
  const idxPos = pt(restJoints[iIdx])
  const pinkyPos = pt(restJoints[iPinky])

  // Mirror hold.ts lines 79-83 & 188-193 for right hand
  const along = norm(sub(midPos, wristPos))
  const rawAcross = sub(idxPos, pinkyPos)
  const across = norm(sub(rawAcross, scale(along, dot(rawAcross, along))))
  const palm = norm(scale(cross(along, across), -1))

  const wy = across
  const wz0 = palm
  const wx = norm(cross(wy, wz0))
  const wz = norm(cross(wx, wy))
  const seat = add(add(midPos, scale(along, -0.012)), scale(palm, 0.03))
  const restWeaponWorld = basisMat(wx, wy, wz, seat)
  const localWeapon = mul(invAffine(restJoints[iWrist]), restWeaponWorld)
  const restBladeDir = xformDir(restWeaponWorld, [0, 1, 0])
  const restForeDir = norm(sub(wristPos, pt(restJoints[iFore])))
  const restAngleDeg = Math.round(angle(restBladeDir, restForeDir) * 10) / 10
  const restAngleOk = restAngleDeg >= LIMITS.restAngle[0] && restAngleDeg <= LIMITS.restAngle[1]

  // Read mesh vertices, weights, and dominant bone per vertex
  const vCount = pos.getCount()
  const rawPos: Vec3[] = new Array(vCount)
  const vJoints: number[][] = new Array(vCount)
  const vWeights: number[][] = new Array(vCount)
  const domBone: number[] = new Array(vCount)
  const restVerts: Vec3[] = new Array(vCount)
  let restMinY = Infinity

  const handBones = new Set<number>()
  for (let i = 0; i < names.length; i++) {
    if (/^RightHand/.test(names[i])) handBones.add(i)
  }

  for (let i = 0; i < vCount; i++) {
    const p = pos.getElement(i, [0, 0, 0]) as Vec3
    const j = J.getElement(i, [0, 0, 0, 0])
    const w = W.getElement(i, [0, 0, 0, 0])
    rawPos[i] = p
    vJoints[i] = j
    vWeights[i] = w
    let best = 0
    for (let k = 1; k < 4; k++) if (w[k] > w[best]) best = k
    domBone[i] = j[best]
    const rv = skinPoint(p, j, w, restSkinned) as Vec3
    restVerts[i] = rv
    if (rv[1] < restMinY) restMinY = rv[1]
  }

  // Measure palm-surface clearance at rest: sample palm-bone (`RightHand`) vertices in the central palm patch
  // between wrist and knuckles so curled fingers/thumb tips do not distort the palm plane.
  const handLen = Math.hypot(...sub(midPos, wristPos)) || 0.08
  const seatPalmCoord = dot(seat, palm)
  const palmCoords: number[] = []
  for (let i = 0; i < vCount; i++) {
    if (domBone[i] !== iWrist) continue
    const fromWrist = sub(restVerts[i], wristPos)
    const uAlong = dot(fromWrist, along)
    if (uAlong < handLen * 0.2 || uAlong > handLen * 1.05) continue
    const uAcross = Math.abs(dot(sub(restVerts[i], midPos), across))
    if (uAcross > 0.03) continue
    palmCoords.push(dot(restVerts[i], palm))
  }
  palmCoords.sort((a, b) => a - b)
  const palmSkin = palmCoords.length ? palmCoords[Math.floor((palmCoords.length - 1) * 0.9)] : null
  // Distance from palm skin to grip outer surface: (seatPalm - palmSkin) - gripRadius.
  // 0 mm = grip touches palm skin cleanly; + = floating off palm; - = buried into palm.
  const palmClearanceMm = (what: WeaponKind) => {
    if (palmSkin === null) return 0
    return Math.round((seatPalmCoord - palmSkin - ROUND[what]) * 1000 * 10) / 10
  }

  // Pre-build list of non-hand body triangles (skip holding hand & immediate cuff within 6 cm of wrist)
  const excludedVert = new Uint8Array(vCount)
  for (let i = 0; i < vCount; i++) {
    if (handBones.has(domBone[i])) {
      excludedVert[i] = 1
    } else if (names[domBone[i]] === "RightForeArm" || names[domBone[i]] === "RightForeArmRoll") {
      const d = sub(restVerts[i], wristPos)
      if (Math.hypot(d[0], d[1], d[2]) < 0.065) excludedVert[i] = 1
    }
  }
  const bodyTris: [number, number, number, number][] = [] // [a, b, c, domBone]
  for (let i = 0; i < idx.getCount(); i += 3) {
    const a = idx.getScalar(i)
    const b = idx.getScalar(i + 1)
    const c = idx.getScalar(i + 2)
    if (excludedVert[a] || excludedVert[b] || excludedVert[c]) continue
    bodyTris.push([a, b, c, domBone[a]])
  }

  const results: ClipReport[] = []
  const posedVerts: Vec3[] = new Array(vCount)

  for (const clip of clips) {
    const name = clip.getName()
    const need = weaponFor(name)!
    const samples = await bladeSamples(need.what)
    const span = Math.max(0, ...clip.listSamplers().map((s) => s.getInput()?.getMax([0])[0] ?? 0))
    const steps = Math.max(2, Math.ceil(span * FRAMES))
    const at = posed(clip)

    let angleMin = Infinity
    let angleMax = -Infinity
    let angleWorstAt = 0
    let angleWorstDev = 0

    let clipFrames = 0
    let clipMaxVerts = 0
    let clipWorstMm = 0
    let clipWorstAt = 0
    let clipPart = ""

    let floorMm = 0
    let floorAt = 0

    for (let f = 0; f <= steps; f++) {
      const t = (f / steps) * span
      const world = at(t)
      const wristMat = world(joints[iWrist])
      const foreMat = world(joints[iFore])
      const weaponMat = mul(wristMat, localWeapon)

      // 1. Blade-to-forearm angle
      const [aMinLim, aMaxLim] = need.guard ? LIMITS.restAngle : LIMITS.strikeAngle
      const bladeDir = xformDir(weaponMat, [0, 1, 0])
      const foreDir = norm(sub(pt(wristMat), pt(foreMat)))
      const deg = angle(bladeDir, foreDir)
      if (deg < angleMin) angleMin = deg
      if (deg > angleMax) angleMax = deg
      const dev = deg < aMinLim ? aMinLim - deg : deg > aMaxLim ? deg - aMaxLim : 0
      if (dev > angleWorstDev) {
        angleWorstDev = dev
        angleWorstAt = t
      }

      // 2. Transform blade samples & compute blade AABB + floor depth
      const bPts: Vec3[] = new Array(samples.length)
      let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity
      let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity
      for (let k = 0; k < samples.length; k++) {
        const bp = xformPt(weaponMat, samples[k])
        bPts[k] = bp
        if (bp[0] < bMinX) bMinX = bp[0]
        if (bp[1] < bMinY) bMinY = bp[1]
        if (bp[2] < bMinZ) bMinZ = bp[2]
        if (bp[0] > bMaxX) bMaxX = bp[0]
        if (bp[1] > bMaxY) bMaxY = bp[1]
        if (bp[2] > bMaxZ) bMaxZ = bp[2]
        const belowMm = (restMinY - bp[1]) * 1000
        if (belowMm > floorMm) {
          floorMm = belowMm
          floorAt = t
        }
      }

      // 3. Skin body vertices for this frame & cull to triangles overlapping the blade's extended ray slab
      const skinned = joints.map((j, i) => mul(world(j), binds[i]))
      let mMinX = Infinity, mMinY = Infinity, mMinZ = Infinity
      let mMaxX = -Infinity, mMaxY = -Infinity, mMaxZ = -Infinity
      for (let i = 0; i < vCount; i++) {
        const pv = skinPoint(rawPos[i], vJoints[i], vWeights[i], skinned) as Vec3
        posedVerts[i] = pv
        if (excludedVert[i]) continue
        if (pv[0] < mMinX) mMinX = pv[0]
        if (pv[1] < mMinY) mMinY = pv[1]
        if (pv[2] < mMinZ) mMinZ = pv[2]
        if (pv[0] > mMaxX) mMaxX = pv[0]
        if (pv[1] > mMaxY) mMaxY = pv[1]
        if (pv[2] > mMaxZ) mMaxZ = pv[2]
      }
      // Fast whole-body AABB reject
      if (bMaxX < mMinX || bMinX > mMaxX || bMaxY < mMinY || bMinY > mMaxY || bMaxZ < mMinZ || bMinZ > mMaxZ) continue

      // Filter blade points strictly inside the body AABB
      const candPts = bPts.filter(
        (p) => p[0] >= mMinX && p[0] <= mMaxX && p[1] >= mMinY && p[1] <= mMaxY && p[2] >= mMinZ && p[2] <= mMaxZ
      )
      if (!candPts.length) continue

      // Build candidate triangles in the vertical Y band of candPts (rays are nearly horizontal, dy ~ 0.17)
      let cMinY = Infinity, cMaxY = -Infinity
      for (const p of candPts) {
        if (p[1] < cMinY) cMinY = p[1]
        if (p[1] > cMaxY) cMaxY = p[1]
      }
      const padY = 0.28
      const nearTris: [Vec3, Vec3, Vec3, number][] = []
      for (const [a, b, c, db] of bodyTris) {
        const va = posedVerts[a], vb = posedVerts[b], vc = posedVerts[c]
        const tMaxY = Math.max(va[1], vb[1], vc[1])
        const tMinY = Math.min(va[1], vb[1], vc[1])
        if (tMaxY < cMinY - padY || tMinY > cMaxY + padY) continue
        nearTris.push([va, vb, vc, db])
      }
      if (!nearTris.length) continue

      let frameHits = 0
      for (const p of candPts) {
        let hitsA = 0
        let hitsB = 0
        let bestDistSq = Infinity
        let bestBone = -1
        for (const [va, vb, vc, db] of nearTris) {
          if (rayTri(p, RAY_A, va, vb, vc)) hitsA++
          if (rayTri(p, RAY_B, va, vb, vc)) hitsB++
          // Check distance only for triangles close to P
          const dx = Math.max(0, Math.min(va[0], vb[0], vc[0]) - p[0], p[0] - Math.max(va[0], vb[0], vc[0]))
          if (dx * dx >= bestDistSq) continue
          const dy = Math.max(0, Math.min(va[1], vb[1], vc[1]) - p[1], p[1] - Math.max(va[1], vb[1], vc[1]))
          if (dx * dx + dy * dy >= bestDistSq) continue
          const dz = Math.max(0, Math.min(va[2], vb[2], vc[2]) - p[2], p[2] - Math.max(va[2], vb[2], vc[2]))
          if (dx * dx + dy * dy + dz * dz >= bestDistSq) continue
          const d2 = pointTriDistSq(p, va, vb, vc)
          if (d2 < bestDistSq) {
            bestDistSq = d2
            bestBone = db
          }
        }
        // Dual-ray odd parity avoids false positives from small seams/holes in generated meshes
        if (hitsA % 2 === 1 && hitsB % 2 === 1) {
          const depthMm = Math.sqrt(bestDistSq) * 1000
          if (depthMm > LIMITS.clipDepthMm) {
            frameHits++
            if (depthMm > clipWorstMm) {
              clipWorstMm = depthMm
              clipWorstAt = t
              clipPart = bestBone >= 0 ? names[bestBone] : "body"
            }
          }
        }
      }
      if (frameHits > 0) {
        clipFrames++
        if (frameHits > clipMaxVerts) clipMaxVerts = frameHits
      }
    }

    const [aMinLim, aMaxLim] = need.guard ? LIMITS.restAngle : LIMITS.strikeAngle
    const palmMm = palmClearanceMm(need.what)
    const palmOk = Math.abs(palmMm) <= LIMITS.palmMm
    const angleOk = restAngleOk && angleMin >= aMinLim && angleMax <= aMaxLim
    const clipOk = clipFrames === 0
    const floorOk = floorMm <= LIMITS.floorMm
    results.push({
      clip: name,
      what: need.what,
      palmMm,
      palmOk,
      angleMin: Math.round(angleMin * 10) / 10,
      angleMax: Math.round(angleMax * 10) / 10,
      angleWorstAt: Math.round(angleWorstAt * 100) / 100,
      angleOk,
      clipFrames,
      clipMaxVerts,
      clipWorstMm: Math.round(clipWorstMm * 10) / 10,
      clipWorstAt: Math.round(clipWorstAt * 100) / 100,
      clipPart,
      clipOk,
      floorMm: Math.round(floorMm * 10) / 10,
      floorAt: Math.round(floorAt * 100) / 100,
      floorOk,
      ok: palmOk && angleOk && clipOk && floorOk,
    })
  }

  return {
    id,
    file: pick.file,
    palmMm: palmClearanceMm("sword"),
    restAngleDeg,
    clips: results,
    ok: restAngleOk && results.every((r) => r.ok),
  }
}

async function main() {
  const args = process.argv.slice(2)
  const asJson = args.includes("--json")
  const positional = args.filter((a) => !a.startsWith("--"))
  const [target, onlyArg] = positional
  const only = onlyArg ? new Set(onlyArg.split(",").map((s) => s.trim()).filter(Boolean)) : null

  const ids = target ? [target] : (await readdir("asset-library/characters")).sort()
  const reports: FigureReport[] = []
  for (const id of ids) {
    const rep = await checkFigure(id, only)
    if (rep) reports.push(rep)
  }

  if (reports.some((r) => !r.ok)) process.exitCode = 1
  if (asJson) {
    console.log(JSON.stringify(reports, null, 2))
    return
  }

  if (!reports.length) {
    console.log(target ? `No weapon clips found on ${target}.` : "No local figures with weapon clips found.")
    return
  }

  let totalClips = 0
  let totalFails = 0
  for (const rep of reports) {
    const restOk = rep.restAngleDeg >= LIMITS.restAngle[0] && rep.restAngleDeg <= LIMITS.restAngle[1]
    console.log(
      `\n${rep.id} (${rep.file})  palm=${rep.palmMm >= 0 ? "+" : ""}${rep.palmMm.toFixed(1)}mm ${Math.abs(rep.palmMm) <= LIMITS.palmMm ? "OK" : "OVER"}  ` +
        `rest=${rep.restAngleDeg.toFixed(1)}° ${restOk ? "OK" : "OVER"}`
    )
    for (const c of rep.clips) {
      totalClips++
      if (!c.ok) totalFails++
      const flags: string[] = []
      if (!c.palmOk) flags.push(`palm ${c.palmMm >= 0 ? "+" : ""}${c.palmMm}mm`)
      if (!c.angleOk) flags.push(`angle ${c.angleMin}-${c.angleMax}°@${c.angleWorstAt}s`)
      if (!c.clipOk) flags.push(`clip ${c.clipMaxVerts}pts/${c.clipFrames}f (${c.clipWorstMm}mm in ${c.clipPart}@${c.clipWorstAt}s)`)
      if (!c.floorOk) flags.push(`floor -${c.floorMm}mm@${c.floorAt}s`)
      const status = flags.length ? `FAIL [${flags.join("; ")}]` : "OK"
      console.log(
        `  ${c.clip.padEnd(14)} ${c.what.padEnd(6)}  angle ${String(c.angleMin).padStart(5)}..${String(c.angleMax).padStart(5)}°  ` +
          `clip ${String(c.clipMaxVerts).padStart(2)}pts/${String(c.clipFrames).padStart(2)}f  floor ${String(c.floorMm).padStart(5)}mm  ${status}`
      )
    }
  }
  console.log(`\nChecked ${reports.length} figure(s), ${totalClips} clip(s): ${totalClips - totalFails} OK, ${totalFails} flagged.`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
