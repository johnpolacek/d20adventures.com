import * as THREE from "three"
import type { TierName } from "./quality"
import type { AmbientMotion, AmbientPreset, SetSpec } from "./spec/set"
import { DEPTH_FADE_GLSL, scaleCount, sharedVfxDepthUniforms } from "./spell-vfx"
import { sharedVfxAtlas } from "./vfx-textures"
import { TAU } from "./kit/geometry"
import type { Rand } from "./kit/rng"
import { type SharedUniforms, stageMaterial, WIND_GUST } from "./materials/atmosphere"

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

// Dust hanging in the sunlit air, each mote drifting on its own. With `pulse` the motes are fireflies: they wander
// farther and their light comes and goes, most of them dark at any moment.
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
      s.uniforms.uTime = shared.time
      if (!o.pulse) {
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec2 mote = fract(sin(vec2(dot(position, vec3(12.99, 78.23, 37.72)), dot(position, vec3(39.35, 11.14, 83.16)))) * 43758.55) * 6.2832;
transformed += vec3(sin(uTime * .19 + mote.x) + .4 * sin(uTime * .47 + mote.y), .7 * sin(uTime * .13 + mote.y), cos(uTime * .16 + mote.y) + .4 * sin(uTime * .41 + mote.x)) * .28;`
        )
        return
      }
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
  return Object.assign((() => {}) as LifeUpdate, {
    dispose() {
      g.dispose()
      m.dispose()
      tex.dispose()
    },
  })
}

// Seed once at the largest budget. Tier changes only adjust the draw range.
// A source is repeated round-robin so even the smallest tier lights every fire.
export type Layer = LifeUpdate & Disposable & { points: THREE.Points | THREE.Mesh; budget: (tier: TierName) => void }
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
  const layer = air(root, rand, "rain", o.count, [[0, 0, 0]], m, t => {
    uTime.value = t
    const p = focus()
    uFocus.value.set(p.x, p.y, p.z)
  })
  layer.points.userData.outdoors = true
  return layer
}

// ── Ambient motion ──
// What drifts through a set's air, by name (`ambientMotion` in spec/set.ts). Each piece is a small card that the vertex
// shader places from its seed and the stage's own clock, so it costs the page's thread nothing a frame. The pieces are
// fixed in the world and wrap at the sides of their box. An open layer's box follows the ground the camera looks at,
// and the air inside it stays where it is.

type Carded = Exclude<AmbientPreset, "embers">
interface Drift {
  // Pieces a cubic metre on the high tier, and the box an open layer fills, in metres.
  per: number
  span: number
  height: number
  // Metres a second downward, the share of the wind it takes, how far it strays from its path, and how far a gust throws it.
  fall: number
  wind: number
  stray: number
  gust: number
  // Half the size of a card, least and greatest, in metres.
  size: [number, number]
  // None: the colour of the set's haze.
  colors: string[]
  opacity: number
  outdoors?: boolean
}
const DRIFTS: Record<Carded, Drift> = {
  dust: { per: 0.9, span: 16, height: 3.6, fall: 0.012, wind: 0.07, stray: 0.3, gust: 0, size: [0.005, 0.01], colors: ["#ffdcae"], opacity: 1 },
  mist: { per: 0.03, span: 34, height: 1.1, fall: 0, wind: 0.22, stray: 0.7, gust: 0, size: [1.5, 3.4], colors: [], opacity: 0.4 },
  leaves: { per: 0.03, span: 26, height: 7, fall: 0.55, wind: 0.5, stray: 0.45, gust: 0.9, size: [0.035, 0.065], colors: ["#a8642a", "#c08a34", "#7c7430", "#8c4420"], opacity: 1, outdoors: true },
  petals: { per: 0.06, span: 26, height: 7, fall: 0.38, wind: 0.5, stray: 0.4, gust: 0.8, size: [0.03, 0.052], colors: ["#e8a3b6", "#f0c3cf", "#dc8aa2", "#eeb6c5"], opacity: 1, outdoors: true },
  rain: { per: 0.35, span: 26, height: 12, fall: 9, wind: 1.5, stray: 0, gust: 0, size: [0.0035, 0.006], colors: ["#c3d8ea"], opacity: 0.34, outdoors: true },
  snow: { per: 0.5, span: 26, height: 10, fall: 1.1, wind: 1.6, stray: 0.35, gust: 0.7, size: [0.011, 0.026], colors: ["#eef4ff"], opacity: 0.9, outdoors: true },
}
// The most cards a layer may ask for at the high tier.
const MOST_CARDS = 4000
// The way the wind blows, as the cloth and the leaves lean.
const WIND_WAY = [0.92, 0.39] as const

// Two leaves of a card, folded along its length so it catches the light as it turns.
function cards(n: number, rand: Rand) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0.2, 1, -1, 0.2, -1, 0, 0, 1, 0, 0, -1, 1, 0.2, 1, 1, 0.2], 3))
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0.2, 0.98, 0, 0.2, 0.98, 0, 0, 1, 0, 0, 1, 0, -0.2, 0.98, 0, -0.2, 0.98], 3))
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4])
  const seed = new Float32Array(n * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = rand()
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4))
  return g
}

const AMBIENT_AT = /* glsl */ `
attribute vec4 seed;
uniform float uTime, uStray, uGust;
uniform vec3 uLow, uBox, uRun;
uniform vec2 uCard;
uniform bool uOpen;
${WIND_GUST}
// Where a card is now, and in \`share\` how much of it is left near the sides of the box and near the lens.
vec3 ambientAt(out float share) {
  vec3 low = uLow;
  if (uOpen) {
    vec3 ahead = -vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
    float level = length(ahead.xz), above = max(0.0, cameraPosition.y - low.y);
    float reach = max(uBox.x * .4, above * 1.5);
    if (ahead.y < -.05) reach = min(reach, above * level / -ahead.y);
    low.xz = cameraPosition.xz + ahead.xz / max(level, .001) * reach - uBox.xz * .5;
  }
  vec3 q = fract(seed.xyz + (uTime * uRun * (.7 + .6 * seed.w) - low) / uBox);
  vec3 side = min(q, 1.0 - q);
  vec3 at = low + q * uBox;
  float ph = seed.w * 6.2832 + seed.x * 41.0;
  at += uStray * vec3(sin(uTime * .61 + ph) + .4 * sin(uTime * 1.37 + ph * 1.7), .35 * sin(uTime * .83 + ph * 2.3),
    cos(uTime * .53 + ph * 1.3) + .4 * sin(uTime * 1.21 + ph * .7));
  if (uGust > 0.0) at.xz += vec2(${WIND_WAY[0]}, ${WIND_WAY[1]}) * wGust(uTime * 1.15 - at.x * .09 - at.z * .07).x * uGust;
  share = smoothstep(0.0, .1, side.x) * smoothstep(0.0, .1, side.z) * smoothstep(0.0, .05, side.y)
    * smoothstep(.5, 1.7, distance(cameraPosition, at));
  return at;
}
`

// Light in the air: motes, wisps and streaks, drawn over the set and softened where they meet it.
const AIR_VERTEX = AMBIENT_AT + /* glsl */ `
varying vec2 vAt;
varying float vShare;
#ifdef MIST
varying float vRise;
varying vec2 vTurn;
#endif
void main() {
  float share;
  vec3 at = ambientAt(share);
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  float size = mix(uCard.x, uCard.y, seed.y * seed.w);
  // About half a pixel on a 1080 line screen. Nothing is drawn thinner, or it would flicker. It is fainter instead.
  float least = -view.z * .0011 / projectionMatrix[1][1];
  vAt = position.xy;
#ifdef DUST
  // A mote stays a speck beside the lens too, where it would bloom into a disc.
  float drawn = clamp(size, least * 1.8, least * 5.0);
  share *= clamp(size / drawn, .4, 1.0) * (.25 + .75 * pow(.5 + .5 * sin(uTime * (.25 + .5 * seed.z) + seed.x * 41.0), 2.0));
  view.xy += position.xy * drawn;
#endif
#ifdef MIST
  float turn = seed.z * 6.2832 + uTime * .05 * (seed.x - .5);
  vTurn = vec2(cos(turn), sin(turn));
  vec2 out_ = position.xy * mix(uCard.x, uCard.y, seed.w) * vec2(1.0, .42);
  view.xy += out_;
  vRise = at.y - uLow.y + dot(out_, vec2(viewMatrix[1].x, viewMatrix[1].y));
  share *= .55 + .45 * sin(uTime * .21 + seed.x * 41.0);
  share *= smoothstep(1.5, 6.0, -view.z);
#endif
#ifdef RAIN
  vec3 along = normalize(mat3(viewMatrix) * uRun);
  vec3 across = normalize(cross(along, view.xyz) + vec3(1e-5, 0.0, 0.0));
  float wide = max(size, least);
  share *= size / wide;
  view.xyz += along * position.y * (.16 + .16 * seed.w) + across * position.x * wide;
#endif
  vShare = share;
  gl_Position = projectionMatrix * view;
}`
const AIR_FRAGMENT = DEPTH_FADE_GLSL + /* glsl */ `
uniform sampler2D uPuff;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vAt;
varying float vShare;
#ifdef MIST
varying float vRise;
varying vec2 vTurn;
#endif
void main() {
  float a = uOpacity * vShare;
#ifdef DUST
  float r = 1.0 - smoothstep(0.0, 1.0, length(vAt));
  gl_FragColor = vec4(uColor * r * r * a * 1.6, 0.0);
#endif
#ifdef MIST
  vec4 puff = texture2D(uPuff, mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * vAt * .5 + .5);
  a *= puff.a * (1.0 - smoothstep(.45, 1.0, length(vAt))) * smoothstep(0.0, .55, vRise) * smoothstep(0.0, .9, vfxSceneDepthDiff());
  // A wisp catches more of the light than the haze behind it, or it would not be seen against it.
  gl_FragColor = vec4(uColor * (1.2 + .9 * puff.r) * a, a);
#endif
#ifdef RAIN
  a *= (1.0 - vAt.x * vAt.x) * (1.0 - smoothstep(.2, 1.0, abs(vAt.y))) * smoothstep(0.0, .4, vfxSceneDepthDiff());
  gl_FragColor = vec4(uColor * a, a * .5);
#endif
}`

// What the sun, the sky and the lamps fall on: leaves, petals and snow. Each is cut from its card in the fragment shader.
const CUTS: Record<"leaves" | "petals" | "snow", string> = {
  // Broad behind its middle, drawn to a tip, toothed, with a pale vein.
  leaves: `float across = abs(vAt.y);
float half_ = .62 * pow(max(0.0, 1.0 - vAt.x * vAt.x), .75) * (1.0 - .3 * vAt.x) * (1.0 - .14 * abs(fract(vAt.x * 5.0) * 2.0 - 1.0));
diffuseColor.a = clamp(.5 + (half_ - across) * 7.0, 0.0, 1.0);
diffuseColor.rgb = vTint * mix(1.35, .8 + .35 * across, smoothstep(0.0, .08, across));`,
  // An egg with a notch at the broad end.
  petals: `float across = abs(vAt.y);
float half_ = .78 * sqrt(max(0.0, 1.0 - vAt.x * vAt.x)) * (.72 + .28 * vAt.x);
diffuseColor.a = clamp(.5 + min(half_ - across, .98 - vAt.x - .26 * (1.0 - smoothstep(0.0, .3, across))) * 7.0, 0.0, 1.0);
diffuseColor.rgb = vTint * (.9 + .12 * vAt.x);`,
  snow: `diffuseColor.a *= 1.0 - smoothstep(.15, 1.0, length(vAt));
diffuseColor.rgb = vTint;`,
}
function flakes(shared: SharedUniforms, preset: keyof typeof CUTS, uniforms: Record<string, { value: unknown }>, opacity: number) {
  const soft = preset === "snow"
  const m = new THREE.MeshLambertMaterial({ name: `ambient:${preset}`, side: THREE.DoubleSide, opacity, transparent: soft, depthWrite: !soft, alphaTest: soft ? 0 : 0.5 })
  if (!soft) m.userData.alphaToCoverageOnMsaa = true
  return stageMaterial(m, shared, `ambient-${preset}`, (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${AMBIENT_AT}\nuniform vec3 uTints[4];\nvarying vec2 vAt; varying vec3 vTint;`)
      .replace(
        "#include <beginnormal_vertex>",
        soft
          ? `float share; vec3 at = ambientAt(share);
mat3 turn = transpose(mat3(viewMatrix));
vec3 objectNormal = vec3(0.0, 1.0, 0.0);`
          : `float share; vec3 at = ambientAt(share);
float ph = seed.x * 41.0, spin = uTime * (.5 + .9 * seed.z) * (seed.y < .5 ? -1.0 : 1.0) + ph;
float roll = 1.1 * sin(uTime * (1.5 + seed.w) + ph * 1.7), pitch = 1.2 + .9 * sin(uTime * (1.1 + .8 * seed.z) + ph);
vec2 cy = vec2(cos(spin), sin(spin)), cx = vec2(cos(pitch), sin(pitch)), cz = vec2(cos(roll), sin(roll));
mat3 turn = mat3(cy.x, 0.0, -cy.y, 0.0, 1.0, 0.0, cy.y, 0.0, cy.x) * mat3(1.0, 0.0, 0.0, 0.0, cx.x, cx.y, 0.0, -cx.y, cx.x)
  * mat3(cz.x, cz.y, 0.0, -cz.y, cz.x, 0.0, 0.0, 0.0, 1.0);
vec3 objectNormal = turn * normal;`
      )
      .replace(
        "#include <begin_vertex>",
        `float size = mix(uCard.x, uCard.y, seed.w);
${soft ? "// Never thinner than a pixel, nor a ball beside the lens.\nsize = clamp(size, .0014 * distance(cameraPosition, at) / projectionMatrix[1][1], .009 * distance(cameraPosition, at) / projectionMatrix[1][1]);" : ""}
vec3 transformed = at + turn * position * size * share;
vAt = position.xy;
vTint = uTints[int(min(3.0, floor(seed.z * 4.0)))] * (.8 + .4 * seed.y);`
      )
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vAt; varying vec3 vTint;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n${CUTS[preset]}`)
      // So thin a thing glows with the light behind it. Turned part way to the sky, its far side is never black.
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(normal + 1.1 * (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);")
  })
}

/**
 * Builds the set's ambient layers. They are never walked round, clicked, reflected or shadowed. `haze` is read live, so
 * mist follows the story's light, and `fires` are where embers rise when a layer names no sources of its own.
 */
export function ambient(
  root: THREE.Object3D, shared: SharedUniforms, rand: Rand, spec: AmbientMotion,
  o: { haze: THREE.Color; fires?: readonly Source[] }
): Layer[] {
  const breeze = 0.4 + 1.6 * shared.wind.value
  return spec.layers.flatMap((layer, i) => {
    const own = rand.fork(`${layer.preset}/${i}`)
    if (layer.preset === "embers") {
      const sources = (layer.sources ?? o.fires ?? []).slice(0, 16)
      if (!sources.length) return []
      return [embers(root, own, { count: Math.max(1, Math.round(sources.length * 22 * layer.density)), sources, span: 0.9, height: 2.2, color: layer.colors?.[0] ?? "#ff9b43" }, undefined, shared.beforeVfx)]
    }
    const p = DRIFTS[layer.preset]
    const low = new THREE.Vector3(0, spec.level, 0)
    const size = new THREE.Vector3(p.span, p.height, p.span)
    if (layer.box) {
      low.fromArray(layer.box)
      size.fromArray(layer.box, 3).sub(low)
    }
    const count = Math.min(MOST_CARDS, Math.max(1, Math.round(size.x * size.y * size.z * p.per * layer.density)))
    const colors = layer.colors ?? p.colors
    const uniforms: Record<string, { value: unknown }> = {
      uTime: shared.time, uLow: { value: low }, uBox: { value: size }, uOpen: { value: !layer.box },
      uRun: { value: new THREE.Vector3(WIND_WAY[0] * breeze * p.wind, -p.fall, WIND_WAY[1] * breeze * p.wind) },
      uStray: { value: p.stray }, uGust: { value: p.gust * shared.wind.value }, uCard: { value: new THREE.Vector2(...p.size) },
    }
    let material: THREE.Material
    if (layer.preset === "leaves" || layer.preset === "petals" || layer.preset === "snow") {
      uniforms.uTints = { value: Array.from({ length: 4 }, (_, k) => new THREE.Color(colors[k % colors.length])) }
      material = flakes(shared, layer.preset, uniforms, p.opacity)
    } else {
      material = new THREE.ShaderMaterial({
        name: `ambient:${layer.preset}`,
        defines: { [layer.preset.toUpperCase()]: "" },
        uniforms: {
          ...sharedVfxDepthUniforms(), ...uniforms, uPuff: { value: layer.preset === "mist" ? sharedVfxAtlas().smokePuff : null },
          uColor: { value: colors.length ? new THREE.Color(colors[0]) : o.haze }, uOpacity: { value: p.opacity },
        },
        vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT,
        side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true,
      })
    }
    const geometry = cards(scaleCount(count, "ultra", 1), own)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `ambient:${layer.preset}`
    mesh.renderOrder = layer.preset === "mist" ? 7 : 9
    mesh.raycast = () => {}
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = !!layer.box
    if (layer.box) geometry.boundingSphere = new THREE.Box3(low, low.clone().add(size)).expandByScalar(p.stray + p.size[1]).getBoundingSphere(new THREE.Sphere())
    mesh.userData.outdoors = p.outdoors === true
    // Motes are too small to need the soft pass. Leaves are solid.
    mesh.userData.vfxSoftDepth = layer.preset === "mist" || layer.preset === "rain"
    root.add(mesh)
    const budget = (tier: TierName) => {
      geometry.setDrawRange(0, Infinity)
      geometry.instanceCount = scaleCount(count, tier, 1)
    }
    budget("high")
    return [Object.assign((() => {}) as LifeUpdate, {
      points: mesh, budget,
      dispose() {
        mesh.removeFromParent()
        geometry.dispose()
        material.dispose()
      },
    })]
  })
}

/** The set with its leaves swaying as `ambientMotion.sway` says, where their own material does not. A painting holds still. */
export function swayed<T extends Pick<SetSpec, "materials" | "ambientMotion" | "painted">>(set: T): T {
  const sway = set.painted ? 0 : (set.ambientMotion?.sway ?? 0)
  if (!sway) return set
  return { ...set, materials: Object.fromEntries(Object.entries(set.materials).map(([name, m]) => [name, m.type === "foliage" && m.sway === undefined ? { ...m, sway } : m])) }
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
