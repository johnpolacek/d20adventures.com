import * as THREE from "three"
import type { TierName } from "./quality"
import type { SetSpec } from "./spec/set"
import { DEPTH_FADE_GLSL, scaleCount, sharedVfxDepthUniforms } from "./spell-vfx"
import { sharedVfxAtlas } from "./vfx-textures"
import { TAU } from "./kit/geometry"
import type { Rand } from "./kit/rng"
import { type SharedUniforms, stageMaterial } from "./materials/atmosphere"

export type LifeUpdate = (t: number) => void
export interface Disposable {
  dispose: () => void
}

// Rooks wheel around the towers on long, lazy circuits.
export function birds(
  root: THREE.Object3D,
  shared: SharedUniforms,
  rand: Rand,
  o: { count: number; center: [number, number]; spread: [number, number]; radius: [number, number]; height: [number, number] }
): LifeUpdate & Disposable {
  const n = o.count
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.25, -0.9, 0.12, -0.1, 0, 0, -0.2, 0, 0, 0.25, 0.9, 0.12, -0.1, 0, 0, -0.2], 3))
  g.setAttribute("wing", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0], 1))
  g.computeVertexNormals()
  const m = stageMaterial(new THREE.MeshBasicMaterial({ color: "#2a2220", side: THREE.DoubleSide }), shared, "birds", (s) => {
    s.uniforms.uTime = shared.time
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float wing; uniform float uTime;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .21;\ntransformed.y += wing * sin(uTime * 9.0 + ph) * .55;")
  })
  const mesh = new THREE.InstancedMesh(g, m, n)
  mesh.frustumCulled = false
  mesh.name = "birds"
  root.add(mesh)
  const [cx, cz] = o.center
  const flock = Array.from({ length: n }, () => ({
    cx: cx + rand(-o.spread[0], o.spread[0]),
    cz: cz + rand(-o.spread[1], o.spread[1]),
    r: rand(o.radius[0], o.radius[1]),
    y: rand(o.height[0], o.height[1]),
    w: rand(0.05, 0.12) * (rand() < 0.5 ? -1 : 1),
    ph: rand(0, TAU),
    s: rand(0.6, 1.1),
  }))
  const d = new THREE.Object3D()
  const update = ((t: number) => {
    flock.forEach((b, i) => {
      const a = b.ph + t * b.w
      d.position.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(a * 2.3) * 3, b.cz + Math.sin(a) * b.r * 0.6)
      d.rotation.set(0, -a + (b.w > 0 ? 0 : Math.PI), Math.sin(a * 3) * 0.2)
      d.scale.setScalar(b.s)
      d.updateMatrix()
      mesh.setMatrixAt(i, d.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }) as LifeUpdate & Disposable
  update.dispose = () => {
    g.dispose()
    m.dispose()
    mesh.dispose()
  }
  return update
}

// Dust hanging in the sunlit air. With `pulse` the motes are fireflies: each wanders on its own and its light comes
// and goes, most of them dark at any moment.
export function dust(
  root: THREE.Object3D,
  shared: SharedUniforms,
  rand: Rand,
  o: { count: number; box: [number, number, number, number, number, number]; color?: string; pulse?: boolean }
): LifeUpdate & Disposable {
  const [x0, y0, z0, x1, y1, z1] = o.box
  const p = new Float32Array(o.count * 3)
  for (let i = 0; i < o.count; i++) p.set([rand(x0, x1), rand(y0, y1), rand(z0, z1)], i * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(p, 3))
  if (o.pulse) {
    const phase = new Float32Array(o.count)
    for (let i = 0; i < o.count; i++) phase[i] = rand()
    g.setAttribute("phase", new THREE.BufferAttribute(phase, 1))
  }
  const c = document.createElement("canvas")
  c.width = c.height = 32
  const x = c.getContext("2d")!
  const r = x.createRadialGradient(16, 16, 0, 16, 16, 16)
  r.addColorStop(0, "#fff3dc")
  r.addColorStop(1, "#fff3dc00")
  x.fillStyle = r
  x.fillRect(0, 0, 32, 32)
  const tex = new THREE.CanvasTexture(c)
  // Motes right beside the lens would bloom into discs; keep every mote a speck.
  const m = stageMaterial(
    new THREE.PointsMaterial({ size: 0.09, map: tex, transparent: true, opacity: o.pulse ? 1 : 0.5, depthWrite: false, color: o.color ?? "#ffe2b0", blending: THREE.AdditiveBlending }),
    shared,
    o.pulse ? "dust-pulse" : "dust",
    (s) => {
      s.vertexShader = s.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\ngl_PointSize = min(gl_PointSize, 5.0);")
      if (!o.pulse) return
      s.uniforms.uTime = shared.time
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float phase; uniform float uTime; varying float vLit;").replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed += vec3(sin(uTime * .31 + phase * 31.0), sin(uTime * .23 + phase * 17.0) * .35, cos(uTime * .27 + phase * 23.0)) * .6;
vLit = smoothstep(.35, .95, sin(uTime * (.5 + phase * .9) + phase * 40.0));`
      )
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vLit;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vLit;")
    }
  )
  const pts = new THREE.Points(g, m)
  pts.name = "dust"
  root.add(pts)
  const update = ((t: number) => {
    if (o.pulse) return
    pts.position.y = Math.sin(t * 0.2) * 0.3
    pts.rotation.y = Math.sin(t * 0.03) * 0.02
  }) as LifeUpdate & Disposable
  update.dispose = () => {
    g.dispose()
    m.dispose()
    tex.dispose()
  }
  return update
}

// Seed once at the largest budget. Tier changes only adjust the draw range.
// A source is repeated round-robin so even the smallest tier lights every fire.
type Layer = LifeUpdate & Disposable & { points: THREE.Points; budget: (tier: TierName) => void }
type Source = readonly [number, number, number]
type Focus = () => { x: number; y: number; z: number }

function air(
  root: THREE.Object3D, rand: Rand, name: string, count: number, sources: readonly Source[],
  material: THREE.ShaderMaterial, tick: LifeUpdate
): Layer {
  const n = scaleCount(count, "ultra", 1)
  const seed = new Float32Array(n * 4)
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < seed.length; i++) seed[i] = rand()
  for (let i = 0; i < n; i++) pos.set(sources[i % sources.length], i * 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute("seed", new THREE.BufferAttribute(seed, 4))
  const points = new THREE.Points(geometry, material)
  points.name = name
  points.renderOrder = 9
  points.frustumCulled = false
  root.add(points)
  const budget = (tier: TierName) => geometry.setDrawRange(0, scaleCount(count, tier, 1))
  budget("high")
  return Object.assign(tick, {
    points, budget,
    dispose() {
      points.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  })
}

// Rising, swaying embers adapted from The Lost Storm (MIT). A local fire has
// fixed sources. A wide field wraps around the shot's focus as the camera moves.
export function embers(
  root: THREE.Object3D, rand: Rand,
  o: { count: number; span?: number; height?: number; center?: Source; sources?: readonly Source[]; color?: string },
  focus?: Focus,
  beforeVfx = { value: false }
): Layer {
  const uTime = { value: 0 }
  const uFocus = { value: new THREE.Vector3(...(o.center ?? [0, 0.05, 0] as const)) }
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedVfxDepthUniforms(), uBeforeVfx: beforeVfx,
      uTime, uFocus, uSpan: { value: o.span ?? 14 }, uHeight: { value: o.height ?? 6 },
      uColor: { value: new THREE.Color(o.color ?? "#ff7a2a") }, uLocal: { value: !!o.sources },
    },
    vertexShader: /* glsl */ `
attribute vec4 seed;
uniform float uTime, uSpan, uHeight;
uniform vec3 uFocus;
uniform bool uLocal, uBeforeVfx;
varying float vAlpha;
varying vec3 vStreak;
void main() {
  float speed = 0.55 * (0.6 + seed.w * 0.8);
  float rise = fract(seed.y + uTime * speed / uHeight);
  float rate = 0.7 * (0.5 + seed.w);
  float phase = uTime * rate + seed.z * 6.2832;
  float sway = sin(phase);
  vec3 at = uLocal ? position : uFocus;
  vec2 shift = vec2(1.0, -0.6) * sway;
  vec2 offset = uLocal ? (seed.xz - 0.5 + shift * rise * 0.18) * uSpan
    : (fract(seed.xz + (shift * 0.45 - uFocus.xz) / uSpan + 0.5) - 0.5) * uSpan;
  at.xz += offset;
  at.y += rise * uHeight;
  vec2 reach = abs(offset) / (uSpan * 0.5);
  float edge = 1.0 - smoothstep(0.68, 1.0, max(reach.x, reach.y));
  float life = smoothstep(0.0, 0.12, rise) * (1.0 - smoothstep(0.55, 1.0, rise));
  vAlpha = edge * life * (0.65 + 0.35 * sin(uTime * 5.5 * (0.7 + seed.w) + seed.x * 40.0));
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = clamp((uLocal ? 24.0 : 46.8) * (0.6 + seed.w * 0.8) / max(0.1, -view.z), 1.0, uLocal ? 5.0 : 8.0);
  // Differentiate the sway and rise, ignoring the wrap at rebirth. Include
  // perspective so motion along the line of sight stays round.
  float drift = rate * cos(phase);
  drift = uLocal ? .18 * uSpan * (drift * rise + sway * speed / uHeight) : .45 * drift;
  vec3 vel = mat3(modelViewMatrix) * vec3(drift, speed, -.6 * drift);
  vec2 axis = vel.xy + view.xy * vel.z / max(.1, -view.z);
  float motion = length(axis);
  float stretch = uBeforeVfx ? 1.0 : 1.0 + min(2.6, motion * 3.5);
  vStreak = vec3(motion > .0001 ? axis / motion : vec2(0., 1.), stretch);
  gl_PointSize *= stretch;
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: DEPTH_FADE_GLSL + /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying vec3 vStreak;
void main() {
  vec2 q = (gl_PointCoord - .5) * vec2(1., -1.);
  vec2 axis = vStreak.xy;
  float along = dot(q, axis);
  float across = dot(q, vec2(-axis.y, axis.x)) * vStreak.z;
  float a = (1.0 - smoothstep(0.0, .5, length(vec2(along, across)))) * vAlpha;
  if (vStreak.z > 1.0) {
    a *= (.85 + .65 * along) * smoothstep(0., .12, vfxSceneDepthDiff());
  }
  gl_FragColor = vec4(uColor * 2.4 * a, a);
}`,
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  })
  const layer = air(root, rand, "embers", o.count, o.sources ?? [[0, 0, 0]], m, (t) => {
    uTime.value = t
    if (!o.center && !o.sources && focus) {
      const f = focus()
      uFocus.value.set(f.x, Math.max(0.05, f.y - 1), f.z)
    }
  })
  if (o.sources) {
    layer.points.userData.vfxSoftDepth = true
    const bounds = new THREE.Box3()
    for (const source of o.sources) bounds.expandByPoint(new THREE.Vector3(...source))
    bounds.max.y += o.height ?? 6
    layer.points.geometry.boundingSphere = bounds.expandByScalar(o.span ?? 14).getBoundingSphere(new THREE.Sphere())
    layer.points.frustumCulled = true
  }
  return layer
}

type Life = SetSpec["life"]
export function smoke(root: THREE.Object3D, rand: Rand, o: NonNullable<Life["smoke"]>): Layer {
  const uTime = { value: 0 }
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedVfxDepthUniforms(), uTime, uPuff: { value: sharedVfxAtlas().smokePuff },
      uSpan: { value: o.span }, uHeight: { value: o.height }, uOpacity: { value: o.opacity ?? 0.18 },
    },
    vertexShader: /* glsl */ `
attribute vec4 seed;
uniform float uTime, uSpan, uHeight, uOpacity;
varying vec3 vSmoke;
void main() {
  float t = fract(seed.x + uTime * (0.29 + 0.22 * seed.y) / uHeight);
  float phase = seed.w * 6.283 + t * 3.2;
  vec3 p = position;
  p.xz += uSpan * ((seed.zw - 0.5) * 0.6 + vec2(sin(phase), cos(phase)) * t * 0.28);
  p.y += t * uHeight;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vSmoke = vec3(cos(phase), sin(phase), uOpacity * smoothstep(0.0, 0.22, t)
    * (1.0 - smoothstep(0.34, 1.0, t)) * smoothstep(0.2, 1.2, -view.z));
  gl_PointSize = clamp(uSpan * (0.42 + t) * 480.0 * projectionMatrix[1][1] / max(0.2, -view.z), 1.0, 140.0);
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: DEPTH_FADE_GLSL + /* glsl */ `
uniform sampler2D uPuff;
varying vec3 vSmoke;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  vec2 uv = mat2(vSmoke.x, vSmoke.y, -vSmoke.y, vSmoke.x) * q + 0.5;
  vec4 puff = texture2D(uPuff, uv);
  float a = puff.a * vSmoke.z * (1.0 - smoothstep(0.28, 0.5, length(q)));
  a *= smoothstep(0.0, 0.38, vfxSceneDepthDiff());
  gl_FragColor = vec4(vec3(0.32, 0.28, 0.25) * (0.45 + puff.r) * a, a);
}`,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
  })
  const layer = air(root, rand, "smoke", o.count, o.sources, m, t => { uTime.value = t })
  layer.points.renderOrder = 7
  layer.points.userData.vfxSoftDepth = true
  layer.points.frustumCulled = true
  const bounds = new THREE.Box3()
  for (const source of o.sources) bounds.expandByPoint(new THREE.Vector3(...source))
  bounds.max.y += o.height
  layer.points.geometry.boundingSphere = bounds.expandByScalar(o.span * 1.4).getBoundingSphere(new THREE.Sphere())
  return layer
}

export function rain(root: THREE.Object3D, rand: Rand, o: NonNullable<Life["rain"]>, focus: Focus): Layer {
  const uTime = { value: 0 }
  const uFocus = { value: new THREE.Vector3() }
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime, uFocus, uSpan: { value: o.span }, uHeight: { value: o.height }, uOpacity: { value: o.opacity ?? 0.3 },
    },
    vertexShader: /* glsl */ `
attribute vec4 seed;
uniform vec3 uFocus;
uniform float uTime, uSpan, uHeight, uOpacity;
varying vec4 vRain;
void main() {
  vec3 size = vec3(uSpan, uHeight, uSpan);
  vec3 vel = vec3(1.25, -7.0 - seed.w * 3.0, 0.55);
  vec3 q = fract(seed.xyz + (uTime * vel - uFocus) / size + 0.5) - 0.5;
  vec4 view = modelViewMatrix * vec4(uFocus + q * size, 1.0);
  vec2 axis = (mat3(viewMatrix) * vel).xy * vec2(1.0, -1.0);
  float speed = length(axis);
  float len = clamp(9.0 * speed * projectionMatrix[1][1] / max(0.2, -view.z), 2.0, 28.0);
  float edge = 1.0 - smoothstep(0.35, 0.5, max(max(abs(q.x), abs(q.z)), abs(q.y)));
  vRain = vec4(axis / max(0.001, speed), len, uOpacity * edge * smoothstep(0.4, 1.6, -view.z) * smoothstep(0.0, 2.0, speed));
  gl_PointSize = len;
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: /* glsl */ `
varying vec4 vRain;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = abs(dot(p, vec2(vRain.y, -vRain.x))) * vRain.z;
  float a = vRain.w * (1.0 - smoothstep(0.0, 1.05, d)) * (1.0 - smoothstep(0.12, 0.5, length(p)));
  gl_FragColor = vec4(vec3(0.56, 0.69, 0.82) * a, a);
}`,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
  })
  return air(root, rand, "rain", o.count, [[0, 0, 0]], m, t => {
    uTime.value = t
    const p = focus()
    uFocus.value.set(p.x, p.y, p.z)
  })
}

// Countryside beyond the town: harvested fields and low hills under the haze.
export function land(root: THREE.Object3D, shared: SharedUniforms, rand: Rand, o: { inner: number; outer: number; palette: string[]; hills: number }): Disposable {
  const g = new THREE.RingGeometry(o.inner, o.outer, 160, 24)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  const col: number[] = []
  const c = new THREE.Color()
  const pal = o.palette.map((h) => new THREE.Color(h))
  const rise = o.inner + (o.outer - o.inner) * 0.16
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const zz = p.getZ(i)
    const r = Math.hypot(x, zz)
    const hill = (Math.sin(x * 0.006) * Math.cos(zz * 0.005) * 18 + Math.sin(x * 0.013 + zz * 0.009) * 7 + Math.max(0, r - o.outer * 0.54) * 0.06) * o.hills
    p.setY(i, Math.max(0, hill) * THREE.MathUtils.smoothstep(r, o.inner, rise) - 0.15)
    const k = Math.abs(Math.floor(x / 60) * 7 + Math.floor(zz / 45) * 13) % pal.length
    c.copy(pal[k]).multiplyScalar(0.85 + 0.3 * rand())
    col.push(c.r, c.g, c.b)
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const m = stageMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), shared, "land")
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.name = "land"
  mesh.matrixAutoUpdate = false
  root.add(mesh)
  return {
    dispose: () => {
      g.dispose()
      m.dispose()
    },
  }
}

// The batch is already in world coordinates. Rotate about the mooring,
// restoring an exact identity matrix when the comparison is switched off.
export function buoyancy(meshes: THREE.Mesh[], pivot: THREE.Vector3, skiff: boolean) {
  const phase = pivot.x * 1.7 + pivot.z * 0.81
  const origin = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)
  const pose = new THREE.Matrix4()
  const angles = new THREE.Euler()
  return (time: number, enabled: boolean) => {
    const t = time * (skiff ? 1.36 : 0.94) + phase
    const amplitude = skiff ? 1 : 0.38
    if (enabled) {
      angles.set(0.011 * amplitude * Math.sin(t * 0.83), 0, 0.018 * amplitude * Math.cos(t * 1.17))
      pose.makeRotationFromEuler(angles).setPosition(pivot.x, pivot.y + 0.045 * amplitude * Math.sin(t), pivot.z).multiply(origin)
    } else pose.identity()
    for (const mesh of meshes) {
      mesh.matrix.copy(pose)
      mesh.matrixWorldNeedsUpdate = true
    }
  }
}
