// Deterministic animation & rig integrity gates for shipped figure GLBs:
//   1. skinnedMeshes: every visible character mesh node carries a skin (catches frozen unskinned parts).
//   2. clipMotion: every animation clip actually moves skinned vertices across >= 5 sampled frames
//      (catches silent clips whose tracks bind nothing or address the wrong skeleton).
//   3. loopSeams: looping clips (Idle, Walk, Run, Sneak, Sprint, ...) return to their starting joint
//      rotations and hip height at t = duration (catches visible loop pops).
//   4. jointScale: flags undeclared non-unit joint scale channels that break skinning/normals.
//
// Missing prerequisites report `status: "unevaluated"` rather than silently passing.
// Adapted from img2threejs (forge/stage5_rig/rig_gates.py, Apache-2.0).
//
//   pnpm assets:clips thalbern-hi3d       one figure
//   pnpm assets:clips                     every figure with lod0.glb on disk
//   pnpm assets:clips --json              machine-readable JSON summary

import { existsSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Animation, Document, Node } from "@gltf-transform/core"
import { gltfIO } from "./gltf"
import { type Mat, mul, posed, skinPoint } from "./pose"
import { reader } from "./retarget"

export type GateStatus = "pass" | "fail" | "unevaluated"

export interface GateResult<T = Record<string, unknown>> {
  gate: "skinnedMeshes" | "clipMotion" | "loopSeams" | "jointScale"
  status: GateStatus
  reason: string
  measured: T
  warnings?: string[]
}

export interface ClipCheckOptions {
  /** Number of evenly spaced times sampled per clip (minimum 5). */
  timeSamples?: number
  /** Target sampled vertex count per skinned primitive (minimum 64 when mesh has >= 64). */
  vertexSamples?: number
  /** Minimum vertex displacement as a fraction of figure height to count as non-silent motion. */
  minMotionFraction?: number
  /** Maximum per-joint rotation delta (degrees) between t=0 and t=duration on looping clips. */
  maxPoseReturnDeg?: number
  /** Maximum hip translation drift as a fraction of figure height on looping clips. */
  maxHipDriftFraction?: number
  /** Explicit override of which clip names must loop. Defaults to matching Idle/Walk/Run/Sneak/Sprint. */
  loopClips?: readonly string[]
  /** Set true when the source asset intentionally animates joint scale. */
  allowJointScale?: boolean
}

export interface ClipCheckReport {
  id: string
  ok: boolean
  figureHeight: number | null
  clipCount: number
  gates: {
    skinnedMeshes: GateResult<{ meshNodes: number; skinnedMeshNodes: number; unskinned: string[] }>
    clipMotion: GateResult<{ clips: Record<string, { duration: number; maxDispFraction: number; sampledVertices: number; sampledTimes: number }> }>
    loopSeams: GateResult<{ clips: Record<string, { poseReturnDeg: number; worstJoint: string; hipDriftFraction: number }> }>
    jointScale: GateResult<{ maxScaleDelta: number; scaledClips: string[] }>
  }
}

const LOOP_NAME = /\b(idle|walk|run|sneak|sprint|jog|patrol|trot|gallop)\b/i
const ATTACHED_PROP = /^(socket:|prop:)/i
const IDENTITY_MAT: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

function clipDuration(clip: Animation): number {
  let maxT = 0
  for (const ch of clip.listChannels()) {
    const input = ch.getSampler()?.getInput()
    if (!input || input.getCount() === 0) continue
    const last = input.getScalar(input.getCount() - 1)
    if (Number.isFinite(last) && last > maxT) maxT = last
  }
  return maxT
}

function quatAngleDeg(a: number[], b: number[]): number {
  const la = Math.hypot(a[0], a[1], a[2], a[3]) || 1
  const lb = Math.hypot(b[0], b[1], b[2], b[3]) || 1
  const d = Math.abs((a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) / (la * lb))
  return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI
}

