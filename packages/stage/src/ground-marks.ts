// Marks laid on the stage's floor (Stage.setGroundMarks): ornate role-distinct rings under combatants,
// smooth path splines + footsteps along a route, the perimeter of how far a hero can walk, the ground a spell's
// area will take, and a glimmer where someone noticed something.
// They are flat floor decals in the set, rendered with depthWrite: false and renderOrder: 3 so walls
// and figures occlude them cleanly while they sit crisply over cobbles, grass, and timber decks.

import * as THREE from "three"
import type { GroundDrape } from "./ground-drape"

/** A point of the floor, in metres. `y` is how high the floor stands there: a deck is above the bank. */
export type GroundPoint = { x: number; z: number; y?: number }

/** Tactical role of a floor ring decal, matching the dark-fantasy CRPG combat language. */
export type GroundRingRole = "active" | "ally" | "enemy" | "targeted"

export type GroundMark =
  | { kind: "ring"; at: GroundPoint; radius: number; color: string; role?: GroundRingRole; opacity?: number; width?: number; dashed?: boolean }
  | { kind: "steps"; path: GroundPoint[]; color: string; /** Metres along the path where the colour changes: the end of a walk, the start of a Dash. */ turnAt?: number; after?: string; opacity?: number }
  | { kind: "edge"; segments: [GroundPoint, GroundPoint][]; color: string; opacity?: number }
  | { kind: "spot"; at: GroundPoint; color: string; radius?: number }
  | { /** The way through the air of a leap, in dots: up from `from` to `peak`, the height of the floor there and all, and down on `to`. */ kind: "arc"; from: GroundPoint; to: GroundPoint; peak: number; color: string; opacity?: number }
  | {
      /**
       * The ground an area of effect takes, in metres, drawn to the edge the rules measure. A circle lies about `at`.
       * A cone opens from `at` and a box runs from the middle of its near side, `radius` long toward `angle` (radians
       * from +x toward +z). A cone's far edge is straight, as the rules have it, `spread` radians wide in all. A box
       * is `width` across.
       */
      kind: "aoe"
      at: GroundPoint
      radius: number
      color: string
      shape?: "circle" | "cone" | "box"
      angle?: number
      spread?: number
      width?: number
      opacity?: number
    }
  | {
      /** A soft halo and slow ripples where someone noticed something. With `seconds` it comes up and fades by itself. */
      kind: "shimmer"
      at: GroundPoint
      radius?: number
      color?: string
      opacity?: number
      seconds?: number
    }

export const UNIT_RING_COLORS: Record<GroundRingRole, string> = {
  active: "#fcd34d",
  ally: "#d8b86a",
  enemy: "#d94436",
  targeted: "#ffe08a",
}

const ROLE_INDEX: Record<GroundRingRole, number> = {
  active: 0,
  ally: 1,
  enemy: 2,
  targeted: 3,
}

/** The warm gold of something noticed. */
export const SHIMMER_COLOR = "#fcd34d"
/** How wide a cone opens in the rules: at any point as wide as that point is far from its origin. */
export const CONE_SPREAD = 2 * Math.atan(0.5)
// Clear ground kept about an area for the glow outside its edge, in metres.
const AOE_MARGIN = 0.36
// The widest area laid over uneven ground, half its quad in metres: a 20-foot radius and its glow. A larger one lies
// flat, since the ground is read every 10 cm of it.
const AOE_DRAPED = 7

const LIFT = 0.032
// Outer visual rim sits at 0.78 in quad [-1, 1] coordinates so halo, outward enemy thorns,
// and pulsing targeted waves have clean room to fade before the quad edge.
export const RING_UV_RADIUS = 0.78

