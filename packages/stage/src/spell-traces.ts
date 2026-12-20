// World-space ribbons with an incandescent edge and travelling glints. Palette reference:
// gokayfem/glsl-studies (MIT), vfx_palette/lib/10_arcane_portal_rift_vortex.glsl
// (see upstream credit.md and THIRD_PARTY_NOTICES.md). Geometry and shaders are original.
import * as THREE from "three"
import type { EffectEnd, Element } from "./effects"
import { marks } from "./spell-marks"

type Motion =
  | "fireball"
  | "flight"
  | "fissure"
  | "disk"
  | "wisps"
  | "fountain"
  | "wings"
  | "ripple"
  | "double"
  | "bloom"
  | "links"
  | "rise"
  | "dome"
  | "vortex"
  | "orbit"
  | "strike"
  | "cage"
  | "slice"
  | "tree"
  | "thorns"
  | "portal"
  | "column"
  | "wall"
  | "crown"
  | "fan"
  | "prism"
  | "pulse"
  | "spiral"
  | "wave"
  | "weave"
  | "flare"
  | "storm"
  | "scan"
  | "darts"

export interface SpellSignature {
  motion: Motion
  mark: keyof typeof marks
  count: number
}

const { sin, cos, PI } = Math
const turn = 2 * PI
const spectrum = ["#ff493c", "#ff9226", "#ffdd47", "#5aff91", "#30d9ff", "#617aff", "#de64ff"].map((c) => new THREE.Color(c))
const inks: Record<Element, [string, string]> = {
  arcane: ["#9962ff", "#53edff"],
  lightning: ["#448cff", "#b8ffff"],
  shadow: ["#8435ff", "#ff478a"],
  fire: ["#ff4617", "#ffb72f"],
  nature: ["#41dc70", "#dcfa5d"],
  radiant: ["#ffa42d", "#fff1a2"],
  frost: ["#50b8ff", "#b5fff8"],
}
type Point = [number, number, number]
type Path = (u: number) => Point

// Expand in view space so the strokes stay legible edge-on. The strip includes its own
// soft halo even with bloom disabled. One program for every path and every drawing.
const vertexShader = `
  attribute vec3 tangentDir;
  attribute vec4 pen;
  attribute vec3 ink;
  varying vec3 vInk;
  varying vec3 vPen;
  uniform float size;
  uniform vec4 sealCenter;
  varying vec2 vOffset;
  void main(){
    vec4 p = modelViewMatrix * vec4(position, 1.);
    vec3 d = mat3(modelViewMatrix) * tangentDir;
    vec2 side = vec2(-d.y,d.x) * inversesqrt(max(1.e-9,dot(d.xy,d.xy)));
    p.xy += side * pen.x * pen.y * size;
    // Project the gap into the seal's plane, leaving its engraving clear even
    // when a nearer orbit passes between it and the camera.
    vec3 center = (viewMatrix * vec4(sealCenter.xyz,1.)).xyz;
    vOffset = sealCenter.w > 0. ? p.xy * (center.z / min(-.01,p.z)) - center.xy : vec2(1.);
    vPen = pen.xzw;
    vInk = ink;
    gl_Position = projectionMatrix * p;
  }`
const fragmentShader = `
  varying vec2 vOffset;
  uniform float age;
  uniform float power;
  varying vec3 vInk;
  varying vec3 vPen;
  void main(){
    float x = abs(vPen.x);
    float t = age - vPen.z;
    float u = vPen.y;
    float write = smoothstep(0.,.18,t-u*.84);
    float taper = .32 + .68 * sin(3.14159*u);
    float w = x / taper;
    float aa = clamp(fwidth(w),.008,.48);
    float center = 1. - smoothstep(.1-aa,.15+aa,w);
    float glow = exp(-w*w*7.);
    float phase = fract(u - t * .68);
    float glint = 1. - smoothstep(.0,.095,abs(phase-.5));
    vec3 col = vInk * (glow*.66 + center*1.65) + vec3(.76,.87,1.) * center * .58;
    gl_FragColor = vec4(col * (.045+.955*smoothstep(.29,.53,length(vOffset))) * write * power * (.78 + glint * 2.25),1.);
  }`

