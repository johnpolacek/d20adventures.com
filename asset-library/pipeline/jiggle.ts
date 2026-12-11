// Secondary-bone Verlet/spring jiggle physics baked directly into glTF animation clips.
//
// Designed for tails (e.g. four-legged beasts), hair braids, banners, or dangling gear where plain spring inertia
// and gravity look natural without needing leg-clearance collision (for cloaks behind legs, use cloak.ts instead).
// Runs in pure TypeScript on @gltf-transform/core with no Blender addon dependency.
//
// Usage in character.json:
//   "jiggle": ["tail_01", "tail_02", "tail_03"]
//   "jiggle": { "bones": ["tail_01", "tail_02"], "stiffness": 0.25, "damping": 0.16, "gravity": 0.25 }

import type { Animation, Document, Node } from "@gltf-transform/core"
import * as THREE from "three"
import { type Quat, qbetween, qinv, qmul, qscale, qunit } from "./quat"
import { reader } from "./retarget"

export interface JiggleOptions {
  /** Bone names (exact or Mixamo-style suffix match, e.g. "tail_01", "Tail1"). */
  bones: string[]
  /** Spring stiffness toward rest direction (0.05..1.0, default 0.30). */
  stiffness?: number
  /** Damping ratio contribution (0.02..1.0, default 0.16). */
  damping?: number
  /** Gravity pull strength (0..1, default 0.25). */
  gravity?: number
  /** Maximum deflection from rest pose direction, in degrees (default 45). */
  maxAngleDeg?: number
  /** Integration substeps per frame (default 4). */
  substeps?: number
}

export interface JiggleReport {
  bones: string[]
  clips: number
  maxDeflectionDeg: number
  where: string
}

const RAD = Math.PI / 180

function depthOf(node: Node): number {
  let d = 0
  let cur = node.getParentNode()
  while (cur) {
    d++
    cur = cur.getParentNode()
  }
  return d
}

function findJiggleBones(doc: Document, names: string[]): Node[] {
  const skin = doc.getRoot().listSkins()[0]
  const pool = skin ? skin.listJoints() : doc.getRoot().listNodes()
  const found: Node[] = []
  const seen = new Set<Node>()
  for (const raw of names) {
    const clean = raw.trim()
    if (!clean) continue
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const re = new RegExp(`(^|:)${escaped}$`, "i")
    const match = pool.find((n) => n.getName() === clean) ?? pool.find((n) => re.test(n.getName()))
    if (match && !seen.has(match)) {
      seen.add(match)
      found.push(match)
    }
  }
  // Sort parent-before-child so each link in a chain sees its parent's simulated pose.
  return found.sort((a, b) => depthOf(a) - depthOf(b))
}

function restTipLocal(node: Node, jointSet: Set<Node>): { dir: THREE.Vector3; len: number } {
  const boneChildren = node.listChildren().filter((c) => jointSet.has(c) || c.listChildren().length > 0)
  const child = boneChildren[0] ?? node.listChildren()[0]
  if (child) {
    const t = new THREE.Vector3(...child.getTranslation())
    const len = t.length()
    if (len > 1e-4) return { dir: t.divideScalar(len), len: Math.max(0.05, len) }
  }
  // Leaf bone: continue along the incoming translation from its parent, or hang down -Y.
  const own = new THREE.Vector3(...node.getTranslation())
  const ownLen = own.length()
  if (ownLen > 1e-4) return { dir: own.divideScalar(ownLen), len: Math.max(0.08, Math.min(0.4, ownLen)) }
  return { dir: new THREE.Vector3(0, -1, 0), len: 0.2 }
}

function isLoopingClip(clip: Animation, rootNode: Node | undefined, times: number[]): boolean {
  if (!rootNode || times.length < 3) return false
  const read = reader(clip)
  const q0 = new THREE.Quaternion(...read(rootNode, "rotation", times[0]))
  const q1 = new THREE.Quaternion(...read(rootNode, "rotation", times[times.length - 1]))
  const t0 = new THREE.Vector3(...read(rootNode, "translation", times[0]))
  const t1 = new THREE.Vector3(...read(rootNode, "translation", times[times.length - 1]))
  return q0.angleTo(q1) < 5 * RAD && t0.distanceTo(t1) < 0.03
}

/**
 * Bakes damped 3D spring/Verlet secondary motion onto the named bones across every animation clip in `doc`.
 * Returns null if no requested bones exist in the document.
 */
