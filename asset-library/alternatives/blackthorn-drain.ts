import type { Stage } from "@d20/stage"
import { emitStageDiagnostic, errorDetails } from "@d20/stage/diagnostics"
import { loadModel } from "@d20/stage/figures/gltf"
import { served } from "@d20/stage/served"
import * as THREE from "three"
import { disposeObject } from "../hero-props"

// A strand laid round the top rail. The runner starts on the gravel below the
// rail. Only the free end changes length as the guards recover the rope.
export async function escapeRope(file: string) {
  const group = new THREE.Group()
  group.position.set(17.2, 6.39, -15.06)
  const hemp = await new THREE.TextureLoader().loadAsync(served(file))
  hemp.colorSpace = THREE.SRGBColorSpace
  hemp.wrapS = hemp.wrapT = THREE.RepeatWrapping
  hemp.repeat.set(18, 1)
  hemp.anisotropy = 4
  const rope = new THREE.MeshStandardMaterial({ color: 0xffeac2, emissive: 0x70502c, emissiveIntensity: 0.54, roughness: 0.87, map: hemp, bumpMap: hemp, bumpScale: 0.015 })
  const path: THREE.Vector3[] = []
  for (let i = 0; i <= 64; i++) {
    const a = i * Math.PI / 8
    path.push(new THREE.Vector3(i * 0.004 - 0.23, Math.sin(a) * 0.106, Math.cos(a) * 0.106))
  }
  path.push(new THREE.Vector3(-0.08, -0.094, 0.19), new THREE.Vector3(0, -0.16, 0.27))
  const core = new THREE.CatmullRomCurve3(path)
  const frames = core.computeFrenetFrames(512, false)
  for (let i = 0; i < 3; i++) {
    const strand = frames.normals.map((n, j) => {
      const a = (j / 512 * 39 + i / 3) * 2 * Math.PI
      return core.getPointAt(j / 512).addScaledVector(n, 0.016 * Math.cos(a))
        .addScaledVector(frames.binormals[j], 0.016 * Math.sin(a))
    })
    const twist = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand), 640, 0.016, 8)
    group.add(new THREE.Mesh(twist, rope))
  }
  const hitch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.23, 0, 0.093), new THREE.Vector3(-0.25, 0.10, 0.075),
    new THREE.Vector3(-0.15, 0.152, 0), new THREE.Vector3(0.025, 0.092, -0.117),
    new THREE.Vector3(0.055, -0.025, -0.09), new THREE.Vector3(-0.01, -0.12, 0.09),
  ])
  const knot = new THREE.Mesh(new THREE.TubeGeometry(hitch, 60, 0.026, 10), rope)
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.031, 6.25, 10).translate(0, -3.125, 0), rope)
  tail.position.set(0, -0.16, 0.27)
  tail.rotation.set(-0.036, 0, -0.032)
  group.add(knot, tail)
  return { group, tail }
}