// Compile all strokes in a layer into one indexed mesh. No allocations or path
// rebuilding during playback. Only transforms and the three scalar uniforms change.
export class Strokes {
  private positions: number[] = []
  private tangents: number[] = []
  private colors: number[] = []
  private pens: number[] = []
  private indices: number[] = []

  line(points: Point[], color: THREE.Color, width: number, delay = 0) {
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      const a = points[Math.max(0, i - 1)]
      const b = points[Math.min(points.length - 1, i + 1)]
      const k = this.positions.length / 3
      for (const side of [-1, 1]) {
        this.positions.push(...p)
        this.tangents.push(b[0] - a[0], b[1] - a[1], b[2] - a[2])
        this.colors.push(color.r, color.g, color.b)
        this.pens.push(side, width, i / (points.length - 1), delay)
      }
      if (i) this.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  mesh() {
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute("tangentDir", new THREE.Float32BufferAttribute(this.tangents, 3))
    g.setAttribute("ink", new THREE.Float32BufferAttribute(this.colors, 3))
    g.setAttribute("pen", new THREE.Float32BufferAttribute(this.pens, 4))
    g.setIndex(this.indices)
    const uniforms = { sealCenter: { value: new THREE.Vector4(0, 0, 0, 0) }, age: { value: 0 }, power: { value: 0 }, size: { value: 1 } }
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    material.forceSinglePass = true
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    // Draw after plumes in the pipeline’s soft layer. Keep hardware depth testing against the set.
    mesh.userData.vfxSoftDepth = true
    mesh.renderOrder = 16
    return mesh
  }
}

export function warmSpellTraces() {
  const strokes = new Strokes()
  strokes.line(
    [
      [0, 0, 0],
      [0, 0, 0],
    ],
    spectrum[0],
    0
  )
  return strokes.mesh()
}

export function spellTraces(cue: SpellSignature, from: EffectEnd, target: EffectEnd, el: Element, camera: THREE.Camera, mobile: boolean) {
  const { motion, mark, count: n } = cue
  const stone = el === "nature" && mark === "mountain"
  const [base, accent] = (stone ? ["#afa39e", "#ffd28c"] : inks[el]).map((c) => new THREE.Color(c))
  const root = new THREE.Group()
  root.name = "spell-traces"
  root.renderOrder = 16
  const yaw = Math.atan2(camera.position.x - target.at.x, camera.position.z - target.at.z)
  const floor = target.floor ?? 0
  const h = THREE.MathUtils.clamp(target.at.y - floor, 0.75, 1.55)
  root.position.set(target.at.x, floor, target.at.z)
  root.rotation.y = yaw
  const origin = from.at
    .clone()
    .sub(root.position)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw)
  const field = new Strokes()
  const seal = new Strokes()
  const steps = mobile ? 24 : 48
  const draw = (path: Path, color: THREE.Color, width = 0.055, delay = 0, segments = steps) =>
    field.line(
      Array.from({ length: segments + 1 }, (_, j) => path(j / segments)),
      color,
      width,
      delay
    )
  const emblem = (layer: Strokes, x: number, y: number, z: number, r: number, color: THREE.Color, delay: number) => {
    for (const [i, stroke] of marks[mark].entries()) {
      const points: Point[] = []
      for (let j = 0; j < stroke.length; j += 2) points.push([x + r * stroke[j], y + r * stroke[j + 1], z])
      layer.line(points, i === 0 ? color : accent, r * 0.178, delay + i * 0.015)
    }
  }
  const multi = motion === "double"
  const aboveHead = target.height ? target.height + 0.35 : 0
  // A figure's seal floats directly over them. Only bring the seal forward
  // when it could be hidden by the prop or scenery at a point on the set.
  const depth = target.height ? 0 : 0.39
  if (!multi) emblem(seal, 0, 0, 0, 0.33, accent, 0)
  const fullColor = motion === "prism" || (motion === "wall" && mark === "crystal") || (motion === "fan" && mark === "star")
  for (let i = 0; i < n; i++) {
    const f = i / n,
      a = turn * f,
      x = cos(a),
      z = sin(a),
      q = n > 1 ? (2 * i) / (n - 1) - 1 : 0
    const color = fullColor ? spectrum[i % spectrum.length] : i % 2 ? accent : base
    const delay = 0.25 * f
    const ring = (r: number, y: number, tilt: number) => draw((u) => [r * cos(turn * u), y + tilt * sin(turn * u), r * sin(turn * u)], color, 0.046, delay)
    switch (motion) {
      case "darts":
      case "scan":
        break // Dedicated travelling spells.
      case "double":
        emblem(
          field,
          q * 1.06,
          Math.max(h + 0.72, aboveHead) - 0.36 * q * q,
          0.44 - 0.46 * q * q,
          Math.min(0.33 - 0.06 * Math.abs(q), 0.87 / Math.max(1, n - 1)),
          color,
          delay
        )
        break
      case "disk":
        ring(0.86 + 0.1 * i, h - 0.13, 0)
        for (let j = 0; j < 4; j++) {
          const angle = a + (turn * j) / 4
          field.line(
            [
              [0.76 * cos(angle), h - 0.13, 0.76 * sin(angle)],
              [1.1 * cos(angle), h - 0.13, 1.1 * sin(angle)],
            ],
            accent,
            0.056
          )
        }
        break
      case "wisps": {
        const y = h + 0.1 + 0.23 * sin(a + 1)
        const cx = 0.98 * x,
          cz = 0.98 * z
        draw((u) => [cx + 0.1 * cos(turn * u), y + 0.1 * sin(turn * u), cz], accent, 0.11, delay)
        draw((u) => [cx + 0.16 * cos(turn * u), y, cz + 0.16 * sin(turn * u)], base, 0.067, delay)
        draw((u) => [0.98 * cos(a - u * 1.12), y - 0.32 * u, 0.98 * sin(a - u * 1.12)], color, 0.065, delay)
        break
      }
      case "fissure": {
        const r = 1.21 + 0.31 * sin(i * 4.7)
        const crack: Path = (u) => {
          const d = 0.12 * sin(34 * u + i * 7) * u
          return [u * r * x + z * d, 0.052, u * r * z - x * d]
        }
        draw(crack, color, 0.078, delay, 10)
        const [px, py, pz] = crack(0.7)
        field.line(
          [
            [px, py, pz],
            [px + 0.25 * z, py, pz - 0.25 * x],
            [px + 0.5 * z + 0.14 * x, py, pz - 0.5 * x + 0.14 * z],
          ],
          accent,
          0.057,
          delay + 0.4
        )
        break
      }
      case "wings":
        for (const s of [-1, 1]) {
          const reach = 1.27 - 0.54 * f
          draw(
            (u) => [s * (0.1 + reach * u), h + 0.22 + (0.59 - 1.24 * f) * u + 0.17 * sin(PI * u), 0.31 - 0.6 * u + 0.16 * sin(turn * u)],
            color,
            0.075,
            delay
          )
          draw((u) => [s * (0.1 + reach * u), h + 0.22 + (0.59 - 1.24 * f) * u - 0.14 * sin(PI * u), 0.31 - 0.6 * u], color, 0.032, delay)
        }
        break
      case "dome":
        draw((u) => [1.02 * x * cos((PI * u) / 2), 0.05 + (h + 0.96) * sin((PI * u) / 2), 1.02 * z * cos((PI * u) / 2)], color, 0.06, delay)
        if (!i) ring(1.02, 0.08, 0)
        break
      case "cage": {
        const b = a + turn / n,
          y = h + 0.98
        field.line(
          [
            [x, 0.05, z],
            [x, y - 0.23, z],
            [0.79 * x, y, 0.79 * z],
            [0.79 * cos(b), y, 0.79 * sin(b)],
            [cos(b), y - 0.23, sin(b)],
          ],
          color,
          0.052,
          delay
        )
        if (!i) {
          ring(1, 0.27, 0)
          ring(1, h + 0.17, 0)
        }
        break
      }
      case "rise":
      case "column": {
        const r = motion === "rise" ? 0.65 : 0.39 + 0.31 * (i % 2)
        draw(
          (u) => {
            const v = motion === "rise" ? u : 1 - u
            return [r * cos(a + v * 0.64), 0.06 + v * (h + 1.25 - 0.36 * (i % 2)), r * sin(a + v * 0.64)]
          },
          color,
          0.085,
          delay
        )
        if (!i) ring(0.71, h + 0.79, 0)
        break
      }
      case "ripple":
        ring(0.45 + f * 1.04, 0.06 + 0.19 * (1 - f), 0)
        break
      case "orbit": {
        const t = PI * f + 0.34
        draw(
          (u) => [
            0.97 * cos(turn * u) * cos(t) - 0.58 * sin(turn * u) * sin(t),
            h + 0.17 + 0.97 * cos(turn * u) * sin(t) + 0.58 * sin(turn * u) * cos(t),
            0.6 * sin(turn * u),
          ],
          color,
          0.047,
          delay
        )
        break
      }
      case "portal": {
        const r = 0.72 + f * 0.46
        draw((u) => [r * cos(turn * u + a), h + 0.08 + 1.02 * r * sin(turn * u + a), -0.36 + 0.15 * sin(a + turn * u * 3)], color, 0.056, delay)
        for (let j = 0; j < 3; j++) {
          const ang = a + (j * turn) / 3
          draw((u) => [(1.16 + 0.13 * u) * cos(ang), h + 0.08 + (1.18 + 0.14 * u) * sin(ang), -0.36], accent, 0.05, delay, 2)
        }
        break
      }
      case "crown":
        draw((u) => [0.87 * cos(a + (turn * u) / n), h + 0.14 + 0.51 * Math.abs(2 * u - 1), 0.87 * sin(a + (turn * u) / n)], color, 0.064, delay, 8)
        if (!i) {
          ring(0.86, h + 0.05, 0)
          ring(0.86, h - 0.06, 0)
        }
        break
      case "weave":
      case "spiral":
      case "vortex": {
        const spin = motion === "weave" && i % 2 ? -1 : 1
        draw(
          (u) => {
            const t = a + spin * u * turn * (motion === "vortex" ? 1.35 : 0.84)
            const r = motion === "vortex" ? 1.25 * (1 - u) + 0.08 : 0.52 + 0.32 * sin(PI * u)
            return [r * cos(t), 0.08 + (h + 0.82) * u, r * sin(t)]
          },
          color,
          0.055,
          delay
        )
        break
      }
      case "tree":
      case "thorns": {
        const branch = motion === "tree"
        const trunk: Path = (u) => {
          const r = branch ? 0.35 + 0.72 * u * u : 0.86 + 0.17 * sin(u * 5 + i)
          const t = a + 0.54 * sin(PI * u)
          return [r * cos(t), 0.04 + (h + 0.93 - 0.49 * (i % 2)) * u, r * sin(t)]
        }
        draw(trunk, color, 0.091, delay)
        for (const u of [0.33, 0.59, 0.78]) {
          const [px, py, pz] = trunk(u)
          field.line([[px, py, pz], [px + 0.31 * z, py + (branch ? 0.23 : 0.16), pz - 0.31 * x], trunk(u + 0.07)], accent, 0.045, u * 0.66)
        }
        break
      }
      case "wall": {
        if (mark === "mountain" || mark === "cube") {
          // Stagger the joints. The wall rises just behind the target.
          const y = 0.05 + i * 0.285,
            z = -0.32
          const edge = 1.21
          const step = mark === "mountain" ? 0.63 : 1.21
          field.line(
            [
              [-edge, y, z],
              [edge, y, z],
              [edge, y + 0.285, z],
              [-edge, y + 0.285, z],
              [-edge, y, z],
            ],
            color,
            0.054,
            delay
          )
          for (let j = -edge + (i % 2 ? step / 2 : step); j < edge - 0.05; j += step) {
            field.line(
              [
                [j, y, z],
                [j, y + 0.285, z],
              ],
              accent,
              0.054,
              delay
            )
          }
          break
        }
        const px = q * 1.11,
          y = h + 0.85 - 0.23 * Math.abs(q) + 0.13 * sin(i * 5)
        const bend = el === "fire" || (el === "frost" && mark === "feather")
        const path: Path = (u) => [px + (bend ? 0.09 * sin(8 * u + i) : 0), 0.04 + u * y, 0.14 + 0.41 * q * q]
        draw(path, color, 0.103, delay)
        for (const side of [-1, 1]) field.line([path(0.1), [px + 0.115 * side, y * 0.81, 0.14 + 0.41 * q * q], path(1)], color, 0.043, delay)
        if (mark === "leaf") for (const u of [0.26, 0.49, 0.7]) field.line([path(u), [px + 0.19, y * u + 0.23, 0.44], path(u + 0.06)], accent, 0.055, delay)
        break
      }
      case "storm":
      case "strike": {
        const storm = motion === "storm"
        const dx = q * (storm ? 1.05 : 0.67)
        if (el === "lightning") {
          const path: Path = (u) => [
            dx + (1 - u) * 0.39 * sin(i * 4.7 + 1) + 0.11 * sin(29 * u + 13 * i) + 0.05 * cos(57 * u + i),
            2.45 - u * (1.48 + 0.86 * (0.5 + 0.5 * cos(i * 7.2))),
            0.25 + 0.59 * sin(i * 4.2),
          ]
          const onset = 0.31 * (1 + sin(i * 4))
          draw(path, color, 0.082, onset, 23)
          const [px, py, pz] = path(0.38)
          const f = i % 2 ? 1 : -1
          field.line(
            [
              [px, py, pz],
              [px + 0.26 * f, py - 0.13, pz],
              [px + 0.21 * f, py - 0.19, pz],
              [px + 0.4 * f, py - 0.42, pz],
            ],
            color,
            0.045,
            onset + 0.31
          )
          break
        }
        draw(
          (u) => [dx + (1 - u) * (storm ? 0.43 : 0.22 * q), (storm ? 2.5 : h + 1.35) - u * (storm ? 2.43 : 1.27), 0.32 + 0.48 * sin(i * 4.2)],
          color,
          storm ? 0.096 : 0.074,
          delay,
          18
        )
        break
      }
      case "slice":
        draw((u) => [(u - 0.5) * 2.14, h + q * 0.99 * (u - 0.45) + 0.24 * sin(PI * u), 0.78 - 0.61 * q * q + 0.23 * sin(PI * u)], color, 0.11, delay)
        break
      case "pulse":
        draw((u) => [(0.32 + 0.8 * f) * cos(turn * u), h + 0.19 + (0.32 + 0.8 * f) * sin(turn * u), -0.15 + 0.34 * f], color, 0.052, 0.52 * f)
        break
      case "wave":
        draw((u) => [(u - 0.5) * 2.47, 0.22 + f * 1.48 + 0.19 * sin(turn * u + f * 4), 0.5 * cos(turn * u + f * 3) + 0.11], color, 0.084, delay)
        break
      case "fountain":
        draw((u) => [(0.16 + u) * x, 0.36 + u * (1 - u) * (5.6 + 0.74 * sin(i * 3)), (0.16 + u) * z], color, 0.073, delay)
        break
      case "bloom":
        draw(
          (u) => {
            const r = 0.47 * (1 - cos(turn * u)),
              t = a + 0.33 * sin(turn * u)
            return [r * cos(t), h - 0.64 + r * 1.19 + 0.25 * sin(turn * u), r * sin(t)]
          },
          color,
          0.065,
          delay
        )
        break
      case "fan":
      case "links": {
        const linked = motion === "links"
        const reverse = linked && el === "shadow" && mark === "heart"
        const self = Math.hypot(origin.x, origin.z) < 0.2
        draw(
          (u) => {
            const v = reverse ? 1 - u : u
            const r = linked ? 0.27 * sin(PI * v) : v * 0.87
            const t = a + turn * v
            return [
              (self ? -1.1 : origin.x) * (1 - v) + r * cos(t) * 0.17,
              origin.y * (1 - v) + h * v + r * (linked ? cos(t) : q),
              origin.z * (1 - v) + r * sin(t),
            ]
          },
          color,
          linked ? 0.052 : 0.102,
          delay
        )
        break
      }
      case "flight":
      case "flare":
      case "prism": {
        const radius = motion === "flight" ? 0.79 : 1.16
        draw(
          (u) => {
            const t = a + (motion === "prism" ? u * 1.24 : 0)
            const r = (0.22 + 0.78 * u) * radius
            return [r * cos(t), h + 0.13 + r * sin(t), 0.43 + 0.32 * sin(2 * a + u * PI)]
          },
          color,
          0.088,
          delay
        )
        break
      }
    }
  }
  const body = field.mesh(),
    glyph = seal.mesh()
  root.add(body, glyph)
  const turns = ["wisps", "orbit", "vortex", "spiral", "crown", "weave", "dome", "bloom", "cage"].includes(motion)
  const expands = ["pulse", "ripple", "flare", "prism", "fountain", "flight"].includes(motion)
  const grows = ["rise", "thorns", "tree", "wall", "column"].includes(motion)
  const fall = motion === "storm" || motion === "strike"
  const update = (t: number) => {
    const open = 1 - (1 - Math.min(1, t * 2.8)) ** 3
    const fade = Math.min(1, t * 9) * Math.min(1, (1 - t) * 2.6) ** 2
    const radius = expands ? 0.42 + 0.51 * open + 0.16 * t : turns ? 0.54 + 0.46 * open : 1
    body.scale.set(radius, grows ? 0.18 + 0.82 * open : expands && motion !== "ripple" ? radius : 1, radius)
    if (turns) body.rotation.y = t * (motion === "vortex" ? -2.8 : motion === "wisps" ? 4.1 : 1.42)
    if (fall) body.position.y = 0.98 - 2.1 * t
    if (motion === "wave") body.position.z = 1.5 * t - 0.59
    if (multi) body.scale.x = 0.12 + 0.88 * open
    const lift = motion === "crown" ? 0.96 : (motion === "pulse" || motion === "prism" || motion === "flare") && el !== "shadow" ? 0.31 : 0.61
    glyph.position.set(0, Math.max(h + lift, aboveHead) + 0.15 * t, depth)
    if (!multi) body.material.uniforms.sealCenter.value.set(root.position.x + sin(yaw) * depth, floor + glyph.position.y, root.position.z + cos(yaw) * depth, 1)
    glyph.scale.setScalar(0.71 + 0.29 * open + 0.04 * sin(12 * t))
    for (const mesh of root.children as (typeof body)[]) {
      const pen = mesh.material.uniforms
      pen.age.value = (mesh === body ? 4.3 : 3.9) * t
      pen.size.value = (0.76 + 0.24 * open) * (mobile ? 1.2 : 1)
      pen.power.value = fade * (mesh === body ? (multi ? 1.6 : 0.89) : 1.68)
    }
  }
  return { root, update }
}

// The existing bolt carries the hot head. Its wake lingers briefly after contact.
// Follow the same ballistic arc as Effects.spellBolt, including elevation changes.
export function boltWake(from: EffectEnd, to: EffectEnd, el: Element, travel: number) {
  const paths = new Strokes()
  const [base, accent] = inks[el].map((c) => new THREE.Color(c))
  const d = Math.max(0.2, from.at.distanceTo(to.at))
  for (const i of [-1, 0, 1]) {
    paths.line(
      Array.from({ length: 41 }, (_, j): Point => {
        const u = j / 40
        const p = from.at.clone().lerp(to.at, u)
        const wave = i * 0.087 * sin(u * PI)
        return [p.x, p.y + 4 * u * (1 - u) * d * 0.055 + wave * cos(u * turn), p.z + wave * sin(u * turn)]
      }),
      i ? base : accent,
      i ? 0.04 : 0.076
    )
  }
  const mesh = paths.mesh()
  const update = (elapsed: number) => {
    mesh.material.uniforms.age.value = elapsed / travel
    mesh.material.uniforms.power.value = 0.94 * Math.max(0, 1 - Math.max(0, elapsed - travel) / 0.74)
  }
  return { mesh, update }
}