export function inspectDocumentClips(id: string, doc: Document, opts: ClipCheckOptions = {}): ClipCheckReport {
  const timeSamples = Math.max(5, Math.round(opts.timeSamples ?? 7))
  const vertexSamples = Math.max(64, Math.round(opts.vertexSamples ?? 256))
  const minMotionFraction = opts.minMotionFraction ?? 1e-4
  const maxPoseReturnDeg = opts.maxPoseReturnDeg ?? 2.0
  const maxHipDriftFraction = opts.maxHipDriftFraction ?? 0.02

  const meshNodes: Node[] = []
  const skinnedNodes: Node[] = []
  const unskinned: string[] = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const name = node.getName() || mesh.getName() || "unnamed"
    if (ATTACHED_PROP.test(name)) continue
    meshNodes.push(node)
    if (node.getSkin()) skinnedNodes.push(node)
    else unskinned.push(name)
  }

  const skinnedGate: ClipCheckReport["gates"]["skinnedMeshes"] =
    meshNodes.length === 0
      ? {
          gate: "skinnedMeshes",
          status: "unevaluated",
          reason: "document contains no visible mesh nodes",
          measured: { meshNodes: 0, skinnedMeshNodes: 0, unskinned: [] },
        }
      : unskinned.length === 0
        ? {
            gate: "skinnedMeshes",
            status: "pass",
            reason: `all ${meshNodes.length} mesh node(s) are skinned`,
            measured: { meshNodes: meshNodes.length, skinnedMeshNodes: skinnedNodes.length, unskinned: [] },
          }
        : {
            gate: "skinnedMeshes",
            status: "fail",
            reason: `${unskinned.length} of ${meshNodes.length} mesh node(s) have no skin: ${unskinned.join(", ")}`,
            measured: { meshNodes: meshNodes.length, skinnedMeshNodes: skinnedNodes.length, unskinned },
          }

  const skin = skinnedNodes[0]?.getSkin() ?? doc.getRoot().listSkins()[0] ?? null
  const joints = skin ? skin.listJoints() : []
  const jointSet = new Set<Node>(joints)
  const ibmAccessor = skin?.getInverseBindMatrices() ?? null
  const ibms: Mat[] = joints.map((_, i) => (ibmAccessor ? ibmAccessor.getElement(i, new Array(16).fill(0)) : [...IDENTITY_MAT]))

  // Gather sampled rest vertices across all skinned primitives and compute figure height H.
  interface SampledVert {
    p: number[]
    j: number[]
    w: number[]
  }
  const sampled: SampledVert[] = []
  let minY = Infinity
  let maxY = -Infinity

  if (skin) {
    const restWorld = posed(null)(0)
    const restSkinned = joints.map((j, i) => mul(restWorld(j), ibms[i]))
    for (const node of skinnedNodes) {
      const mesh = node.getMesh()
      if (!mesh) continue
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute("POSITION")
        const J = prim.getAttribute("JOINTS_0")
        const W = prim.getAttribute("WEIGHTS_0")
        if (!pos || !J || !W) continue
        const count = pos.getCount()
        const stride = Math.max(1, Math.floor(count / vertexSamples))
        for (let i = 0; i < count; i += stride) {
          const p = pos.getElement(i, [0, 0, 0])
          const j = J.getElement(i, [0, 0, 0, 0])
          const w = W.getElement(i, [0, 0, 0, 0])
          const rp = skinPoint(p, j, w, restSkinned)
          if (rp[1] < minY) minY = rp[1]
          if (rp[1] > maxY) maxY = rp[1]
          sampled.push({ p, j, w })
        }
      }
    }
  }

  const figureHeight = Number.isFinite(minY) && maxY > minY ? maxY - minY : null
  const clips = doc.getRoot().listAnimations()

  // Gate 2: clipMotion
  const motionMeasured: Record<string, { duration: number; maxDispFraction: number; sampledVertices: number; sampledTimes: number }> = {}
  let clipMotionGate: ClipCheckReport["gates"]["clipMotion"]
  if (!skin || sampled.length === 0 || !figureHeight) {
    clipMotionGate = {
      gate: "clipMotion",
      status: "unevaluated",
      reason: "no skinned mesh vertices available to measure clip motion",
      measured: { clips: motionMeasured },
    }
  } else if (clips.length === 0) {
    clipMotionGate = {
      gate: "clipMotion",
      status: "unevaluated",
      reason: "document contains no animation clips",
      measured: { clips: motionMeasured },
    }
  } else {
    const silent: string[] = []
    const zeroDur: string[] = []
    for (let cIdx = 0; cIdx < clips.length; cIdx++) {
      const clip = clips[cIdx]
      const name = clip.getName() || `clip-${cIdx}`
      const dur = clipDuration(clip)
      if (dur <= 1e-6) {
        zeroDur.push(name)
        motionMeasured[name] = { duration: dur, maxDispFraction: 0, sampledVertices: sampled.length, sampledTimes: 0 }
        continue
      }
      const evalAt = posed(clip)
      const t0World = evalAt(0)
      const t0Skinned = joints.map((j, i) => mul(t0World(j), ibms[i]))
      const basePts = sampled.map((v) => skinPoint(v.p, v.j, v.w, t0Skinned))

      let maxDisp = 0
      for (let s = 1; s < timeSamples; s++) {
        const t = (dur * s) / (timeSamples - 1)
        const wAt = evalAt(t)
        const sk = joints.map((j, i) => mul(wAt(j), ibms[i]))
        for (let v = 0; v < sampled.length; v++) {
          const cur = skinPoint(sampled[v].p, sampled[v].j, sampled[v].w, sk)
          const d = Math.hypot(cur[0] - basePts[v][0], cur[1] - basePts[v][1], cur[2] - basePts[v][2])
          if (d > maxDisp) maxDisp = d
        }
      }
      const frac = maxDisp / figureHeight
      motionMeasured[name] = { duration: dur, maxDispFraction: frac, sampledVertices: sampled.length, sampledTimes: timeSamples }
      if (frac < minMotionFraction) silent.push(name)
    }

    if (zeroDur.length > 0) {
      clipMotionGate = {
        gate: "clipMotion",
        status: "fail",
        reason: `clip(s) have zero duration: ${zeroDur.join(", ")}`,
        measured: { clips: motionMeasured },
      }
    } else if (silent.length > 0) {
      clipMotionGate = {
        gate: "clipMotion",
        status: "fail",
        reason: `silent clip(s) moved vertices < ${(minMotionFraction * 100).toFixed(3)}% H: ${silent.join(", ")}`,
        measured: { clips: motionMeasured },
      }
    } else {
      clipMotionGate = {
        gate: "clipMotion",
        status: "pass",
        reason: `all ${clips.length} clip(s) move skinned vertices across ${timeSamples} frames`,
        measured: { clips: motionMeasured },
      }
    }
  }

  // Gate 3: loopSeams
  const loopMeasured: Record<string, { poseReturnDeg: number; worstJoint: string; hipDriftFraction: number }> = {}
  const explicitLoops = opts.loopClips ? new Set(opts.loopClips) : null
  const loopClips = clips.filter((c, i) => {
    const name = c.getName() || `clip-${i}`
    return explicitLoops ? explicitLoops.has(name) : LOOP_NAME.test(name)
  })

  let loopGate: ClipCheckReport["gates"]["loopSeams"]
  if (!skin || !figureHeight) {
    loopGate = {
      gate: "loopSeams",
      status: "unevaluated",
      reason: "no skin/figureHeight available to evaluate loop seams",
      measured: { clips: loopMeasured },
    }
  } else if (loopClips.length === 0) {
    loopGate = {
      gate: "loopSeams",
      status: "unevaluated",
      reason: "no looping clips found",
      measured: { clips: loopMeasured },
    }
  } else {
    const broken: string[] = []
    const hipsJoint = joints.find((j) => /(^|:)hips$/i.test(j.getName())) ?? joints[0] ?? null
    for (let cIdx = 0; cIdx < loopClips.length; cIdx++) {
      const clip = loopClips[cIdx]
      const name = clip.getName() || `loop-${cIdx}`
      const dur = clipDuration(clip)
      if (dur <= 1e-6) {
        broken.push(`${name} (zero duration)`)
        continue
      }
      const read = reader(clip)
      let worstDeg = 0
      let worstJoint = joints[0]?.getName() ?? "none"
      for (const j of joints) {
        const q0 = read(j, "rotation", 0)
        const q1 = read(j, "rotation", dur)
        const deg = quatAngleDeg(q0, q1)
        if (deg > worstDeg) {
          worstDeg = deg
          worstJoint = j.getName() || "unnamed"
        }
      }
      let hipDriftFraction = 0
      if (hipsJoint) {
        const p0 = read(hipsJoint, "translation", 0)
        const p1 = read(hipsJoint, "translation", dur)
        hipDriftFraction = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / figureHeight
      }
      loopMeasured[name] = { poseReturnDeg: worstDeg, worstJoint, hipDriftFraction }
      if (worstDeg > maxPoseReturnDeg || hipDriftFraction > maxHipDriftFraction) {
        broken.push(`${name} (${worstDeg.toFixed(1)}° on ${worstJoint}, hip ${(hipDriftFraction * 100).toFixed(2)}% H)`)
      }
    }
    loopGate =
      broken.length === 0
        ? {
            gate: "loopSeams",
            status: "pass",
            reason: `all ${loopClips.length} looping clip(s) return within ${maxPoseReturnDeg}° / ${(maxHipDriftFraction * 100).toFixed(1)}% H`,
            measured: { clips: loopMeasured },
          }
        : {
            gate: "loopSeams",
            status: "fail",
            reason: `loop seam mismatch: ${broken.join("; ")}`,
            measured: { clips: loopMeasured },
          }
  }

  // Gate 4: jointScale
  let jointScaleGate: ClipCheckReport["gates"]["jointScale"]
  if (!skin || clips.length === 0) {
    jointScaleGate = {
      gate: "jointScale",
      status: "unevaluated",
      reason: "no skin or animation clips available to inspect joint scale",
      measured: { maxScaleDelta: 0, scaledClips: [] },
    }
  } else {
    let maxScaleDelta = 0
    const scaledClips: string[] = []
    for (let cIdx = 0; cIdx < clips.length; cIdx++) {
      const clip = clips[cIdx]
      const name = clip.getName() || `clip-${cIdx}`
      let clipMax = 0
      for (const ch of clip.listChannels()) {
        if (ch.getTargetPath() !== "scale") continue
        const target = ch.getTargetNode()
        if (!target || !jointSet.has(target)) continue
        const output = ch.getSampler()?.getOutput()
        if (!output) continue
        const cubic = ch.getSampler()?.getInterpolation() === "CUBICSPLINE"
        const step = cubic ? 3 : 1
        const start = cubic ? 1 : 0
        for (let i = start; i < output.getCount(); i += step) {
          const s = output.getElement(i, [1, 1, 1])
          const delta = Math.max(Math.abs(s[0] - 1), Math.abs(s[1] - 1), Math.abs(s[2] - 1))
          if (delta > clipMax) clipMax = delta
        }
      }
      if (clipMax > maxScaleDelta) maxScaleDelta = clipMax
      if (clipMax > 1e-4) scaledClips.push(name)
    }

    if (scaledClips.length === 0) {
      jointScaleGate = {
        gate: "jointScale",
        status: "pass",
        reason: "no animated joint scale deviation detected",
        measured: { maxScaleDelta, scaledClips },
      }
    } else if (opts.allowJointScale) {
      jointScaleGate = {
        gate: "jointScale",
        status: "pass",
        reason: `joint scale animated (allowed by option; max delta ${maxScaleDelta.toFixed(4)})`,
        measured: { maxScaleDelta, scaledClips },
        warnings: [`clips with non-unit joint scale: ${scaledClips.join(", ")}`],
      }
    } else {
      jointScaleGate = {
        gate: "jointScale",
        status: "fail",
        reason: `undeclared joint scaling (max |s-1| = ${maxScaleDelta.toFixed(4)}) in: ${scaledClips.join(", ")}`,
        measured: { maxScaleDelta, scaledClips },
      }
    }
  }

  const gates = { skinnedMeshes: skinnedGate, clipMotion: clipMotionGate, loopSeams: loopGate, jointScale: jointScaleGate }
  const ok = Object.values(gates).every((g) => g.status === "pass")

  return { id, ok, figureHeight, clipCount: clips.length, gates }
}