// Irregular runners and folded, pointed leaves. Keep the central half of the
// mouth clear even when the lid is vertical.
function garden(root: THREE.Group) {
  let seed = 2701
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const stems = new THREE.MeshStandardMaterial({ color: 0x443427, roughness: 0.94 })
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 192
  const ctx = canvas.getContext("2d")!
  const outline = new Path2D("M96 35 Q72 2 30 15 L35 48 L4 81 Q35 86 56 80 L42 111 Q74 110 96 187 Q111 121 152 101 L132 80 Q160 82 189 66 L153 42 L165 8 Q120 6 96 35")
  ctx.clip(outline)
  const tone = ctx.createLinearGradient(20, 110, 180, 20)
  tone.addColorStop(0, "#618063")
  tone.addColorStop(0.5, "#a8b778")
  tone.addColorStop(1, "#799253")
  ctx.fillStyle = tone
  ctx.fillRect(0, 0, 192, 192)
  ctx.strokeStyle = "#e7e1a190"
  ctx.lineWidth = 2.6
  ctx.stroke(new Path2D("M96 35 Q90 84 96 182 M94 61 L29 19 M94 63 L159 16 M93 73 L9 79 M93 72 L185 66 M94 91 L44 108 M94 88 L150 100"))
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = i % 2 ? "#15190235" : "#ffd79425"
    ctx.fillRect(random() * 192, random() * 192, 2, 2)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const blade = new THREE.PlaneGeometry(1, 1, 4, 3).translate(0, -0.32, 0)
  const pos = blade.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -0.35 * Math.abs(pos.getX(i)) + 0.18 * pos.getY(i) ** 2)
  blade.computeVertexNormals()
  const leaves = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({
    map, side: THREE.DoubleSide, roughness: 0.68, alphaTest: 0.44,
  }), 6400)
  const t = new THREE.Object3D()
  let count = 0
  for (let i = 0; i < 32; i++) {
    const z = -16 + i * 0.46
    const drape = Math.abs(z + 9.4) > 0.87 && Math.abs(z + 9.4) < 2.2
    const points = Array.from({ length: 10 }, (_, k) => new THREE.Vector3(
      25.55 - random() * 0.15 - (drape && k > 6 ? (k - 6) * 0.66 : 0),
      0.13 + Math.max(0, 6 - k) * 0.58, z + 0.22 * Math.sin(k + i)))
    const curve = new THREE.CatmullRomCurve3(points)
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.025, 5), stems))
    for (let j = 0; j < 195; j++) {
      const u = random() * (drape ? 1 : 0.68)
      t.position.copy(curve.getPoint(u))
      t.position.z += random() * 0.46 - 0.23
      t.position.x -= random() * 0.12
      t.rotation.set(u > 0.68 ? -1.5 : random() - 0.6, -1.5 + random() - 0.5, random() * 2 - 1)
      t.scale.setScalar(0.06 + random() * 0.19)
      t.updateMatrix()
      leaves.setMatrixAt(count, t.matrix)
      leaves.setColorAt(count++, new THREE.Color().setHSL(0.19 + random() * 0.21, 0.42, 0.41 + random() * 0.45))
    }
  }
  leaves.count = count
  root.add(leaves)
  // Grade the crushed stone more densely along the edges of the walk.
  const chips = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), 4500)
  count = 0
  for (let i = 0; i < 4500; i++) {
    const lane = i < 1800
    const x = lane ? 18 + Math.sin(random() * 6.28) * 1.07 : 16.95 + random() * 8.7
    const z = lane ? -6.9 + random() * 23.8 : -14.86 + random() * 7.86
    if (Math.abs(x - 23.8) < 1 && Math.abs(z + 9.4) < 0.82) continue
    const worn = Math.abs(x - 18) < 0.68 || (x > 18.68 && x < 22.86 && z > -10.32 && z < -8.84)
    t.position.set(x, worn ? 0.033 : lane ? 0.019 : 0.027, z)
    t.rotation.set(0, random() * 6.28, 0)
    const r = 0.006 + random() * 0.019
    t.scale.set(r, r * 0.31, r * 0.67)
    t.updateMatrix()
    chips.setMatrixAt(count, t.matrix)
    chips.setColorAt(count++, new THREE.Color().setHSL(0.105, 0.11, 0.034 + random() * 0.21))
  }
  chips.count = count
  root.add(chips)
  return [leaves, chips]
}