const UNIT_RING_VERT = /* glsl */ `
uniform float uHalf;
varying vec2 vQ;
void main() {
  vQ = position.xy / uHalf;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Analytical SDF decal shader for all four unit ring roles (active, ally, enemy, targeted).
// HDR NaN-safe (no unguarded pow), resolution-independent fwidth anti-aliasing, zero canvas textures.
const UNIT_RING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOn;
uniform float uRole;
uniform vec3 uColor;
varying vec2 vQ;

#define PI 3.14159265359
#define TAU 6.28318530718

float lineAA(float d, float halfW) {
  float aa = max(fwidth(d) * 1.15, 0.003);
  return 1.0 - smoothstep(halfW - aa, halfW + aa, abs(d));
}

float fillAA(float d) {
  float aa = max(fwidth(d) * 1.15, 0.003);
  return 1.0 - smoothstep(-aa, aa, d);
}

// Rotates a 2D vector by angle a.
vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// Diamond SDF centered at origin with half-extents (rx, ry).
float sdDiamond(vec2 p, float rx, float ry) {
  return abs(p.x) / max(rx, 0.0001) + abs(p.y) / max(ry, 0.0001) - 1.0;
}

// Outward-pointing thorn/triangle along +x axis starting at x = r0 to x = r1, half base width hw.
float sdThorn(vec2 p, float r0, float r1, float hw) {
  float t = clamp((p.x - r0) / max(r1 - r0, 0.0001), 0.0, 1.0);
  float halfW = hw * (1.0 - t);
  float dx = max(r0 - p.x, p.x - r1);
  float dy = abs(p.y) - halfW;
  return max(dx, dy);
}

void main() {
  if (uOn <= 0.002) discard;
  float r = length(vQ);
  if (r > 1.0) discard;

  int role = int(uRole + 0.5);
  float ang = atan(vQ.y, vQ.x);
  vec3 coreCol = mix(uColor, vec3(1.0, 0.97, 0.86), 0.65);

  float lineMask = 0.0;
  float coreMask = 0.0;
  float halo = 0.0;
  float tintAlpha = 0.0;
  vec3 tintCol = uColor * 0.35;

  if (role == 0) {
    // Active turn: intricate glowing gold double mandala ring with scrolling filigree & cardinal diamonds.
    float breath = 0.92 + 0.08 * sin(uTime * 2.5);
    float outerR = 0.78;
    float innerR = 0.635;
    float midR = 0.707;

    float outer = lineAA(r - outerR, 0.015);
    float inner = lineAA(r - innerR, 0.011);
    float hairline = lineAA(r - 0.825, 0.0055) * 0.55;

    // Intertwined filigree waves between inner and outer rings.
    float spin = uTime * 0.14;
    float waveA = midR + 0.048 * cos((ang - spin) * 12.0);
    float waveB = midR - 0.048 * cos((ang - spin) * 12.0);
    float filA = lineAA(r - waveA, 0.009) * 0.88;
    float filB = lineAA(r - waveB, 0.008) * 0.64;

    // Fine graduation ticks around the outer perimeter.
    float tickAng = fract((ang + spin * 0.5) / TAU * 48.0) - 0.5;
    float tickD = max(abs(tickAng * TAU * r / 48.0) - 0.005, abs(r - 0.808) - 0.014);
    float ticks = fillAA(tickD) * 0.42;

    // 4 cardinal diamond ornaments + 4 intercardinal pips on the outer ring.
    float cardSector = floor((ang + PI + PI / 4.0) / (PI * 0.5));
    vec2 pCard = rot2(vQ, -cardSector * (PI * 0.5) + PI);
    float diamond = fillAA(sdDiamond(pCard - vec2(outerR, 0.0), 0.048, 0.032) * 0.04);
    float innerPip = fillAA(sdDiamond(pCard - vec2(innerR, 0.0), 0.024, 0.022) * 0.025) * 0.85;

    vec2 pInter = rot2(vQ, PI * 0.25);
    float interSector = floor((atan(pInter.y, pInter.x) + PI + PI / 4.0) / (PI * 0.5));
    vec2 pInterLocal = rot2(pInter, -interSector * (PI * 0.5) + PI);
    float interPip = fillAA(sdDiamond(pInterLocal - vec2(midR, 0.0), 0.024, 0.024) * 0.025) * 0.72;

    lineMask = max(max(outer, inner), max(max(hairline, ticks), max(filA, filB)));
    lineMask = max(lineMask, max(diamond, max(innerPip, interPip)));
    coreMask = max(lineAA(r - outerR, 0.0065), max(lineAA(r - innerR, 0.0045), diamond * 0.85));

    float dBand = min(abs(r - outerR), abs(r - innerR));
    halo = (exp(-dBand * 18.0) * 0.42 + exp(-abs(r - midR) * 10.0) * 0.16) * breath;
    tintAlpha = (1.0 - smoothstep(0.18, outerR, r)) * 0.075 * breath;
    tintCol = uColor * 0.65;
  } else if (role == 1) {
    // Ally: subtle refined double gold ring with 4 delicate cardinal pips.
    float outerR = 0.78;
    float innerR = 0.695;
    float outer = lineAA(r - outerR, 0.013);
    float inner = lineAA(r - innerR, 0.0075) * 0.62;

    float cardSector = floor((ang + PI + PI / 4.0) / (PI * 0.5));
    vec2 pCard = rot2(vQ, -cardSector * (PI * 0.5) + PI);
    float pip = fillAA(sdDiamond(pCard - vec2(outerR, 0.0), 0.032, 0.022) * 0.03) * 0.85;

    lineMask = max(max(outer, inner), pip);
    coreMask = lineAA(r - outerR, 0.0045) * 0.65;
    halo = exp(-abs(r - outerR) * 20.0) * 0.22;
    tintAlpha = (1.0 - smoothstep(0.25, outerR, r)) * 0.045;
    tintCol = uColor * 0.5;
  } else if (role == 2) {
    // Enemy: crisp crimson combat ring with 4 outward-pointing cardinal thorns and subtle inner crimson wash.
    float outerR = 0.78;
    float innerR = 0.715;
    float outer = lineAA(r - outerR, 0.016);
    float inner = lineAA(r - innerR, 0.006) * 0.45;

    float cardSector = floor((ang + PI + PI / 4.0) / (PI * 0.5));
    vec2 pCard = rot2(vQ, -cardSector * (PI * 0.5) + PI);
    float thorn = fillAA(sdThorn(pCard, outerR - 0.005, outerR + 0.135, 0.048));

    lineMask = max(max(outer, inner), thorn);
    coreMask = max(lineAA(r - outerR, 0.0055) * 0.72, thorn * 0.35);
    halo = exp(-abs(r - outerR) * 18.0) * 0.28;
    // Subtle dark crimson grounding wash inside the circle so foes read unmistakably on light or dark ground.
    float rimWash = smoothstep(0.32, outerR, r) * (1.0 - smoothstep(outerR, outerR + 0.03, r));
    tintAlpha = (0.065 + 0.11 * rimWash) * (1.0 - smoothstep(outerR, outerR + 0.04, r));
    tintCol = uColor * 0.48;
  } else {
    // Targeted: pulsing highlight reticle with animated lock-on chevrons, counter-rotating arcs, and radiant wave.
    float pulse = 0.5 + 0.5 * sin(uTime * 4.4);
    float outerR = 0.78;
    float innerR = 0.66;
    float outer = lineAA(r - outerR, 0.016);
    float inner = lineAA(r - innerR, 0.010) * 0.8;

    // Counter-rotating dashed arc accents between inner and outer rings.
    float seg = step(0.32, fract((ang - uTime * 0.45) / TAU * 8.0));
    float midArc = lineAA(r - 0.72, 0.007) * seg * 0.78;

    // 4 animated cardinal brackets pulsing gently inward toward the target.
    float cardSector = floor((ang + PI + PI / 4.0) / (PI * 0.5));
    vec2 pCard = rot2(vQ, -cardSector * (PI * 0.5) + PI);
    float inset = 0.032 * pulse;
    float pointer = fillAA(sdThorn(vec2(outerR + 0.115 - inset - (pCard.x - outerR), pCard.y), outerR, outerR + 0.115, 0.052));
    float outerTick = fillAA(sdDiamond(pCard - vec2(outerR + 0.045 + 0.025 * pulse, 0.0), 0.036, 0.024) * 0.03);

    // Expanding subtle sonar pulse wave outside the ring.
    float wavePhase = fract(uTime * 0.75);
    float waveR = outerR + wavePhase * 0.19;
    float wave = exp(-abs(r - waveR) * 28.0) * (1.0 - wavePhase) * 0.55;

    lineMask = max(max(outer, inner), max(midArc, max(pointer, outerTick)));
    coreMask = max(lineAA(r - outerR, 0.007), outerTick * 0.9);
    halo = exp(-abs(r - outerR) * 15.0) * (0.36 + 0.18 * pulse) + wave;
    tintAlpha = (1.0 - smoothstep(0.15, outerR, r)) * (0.07 + 0.05 * pulse);
    tintCol = uColor * 0.6;
  }

  float shapeA = clamp(lineMask + halo * 0.75 + tintAlpha, 0.0, 1.0) * uOn;
  if (shapeA <= 0.003) discard;

  vec3 col = mix(tintCol, uColor * 1.15, clamp(lineMask + halo * 0.85, 0.0, 1.0));
  col = mix(col, coreCol * 1.32, clamp(coreMask, 0.0, 1.0));
  gl_FragColor = vec4(col, shapeA);
}
`