export function bakeJiggle(doc: Document, input: string[] | JiggleOptions): JiggleReport | null {
  const opts: JiggleOptions = Array.isArray(input) ? { bones: input } : input
  const bones = findJiggleBones(doc, opts.bones)
  if (!bones.length) return null

  const stiffness = Math.max(0.05, Math.min(1, opts.stiffness ?? 0.3))
  const damping = Math.max(0.02, Math.min(1, opts.damping ?? 0.16))
  const gravity = Math.max(0, Math.min(2, opts.gravity ?? 0.25))
  const maxAngleRad = Math.max(5, Math.min(85, opts.maxAngleDeg ?? 45)) * RAD
  const substeps = Math.max(1, Math.min(16, Math.round(opts.substeps ?? 4)))

  // Natural frequency omega (rad/s) and damping ratio zeta for a responsive, non-exploding spring.
  const omega = 2 * Math.PI * (1.2 + 4.8 * stiffness)
  const zeta = 0.28 + 1.8 * damping
  const gravityAccel = 9.81 * gravity

  const skin = doc.getRoot().listSkins()[0]
  const jointSet = new Set(skin?.listJoints() ?? bones)
  const tips = new Map(bones.map((b) => [b, restTipLocal(b, jointSet)]))
  const rootHint =
    (skin?.listJoints() ?? []).find((j) => /(^|:)(hips|pelvis|root)$/i.test(j.getName())) ??
    bones[0].getParentNode() ??
    undefined

  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer()
  let clipsBaked = 0
  let maxDeflectionRad = 0
  let where = ""

  for (const clip of doc.getRoot().listAnimations()) {
    // Strip any stale rotation channels on target jiggle bones before re-baking.
    const jiggleSet = new Set(bones)
    for (const ch of [...clip.listChannels()]) {
      const target = ch.getTargetNode()
      if (target && jiggleSet.has(target) && ch.getTargetPath() === "rotation") {
        const sampler = ch.getSampler()
        ch.dispose()
        if (sampler && !clip.listChannels().some((c) => c.getSampler() === sampler)) sampler.dispose()
      }
    }

    const timeAcc = clip
      .listSamplers()
      .map((s) => s.getInput())
      .filter((a): a is NonNullable<typeof a> => !!a)
      .sort((a, b) => b.getCount() - a.getCount())[0]
    if (!timeAcc || timeAcc.getCount() < 2) continue

    const times = Array.from(timeAcc.getArray() ?? [])
    const read = reader(clip)
    const loops = isLoopingClip(clip, rootHint, times)

    // Store newly baked rotations per jiggle bone so child jiggle bones inherit their parent's motion.
    const baked = new Map<Node, Quat[]>()
    const worldCache = new Map<Node, THREE.Matrix4>()
    const evalWorld = (node: Node, frameIdx: number, time: number): THREE.Matrix4 => {
      const cached = worldCache.get(node)
      if (cached) return cached
      const bakedRot = baked.get(node)?.[frameIdx]
      const t = read(node, "translation", time)
      const r = bakedRot ?? (read(node, "rotation", time) as Quat)
      const own = new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...r), new THREE.Vector3(...node.getScale()))
      const parent = node.getParentNode()
      const m = parent ? evalWorld(parent, frameIdx, time).clone().multiply(own) : own
      worldCache.set(node, m)
      return m
    }

    for (const bone of bones) {
      const { dir: restDirLocal, len: boneLen } = tips.get(bone)!
      const restLocalRot = new THREE.Quaternion(...(bone.getRotation() as Quat))
      const restLocalPos = new THREE.Vector3(...bone.getTranslation())

      // Precompute parent world transforms and rest-pose head/target-tip positions across the clip.
      const frames = times.map((time, i) => {
        worldCache.clear()
        const parent = bone.getParentNode()
        const parentM = parent ? evalWorld(parent, i, time).clone() : new THREE.Matrix4()
        const parentQ = new THREE.Quaternion()
        parentM.decompose(new THREE.Vector3(), parentQ, new THREE.Vector3())
        const headWorld = restLocalPos.clone().applyMatrix4(parentM)
        const baseWorldQ = parentQ.clone().multiply(restLocalRot).normalize()
        const targetDir = restDirLocal.clone().applyQuaternion(baseWorldQ).normalize()
        const targetTip = headWorld.clone().addScaledVector(targetDir, boneLen)
        return { parentQ, baseWorldQ, headWorld, targetDir, targetTip }
      })

      const tip = frames[0].targetTip.clone()
      const vel = new THREE.Vector3()
      const settleDt = 1 / 30

      const stepPhysics = (headWorld: THREE.Vector3, targetDir: THREE.Vector3, targetTip: THREE.Vector3, dt: number): THREE.Vector3 => {
        const h = Math.min(dt, 0.05) / substeps
        for (let s = 0; s < substeps; s++) {
          const ax = (targetTip.x - tip.x) * omega * omega - 2 * zeta * omega * vel.x
          const ay = (targetTip.y - tip.y) * omega * omega - 2 * zeta * omega * vel.y - gravityAccel * Math.min(1, boneLen)
          const az = (targetTip.z - tip.z) * omega * omega - 2 * zeta * omega * vel.z
          vel.x += ax * h
          vel.y += ay * h
          vel.z += az * h
          tip.x += vel.x * h
          tip.y += vel.y * h
          tip.z += vel.z * h

          const offset = tip.clone().sub(headWorld)
          const dist = offset.length()
          const dir = dist > 1e-6 ? offset.divideScalar(dist) : targetDir.clone()

          // Clamp cone angle relative to the rigid rest direction.
          const cosAng = Math.max(-1, Math.min(1, targetDir.dot(dir)))
          const ang = Math.acos(cosAng)
          if (ang > maxAngleRad) {
            const clampedQ = qscale(qbetween([targetDir.x, targetDir.y, targetDir.z], [dir.x, dir.y, dir.z]), maxAngleRad / ang)
            const q = new THREE.Quaternion(...clampedQ)
            dir.copy(targetDir).applyQuaternion(q).normalize()
            vel.multiplyScalar(0.5)
          }

          tip.copy(headWorld).addScaledVector(dir, boneLen)
          // Remove radial velocity component so the bone stays constant length.
          const radial = vel.dot(dir)
          vel.addScaledVector(dir, -radial)
        }
        return tip.clone().sub(headWorld).normalize()
      }

      // Settle 8 frames at frame 0 so gravity pre-sags cleanly before animation starts.
      for (let settle = 0; settle < 8; settle++) {
        stepPhysics(frames[0].headWorld, frames[0].targetDir, frames[0].targetTip, settleDt)
      }

      const recorded: Quat[] = new Array(times.length)
      const passes = loops ? 2 : 1
      for (let pass = 0; pass < passes; pass++) {
        for (let i = 0; i < times.length; i++) {
          const f = frames[i]
          const dt = i > 0 ? Math.max(1 / 120, times[i] - times[i - 1]) : loops && pass > 0 ? Math.max(1 / 120, times[1] - times[0]) : 0
          const dir = dt > 0 ? stepPhysics(f.headWorld, f.targetDir, f.targetTip, dt) : tip.clone().sub(f.headWorld).normalize()
          const defl = Math.acos(Math.max(-1, Math.min(1, f.targetDir.dot(dir))))
          if (pass === passes - 1 && defl > maxDeflectionRad) {
            maxDeflectionRad = defl
            where = `${clip.getName()}:${bone.getName()}`
          }

          const dq = qbetween([f.targetDir.x, f.targetDir.y, f.targetDir.z], [dir.x, dir.y, dir.z])
          const baseQ: Quat = [f.baseWorldQ.x, f.baseWorldQ.y, f.baseWorldQ.z, f.baseWorldQ.w]
          const parentQ: Quat = [f.parentQ.x, f.parentQ.y, f.parentQ.z, f.parentQ.w]
          let localQ = qunit(qmul(qinv(parentQ), qmul(dq, baseQ)))
          if (i > 0) {
            const prev = recorded[i - 1]
            if (prev && prev[0] * localQ[0] + prev[1] * localQ[1] + prev[2] * localQ[2] + prev[3] * localQ[3] < 0) {
              localQ = [-localQ[0], -localQ[1], -localQ[2], -localQ[3]]
            }
          }
          recorded[i] = localQ
        }
      }

      // For looping clips, make the final frame match frame 0 cleanly over the last 3 frames.
      if (loops && recorded.length > 4) {
        const last = recorded.length - 1
        for (let k = 0; k < 3; k++) {
          const idx = last - (2 - k)
          const w = (k + 1) / 3
          const a = recorded[idx]
          const b = recorded[0]
          const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -w : w
          recorded[idx] = qunit([a[0] * (1 - w) + b[0] * s, a[1] * (1 - w) + b[1] * s, a[2] * (1 - w) + b[2] * s, a[3] * (1 - w) + b[3] * s])
        }
      }

      baked.set(bone, recorded)
      const values = new Float32Array(times.length * 4)
      for (let i = 0; i < times.length; i++) values.set(recorded[i], i * 4)
      const sampler = doc
        .createAnimationSampler()
        .setInput(timeAcc)
        .setOutput(doc.createAccessor().setType("VEC4").setArray(values).setBuffer(buffer))
        .setInterpolation("LINEAR")
      clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bone).setTargetPath("rotation").setSampler(sampler))
    }
    clipsBaked++
  }

  return {
    bones: bones.map((b) => b.getName()),
    clips: clipsBaked,
    maxDeflectionDeg: Math.round((maxDeflectionRad / RAD) * 10) / 10,
    where,
  }
}