export async function installDrain(stage: Stage, file: string, hemp: string) {
  const id = stage.staging?.id.split("/").pop()
  const chase = id === "the-chase"
  const hunt = id === "the-hunt-for-the-assassin"
  const root = new THREE.Group()
  root.name = "blackthorn-drain"
  const instances = garden(root)
  const hinge = new THREE.Group()
  hinge.name = "grate-hinge"
  hinge.position.set(24.5, 0.112, -9.4)
  try {
    const lid = (await loadModel(served(file))).scene
    lid.position.set(-0.7, -0.062, 0)
    lid.traverse(m => { if (m instanceof THREE.Mesh) m.receiveShadow = true })
    hinge.add(lid)
  } catch (err) {
    const details = errorDetails(err)
    emitStageDiagnostic({
      category: /wasm|webassembly/i.test(details.message) ? "wasm_init" : /meshopt/i.test(details.message) ? "meshopt_decode" : "asset_load",
      code: "SET_PROP_FALLBACK",
      severity: "warning",
      source: "stage.set.blackthorn-drain",
      message: details.message,
      assetPath: file,
      stack: details.stack,
      recoverable: true,
    })
    console.warn(`[blackthorn-drain] failed to load ${file}, using fallback grate:`, err)
    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.06, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x3a3b3e, metalness: 0.72, roughness: 0.45 })
    )
    fallback.position.set(-0.7, -0.03, 0)
    fallback.receiveShadow = true
    hinge.add(fallback)
  }
  root.add(hinge)
  const rope = chase ? await escapeRope(hemp) : null
  if (rope) root.add(rope.group)
  if (hunt) {
    const stair = new THREE.PointLight(0xa9ccff, 0.62, 1.85)
    stair.position.set(23.51, 0.39, -9.4)
    root.add(stair)
  }
  const seal = new THREE.Group()
  const light = new THREE.PointLight(0x5faaff, 0, 2.9)
  light.position.set(23.62, 0.62, -9.4)
  const ward = new THREE.MeshBasicMaterial({ color: 0x71ccff, transparent: true, depthWrite: false })
  const lines: THREE.Vector3[] = []
  for (const side of [-1, 1]) for (let i = -6; i <= 6; i++) {
    const x = 23.8 + i * 0.103, z = -9.4 + side * 0.63
    const p = (a: number, b: number) => new THREE.Vector3(x + a, 0.104, z + b)
    lines.push(p(0, -0.066), p(0, 0.066), p(-0.035, -0.014), p(0, -0.049), p(0, i % 2 ? 0.043 : -0.01), p(0.036, 0.009))
  }
  // Catch a thread of blue on the upper edge of each iron bar.
  for (let i = -5; i <= 5; i++) {
    const x = 23.78 + 0.13 * i
    lines.push(new THREE.Vector3(x, 0.112, -9.83), new THREE.Vector3(x, 0.112, -8.97))
  }
  seal.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), ward), light)
  if (chase || hunt) root.add(seal)
  stage.world.add(root)
  const runner = stage.cast.find(c => c.id === "covenant-assassin")
  let wasFleeing = false
  let opened = false, angle = 0, time = 0, haul = 1
  const update = (dt: number) => {
    time += dt
    const fleeing = chase && runner && stage.isOnStage(runner.id)
    // Illustrated cards cross the path during a camera dip and are taken off
    // before the next frame. A skipped exit leaves the runner at the start.
    if (wasFleeing && !fleeing && runner && runner.x > 23 && dt) angle = 1
    wasFleeing = !!fleeing
    const lifting = fleeing && runner.x > 21
    const target = opened || lifting ? 1 : 0
    const speed = dt ? dt * (hunt ? 0.76 : lifting ? 2.3 : 1.8) : 1
    angle += THREE.MathUtils.clamp(target - angle, -speed, speed)
    hinge.rotation.z = -1.78 * THREE.MathUtils.smoothstep(angle, 0, 1)
    seal.visible = !fleeing && angle < 0.4
    ward.opacity = (1 - Math.min(1, angle / 0.4)) * (0.85 + Math.sin(time * 3) * 0.14)
    light.intensity = ward.opacity * 5.1
    if (rope) {
      const up = stage.cast.some(c => c !== runner && (c.y ?? 0) > 4 && c.z <= -15 && stage.isOnStage(c.id))
      haul = up ? 1 : Math.max(0, haul - (dt ? dt * 0.65 : 1))
      rope.group.visible = haul > 0
      rope.tail.scale.y = haul
    }
  }
  stage.scenery = {
    update,
    ...(hunt ? {
      cue: "The grate grinds open",
      setReached(past: boolean, animate: boolean) {
        opened = past
        if (!animate || !stage.motion) update(0)
      },
    } : {}),
  }
  update(0)
  return () => {
    stage.scenery = undefined
    root.removeFromParent()
    for (const mesh of instances) mesh.dispose()
    disposeObject(root)
    if (!seal.parent) disposeObject(seal)
  }
}