const AOE_VERT = /* glsl */ `
varying vec2 vM;
void main() {
  // Metres from the mark, turned as the world lies: x to +x, y to +z.
  vM = vec2(position.x, -position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// The ground a spell's area takes: a double edge with runes between, over a fill that breathes and sends a slow wave
// out to it. One distance field in metres for all three shapes, so an edge is as thick on any of them.
const AOE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOn;
uniform float uShape;
uniform float uRadius;
uniform float uAngle;
uniform float uHalfSpread;
uniform float uWidth;
uniform vec3 uColor;
varying vec2 vM;

#define TAU 6.28318530718

float band(float d, float halfW, float aa) {
  return 1.0 - smoothstep(halfW - aa, halfW + aa, abs(d));
}

float hash1(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

void main() {
  if (uOn <= 0.002) discard;
  int shape = int(uShape + 0.5);
  float reach = max(uRadius, 0.01);
  vec2 dir = vec2(cos(uAngle), sin(uAngle));
  float along = dot(vM, dir);
  float across = vM.x * dir.y - vM.y * dir.x;
  float aside = abs(across);

  // d: metres outside the edge, below 0 inside. s: metres along that edge. outward: how far out the wave has come.
  float d;
  float s;
  float outward;
  if (shape == 0) {
    float r = length(vM);
    d = r - reach;
    float cells = max(floor(TAU * reach / 0.42), 6.0);
    s = (atan(vM.y, vM.x + 0.00001) / TAU + 0.5) * cells * 0.42;
    outward = r / reach;
  } else {
    float far = along - reach;
    float side = shape == 1 ? aside * cos(uHalfSpread) - along * sin(uHalfSpread) : max(aside - uWidth * 0.5, -along);
    d = max(far, side);
    bool onNear = shape == 2 && -along > aside - uWidth * 0.5;
    s = (far > side || onNear) ? across + 40.0 : along + 80.0;
    outward = along / reach;
  }
  if (d > ${AOE_MARGIN.toFixed(2)}) discard;

  // Small areas wear a narrower border.
  float k = clamp(reach / 3.0, 0.45, 1.0);
  float aa = max(fwidth(d) * 1.15, 0.004);
  float pulse = 0.5 + 0.5 * sin(uTime * 2.6);

  float outer = band(d + 0.03 * k, 0.030 * k, aa);
  float inner = band(d + 0.34 * k, 0.012 * k, aa);

  // Runes: a stem in each cell, with a slant and a bar where its number gives it one.
  float cell = floor(s / 0.42);
  vec2 g = vec2((fract(s / 0.42) - 0.5) * 0.42, d + 0.185 * k);
  float pick = hash1(cell);
  float lean = pick > 0.5 ? 1.0 : -1.0;
  float tall = 1.0 - smoothstep(0.085 * k - aa, 0.085 * k + aa, abs(g.y));
  float stem = band(g.x + 0.03 * lean, 0.010, aa) * tall;
  float slant = band(g.x - lean * g.y * 0.75, 0.009, aa) * tall * step(0.22, pick);
  float bar = band(g.y - 0.03 * lean, 0.009, aa) * (1.0 - smoothstep(0.07 - aa, 0.07 + aa, abs(g.x))) * step(pick, 0.7);
  float runes = max(stem, max(slant, bar)) * (0.62 + 0.3 * sin(uTime * 1.7 + cell * 1.9));

  float within = 1.0 - smoothstep(-aa, aa, d);
  float wave = exp(-abs(outward - fract(uTime * 0.32 + 0.4)) * 16.0) * 0.10;
  float fill = within * (0.10 + 0.05 * pulse + exp(min(d, 0.0) * 1.6) * 0.16 + wave);
  float glow = (1.0 - within) * exp(-max(d, 0.0) * 11.0) * (0.26 + 0.12 * pulse);

  float lines = max(outer, max(inner * 0.75, runes * within));
  float a = clamp(lines * 0.95 + fill + glow, 0.0, 1.0) * uOn;
  if (a <= 0.003) discard;
  vec3 core = mix(uColor, vec3(1.0, 0.97, 0.86), 0.6);
  vec3 col = mix(uColor * 0.8, uColor * 1.15, clamp(lines + glow, 0.0, 1.0));
  col = mix(col, core * 1.25, clamp(outer * 0.7 + runes * 0.45, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
}
`