export async function inspectGlbClips(id: string, glbPath: string, opts: ClipCheckOptions = {}): Promise<ClipCheckReport> {
  const io = await gltfIO()
  const doc = await io.read(glbPath)
  return inspectDocumentClips(id, doc, opts)
}

async function resolveCharacterGlb(id: string): Promise<string | null> {
  if (existsSync(id)) return id
  const dir = `asset-library/characters/${id}`
  if (existsSync(`${dir}/figure.json`)) {
    const file = (JSON.parse(await readFile(`${dir}/figure.json`, "utf8")) as { lods?: { file: string }[] }).lods?.[0]?.file
    if (file && existsSync(`${dir}/${file}`)) return `${dir}/${file}`
  }
  return existsSync(`${dir}/lod0.glb`) ? `${dir}/lod0.glb` : null
}

async function main() {
  const argv = process.argv.slice(2)
  const asJson = argv.includes("--json")
  const targets = argv.filter((a) => !a.startsWith("--"))
  const dir = "asset-library/characters"
  const ids = targets.length
    ? targets
    : (await readdir(dir)).filter((name) => existsSync(`${dir}/${name}/lod0.glb`) || existsSync(`${dir}/${name}/figure.json`)).sort()

  const reports: ClipCheckReport[] = []
  for (const id of ids) {
    const file = await resolveCharacterGlb(id)
    if (!file) continue
    const r = await inspectGlbClips(id, file)
    reports.push(r)
    if (!asJson) {
      const summary = Object.values(r.gates)
        .map((g) => `${g.gate}=${g.status}`)
        .join(" ")
      console.log(`${id.padEnd(24)} ${(r.ok ? "ok" : "FAIL").padEnd(5)} clips=${String(r.clipCount).padEnd(3)} ${summary}`)
      for (const g of Object.values(r.gates)) {
        if (g.status !== "pass") console.log(`  ${g.gate} [${g.status}]: ${g.reason}`)
      }
    }
  }
  if (asJson) console.log(JSON.stringify(reports, null, 2))
  if (reports.some((r) => !r.ok)) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