// A soft halo that breathes, and two rings that open out from it one after the other. At time 0, with motion off, it
// stands still with one ring part way out.
const SHIMMER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOn;
uniform vec3 uColor;
varying vec2 vQ;

float ripple(float r, float phase) {
  float at = 0.14 + phase * 0.74;
  float aa = max(fwidth(r) * 1.15, 0.004);
  float line = 1.0 - smoothstep(0.012 - aa, 0.012 + aa, abs(r - at));
  float soft = exp(-abs(r - at) * 22.0) * 0.5;
  return (line * 0.7 + soft) * (1.0 - phase) * smoothstep(0.0, 0.16, phase);
}

void main() {
  if (uOn <= 0.002) discard;
  float r = length(vQ);
  if (r > 1.0) discard;
  float breath = 0.82 + 0.18 * sin(uTime * 2.8);
  float halo = (1.0 - smoothstep(0.0, 0.72, r)) * 0.34 * breath;
  float t = uTime * 0.42 + 0.35;
  float rings = ripple(r, fract(t)) + ripple(r, fract(t + 0.5));
  float a = clamp(halo + rings, 0.0, 1.0) * (1.0 - smoothstep(0.86, 1.0, r)) * uOn;
  if (a <= 0.003) discard;
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.8), clamp(rings * 0.45 + halo * 0.4, 0.0, 1.0)) * 1.1;
  gl_FragColor = vec4(col, a);
}
`

function material(color: string, opacity: number) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
}

function flat(mesh: THREE.Mesh, at: GroundPoint, lift = LIFT) {
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(at.x, (at.y ?? 0) + lift, at.z)
  mesh.renderOrder = 3
  return mesh
}

/** Creates an ornate role-distinct floor decal ring mesh (depthWrite: false, renderOrder: 3). */
export function createUnitRingMesh(opts: {
  role: GroundRingRole
  radius: number
  color?: string
  opacity?: number
  name?: string
}): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const half = opts.radius / RING_UV_RADIUS
  const geo: THREE.BufferGeometry = new THREE.PlaneGeometry(half * 2, half * 2)
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      // Half the quad, in metres.
      uHalf: { value: half },
      uOn: { value: opts.opacity ?? 0.9 },
      uRole: { value: ROLE_INDEX[opts.role] },
      uColor: { value: new THREE.Color(opts.color ?? UNIT_RING_COLORS[opts.role]) },
    },
    vertexShader: UNIT_RING_VERT,
    fragmentShader: UNIT_RING_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  })
  mat.customProgramCacheKey = () => "d20-unit-ring"
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = opts.name ?? `unit-ring:${opts.role}`
  mesh.renderOrder = 3
  mesh.raycast = () => {}
  return mesh
}

// A see-through floor decal's settings, as the unit rings have them.
const DECAL = { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 } as const

function decal(name: string, half: number, mat: THREE.ShaderMaterial) {
  mat.customProgramCacheKey = () => `d20-ground-${name}`
  const geo: THREE.BufferGeometry = new THREE.PlaneGeometry(half * 2, half * 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = `ground-${name}`
  mesh.raycast = () => {}
  return mesh
}

const AOE_SHAPE = { circle: 0, cone: 1, box: 2 } as const

function createAoeMesh(mark: Extract<GroundMark, { kind: "aoe" }>) {
  const shape = mark.shape ?? "circle"
  const halfSpread = Math.min(Math.max(mark.spread ?? CONE_SPREAD, 0.05), Math.PI * 0.9) / 2
  const width = mark.width ?? mark.radius
  const corner = shape === "circle" ? mark.radius : Math.hypot(mark.radius, shape === "cone" ? mark.radius * Math.tan(halfSpread) : width / 2)
  const half = corner + AOE_MARGIN
  const mesh = decal(
    "aoe",
    half,
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOn: { value: mark.opacity ?? 0.9 },
        uShape: { value: AOE_SHAPE[shape] },
        uRadius: { value: mark.radius },
        uAngle: { value: mark.angle ?? 0 },
        uHalfSpread: { value: halfSpread },
        uWidth: { value: width },
        uColor: { value: new THREE.Color(mark.color) },
      },
      vertexShader: AOE_VERT,
      fragmentShader: AOE_FRAG,
      ...DECAL,
    })
  )
  return { mesh, half }
}

function createShimmerMesh(mark: Extract<GroundMark, { kind: "shimmer" }>) {
  const half = mark.radius ?? 0.95
  const mesh = decal(
    "shimmer",
    half,
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHalf: { value: half }, uOn: { value: mark.opacity ?? 0.85 }, uColor: { value: new THREE.Color(mark.color ?? SHIMMER_COLOR) } },
      vertexShader: UNIT_RING_VERT,
      fragmentShader: SHIMMER_FRAG,
      ...DECAL,
    })
  )
  return { mesh, half }
}

// When a shimmer was first drawn, by its mark, so one laid again beside other marks goes on where it was.
const shimmerBegan = new WeakMap<GroundMark, number>()
type Fading = { mark: Extract<GroundMark, { kind: "shimmer" }>; material: THREE.ShaderMaterial }
const SHIMMER_IN = 0.35
const SHIMMER_OUT = 0.9

// Builds a smooth flat ribbon strip along a polyline segment, split cleanly at `turnAt` if needed.
function addPathRibbon(group: THREE.Group, points: readonly GroundPoint[], color: string, opacity: number, width: number) {
  if (points.length < 2) return
  const positions: number[] = []
  const indices: number[] = []
  const half = width * 0.5
  let vCount = 0
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)]
    const curr = points[i]
    const next = points[Math.min(points.length - 1, i + 1)]
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const len = Math.hypot(tx, tz)
    if (len < 1e-5) {
      tx = 1
      tz = 0
    } else {
      tx /= len
      tz /= len
    }
    const nx = -tz * half
    const nz = tx * half
    const y = (curr.y ?? 0) + LIFT
    positions.push(curr.x + nx, y, curr.z + nz, curr.x - nx, y, curr.z - nz)
    if (i > 0) {
      const a = vCount - 2
      const b = vCount - 1
      const c = vCount
      const d = vCount + 1
      indices.push(a, b, c, b, d, c)
    }
    vCount += 2
  }
  if (indices.length === 0) return
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  const mesh = new THREE.Mesh(geo, material(color, opacity))
  mesh.name = "path-spline"
  mesh.renderOrder = 3
  mesh.raycast = () => {}
  group.add(mesh)
}

function splitPathAt(path: readonly GroundPoint[], turnAt: number): [GroundPoint[], GroundPoint[]] {
  const before: GroundPoint[] = []
  const after: GroundPoint[] = []
  if (!path.length) return [before, after]
  let walked = 0
  before.push(path[0])
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const segLen = Math.hypot(b.x - a.x, b.z - a.z)
    if (after.length > 0) {
      after.push(b)
      continue
    }
    if (walked + segLen <= turnAt || segLen < 1e-5) {
      before.push(b)
      walked += segLen
    } else {
      const f = Math.max(0, Math.min(1, (turnAt - walked) / segLen))
      const mid: GroundPoint = {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * f,
      }
      before.push(mid)
      after.push(mid, b)
      walked += segLen
    }
  }
  return [before, after]
}

// How far apart the dots of a leap lie, in metres.
const DOT_GAP = 0.2
/** Where a leap is at `t` of its way, 0 to 1: level over the ground, and up and down as a thrown thing goes. */
export function leapPoint(mark: Pick<Extract<GroundMark, { kind: "arc" }>, "from" | "to" | "peak">, t: number): { x: number; y: number; z: number } {
  const { from, to } = mark
  const [low, high] = [from.y ?? 0, to.y ?? 0]
  // A curve through both ends whose top is at the peak: the one control point's height that gives it.
  const top = Math.max(mark.peak, low + 0.3, high + 0.3)
  const [a, b] = [top - low, top - high]
  const middle = low + a + Math.sqrt(a * b)
  return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, y: (1 - t) ** 2 * low + 2 * t * (1 - t) * middle + t * t * high }
}
function leapArc(mark: Extract<GroundMark, { kind: "arc" }>): THREE.Object3D {
  const points: THREE.Vector3[] = []
  const at = (t: number) => {
    const p = leapPoint(mark, t)
    return new THREE.Vector3(p.x, p.y, p.z)
  }
  let last = at(0)
  let carry = DOT_GAP / 2
  for (let i = 1; i <= 64; i++) {
    const next = at(i / 64)
    const length = next.distanceTo(last)
    for (; carry <= length; carry += DOT_GAP) points.push(last.clone().lerp(next, carry / length))
    carry -= length
    last = next
  }
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 8, 6), material(mark.color, mark.opacity ?? 0.95), points.length)
  points.forEach((point, i) => dots.setMatrixAt(i, new THREE.Matrix4().setPosition(point)))
  dots.name = "leap-arc"
  dots.frustumCulled = false
  dots.renderOrder = 3
  dots.raycast = () => {}
  return dots
}

/** The marks as one group of flat shapes, to be added to the stage's world. With `drape`, the unit rings follow the ground. */
export function buildGroundMarks(marks: readonly GroundMark[], drape?: GroundDrape): THREE.Group {
  const group = new THREE.Group()
  group.name = "ground-marks"
  const animatedMaterials: THREE.ShaderMaterial[] = []
  const fading: Fading[] = []

  for (const mark of marks) {
    if (mark.kind === "ring") {
      if (mark.role) {
        const ring = createUnitRingMesh({
          role: mark.role,
          radius: mark.radius,
          color: mark.color,
          opacity: mark.opacity ?? (mark.role === "ally" ? 0.68 : 0.92),
        })
        flat(ring, mark.at)
        drape?.lay(ring, mark.at, ring.material.uniforms.uHalf.value)
        animatedMaterials.push(ring.material)
        group.add(ring)
      } else {
        const width = mark.width ?? 0.045
        if (mark.dashed) {
          const dashes = Math.max(12, Math.round(mark.radius * 9))
          for (let i = 0; i < dashes; i++) {
            const start = (i / dashes) * Math.PI * 2
            group.add(flat(new THREE.Mesh(new THREE.RingGeometry(mark.radius - width / 2, mark.radius + width / 2, 6, 1, start, (Math.PI * 2) / dashes / 2), material(mark.color, mark.opacity ?? 0.7)), mark.at))
          }
        } else group.add(flat(new THREE.Mesh(new THREE.RingGeometry(mark.radius - width / 2, mark.radius + width / 2, 64), material(mark.color, mark.opacity ?? 0.8)), mark.at))
      }
    } else if (mark.kind === "aoe") {
      const { mesh, half } = createAoeMesh(mark)
      flat(mesh, mark.at)
      if (half <= AOE_DRAPED) drape?.lay(mesh, mark.at, half)
      animatedMaterials.push(mesh.material)
      group.add(mesh)
    } else if (mark.kind === "shimmer") {
      const { mesh, half } = createShimmerMesh(mark)
      flat(mesh, mark.at, LIFT + 0.004)
      drape?.lay(mesh, mark.at, half)
      animatedMaterials.push(mesh.material)
      if (mark.seconds) fading.push({ mark, material: mesh.material })
      group.add(mesh)
    } else if (mark.kind === "spot") {
      group.add(flat(new THREE.Mesh(new THREE.CircleGeometry(mark.radius ?? 0.09, 20), material(mark.color, 0.9)), mark.at))
    } else if (mark.kind === "arc") {
      group.add(leapArc(mark))
    } else if (mark.kind === "steps") {
      const baseOpacity = mark.opacity ?? 0.85
      // Smooth glowing path spline on the floor, changing colour cleanly where normal movement ends and Dash begins.
      if (mark.turnAt !== undefined && mark.after) {
        const [walkPart, dashPart] = splitPathAt(mark.path, mark.turnAt)
        addPathRibbon(group, walkPart, mark.color, baseOpacity * 0.42, 0.068)
        addPathRibbon(group, dashPart, mark.after, baseOpacity * 0.34, 0.064)
      } else {
        addPathRibbon(group, mark.path, mark.color, baseOpacity * 0.42, 0.068)
      }
      // Subtle footsteps along the spline, alternating left and right as someone walks.
      let walked = 0
      let carry = 0.35
      for (let i = 1; i < mark.path.length; i++) {
        const a = mark.path[i - 1]
        const b = mark.path[i]
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        if (length < 1e-4) continue
        const ux = (b.x - a.x) / length
        const uz = (b.z - a.z) / length
        let d = carry
        for (; d < length; d += 0.45) {
          const along = walked + d
          const side = Math.round(along / 0.45) % 2 ? 0.075 : -0.075
          const past = mark.turnAt !== undefined && along > mark.turnAt
          const step = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), material(past ? (mark.after ?? mark.color) : mark.color, baseOpacity * (past ? 0.65 : 0.9)))
          flat(step, { x: a.x + ux * d - uz * side, z: a.z + uz * d + ux * side, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * (d / length) }, LIFT + 0.002)
          step.scale.set(1, 1.55, 1)
          step.rotation.z = Math.atan2(ux, uz)
          group.add(step)
        }
        // What is left of this stride falls in the next stretch, however short the stretches are.
        carry = d - length
        walked += length
      }
      // Terminal anchor ring at the path's destination.
      const end = mark.path[mark.path.length - 1]
      if (end && mark.path.length >= 2) {
        const endColor = mark.turnAt !== undefined && walked > mark.turnAt ? (mark.after ?? mark.color) : mark.color
        const cap = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.14, 24), material(endColor, baseOpacity * 0.9))
        flat(cap, end, LIFT + 0.003)
        group.add(cap)
      }
    } else {
      for (const [a, b] of mark.segments) {
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        if (length < 1e-4) continue
        const strip = flat(new THREE.Mesh(new THREE.PlaneGeometry(length, 0.035), material(mark.color, mark.opacity ?? 0.5)), { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: ((a.y ?? 0) + (b.y ?? 0)) / 2 })
        strip.rotation.z = Math.atan2(-(b.z - a.z), b.x - a.x)
        group.add(strip)
      }
    }
  }
  group.userData.ringMaterials = animatedMaterials
  group.userData.fading = fading
  return group
}

/** Advances time on the animated decals inside a ground-marks group (pass 0 for reduced motion, which holds them still). */
export function updateGroundMarks(group: THREE.Group, time: number) {
  const mats = group.userData.ringMaterials as THREE.ShaderMaterial[] | undefined
  if (!mats?.length) return
  for (let i = 0; i < mats.length; i++) {
    mats[i].uniforms.uTime.value = time
  }
  for (const { mark, material } of (group.userData.fading ?? []) as Fading[]) {
    const full = mark.opacity ?? 0.85
    if (!time || !mark.seconds) {
      material.uniforms.uOn.value = full
      continue
    }
    const began = shimmerBegan.get(mark) ?? time
    shimmerBegan.set(mark, began)
    const age = time - began
    material.uniforms.uOn.value = full * Math.max(0, Math.min(1, age / SHIMMER_IN, (mark.seconds - age) / SHIMMER_OUT))
  }
}

/**
 * The char fire leaves under someone it fells: ragged discs laid over each other in one mesh, so it darkens softly to
 * the middle. It shares the plain marks' material, so it compiles no shader of its own. Free it with `disposeGroundMarks`.
 */
export function createScorchMark(at: GroundPoint, radius: number) {
  const discs = 10
  const around = 40
  const turn = Math.random() * Math.PI * 2
  const positions: number[] = []
  const indices: number[] = []
  for (let d = 0; d < discs; d++) {
    const center = positions.length / 3
    positions.push(0, 0, 0)
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2
      const ragged = 1 + 0.08 * Math.sin(a * 3 + turn) + 0.06 * Math.sin(a * 7 + turn * 2) + 0.05 * Math.sin(a * 13 + d * 0.7)
      const r = radius * (1 - (d / discs) * 0.72) * ragged
      positions.push(Math.cos(a) * r, Math.sin(a) * r, 0)
      indices.push(center, center + 1 + i, center + 1 + ((i + 1) % around))
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  const mat = material("#120b08", 0)
  const mesh = flat(new THREE.Mesh(geo, mat), at)
  const group = new THREE.Group()
  group.name = "scorch"
  group.add(mesh)
  return {
    group,
    update(strength: number) {
      mat.opacity = 0.13 * strength
    },
  }
}

/** Frees what a group of marks holds. */
export function disposeGroundMarks(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    ;(mesh.material as THREE.Material | undefined)?.dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
  group.userData.ringMaterials = []
  group.userData.fading = []
}
