import * as THREE from "three"

// The game's numbered d20, for the roll card (packages/ui/src/stage/d20.tsx) and for the panel in a headset (vr-die.ts):
// its shape, its colours, its painted faces, how it lies on the face rolled, and how it tumbles there.

// How a die's metal looks: burnished bronze, bright gold for a natural 20 that succeeds, and charred black with embers
// glowing through for a natural 1 that fails. `color` is the die with no numbers. A numbered one is painted: it glows
// through its own paint, so an ember lights and the char round it stays black, and its roughness and metalness are
// shares of what its relief sheet says.
export const DIE_TONES = {
  base: { color: 0x7a4e2a, emissive: 0x000000, glow: 0, metalness: 1, roughness: 1 },
  gold: { color: 0xd8a64c, emissive: 0xb07a24, glow: 0.4, metalness: 1, roughness: 0.75 },
  char: { color: 0x1c1410, emissive: 0xff5a1e, glow: 0.9, metalness: 0.3, roughness: 2 },
}
export type DieTone = keyof typeof DIE_TONES

/** The lights over the die: from the sky and the ground, and two with a place of their own. */
export const DIE_LIGHTS = {
  sky: { color: 0xf3e6c8, ground: 0x1c1410, intensity: 1.4 },
  sun: { color: 0xffe2b0, intensity: 2.2, from: [-1.5, 2, 3] },
  fill: { color: 0xc79a5a, intensity: 0.7, from: [2, -1.5, 2] },
} as const
/** The lens it is seen through on the page. */
export const DIE_LENS = { fov: 30, distance: 4.4 }

// A numbered die's faces are painted on one sheet, a cell to a face: the face's colour, a line inside its edges, a gem
// in each corner and its number, cut into the metal. Each face is a triangle in its cell, point up, so the number reads
// upright with that corner on top. The bare corner of the first cell holds the metal of the die's edges.
const CELL = 256
const COLUMNS = 5
const ROWS = 4
const CORNERS = [
  [0.5, 0.93],
  [0.03, 0.116],
  [0.97, 0.116],
] as const
const CENTRE = 0.387
/** Where the edges' metal is, in the first cell, from its top left corner. */
const EDGE = { u: 0.2, v: 0.36 }
/** `cut` is the shade at the top of a number, where it goes into the metal, and `lip` the light on the edge below it. */
export const DIE_INKS: Record<DieTone, { light: string; dark: string; number: string; bevel: string; cut: string; lip: string; edge: [string, string, string] }> = {
  base: { light: "#8a5830", dark: "#3b2112", number: "#ffedc4", bevel: "rgba(232,184,110,.75)", cut: "rgba(20,9,3,.95)", lip: "rgba(255,214,150,.45)", edge: ["#94662c", "#e0b061", "#f8dca0"] },
  gold: { light: "#ffdc8c", dark: "#c08c34", number: "#3a1d08", bevel: "rgba(255,248,222,.85)", cut: "rgba(60,28,4,.9)", lip: "rgba(255,250,228,.85)", edge: ["#d9a44a", "#ffe3a0", "#fffaea"] },
  char: { light: "#231813", dark: "#0a0605", number: "#ff8a4a", bevel: "rgba(255,120,60,.4)", cut: "rgba(0,0,0,1)", lip: "rgba(255,96,32,.5)", edge: ["#17100c", "#33241b", "#6b3520"] },
}

// The face's triangle in its cell, drawn in toward its middle by `share`.
const corner = (x: number, y: number, [u, v]: readonly [number, number], share: number) => [x + CELL * (0.5 + (u - 0.5) * share), y + CELL * (1 - (CENTRE + (v - CENTRE) * share))] as const
function outline(g: CanvasRenderingContext2D, x: number, y: number, share: number, width: number) {
  g.beginPath()
  for (const [i, at] of CORNERS.entries()) {
    const [px, py] = corner(x, y, at, share)
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  }
  g.closePath()
  g.lineWidth = width
  g.lineJoin = "round"
  g.stroke()
}
function gems(g: CanvasRenderingContext2D, x: number, y: number) {
  for (const at of CORNERS) {
    const [px, py] = corner(x, y, at, 0.7)
    const r = CELL * 0.016
    g.beginPath()
    g.moveTo(px, py - r)
    g.lineTo(px + r, py)
    g.lineTo(px, py + r)
    g.lineTo(px - r, py)
    g.fill()
  }
}
function number(g: CanvasRenderingContext2D, n: number, cx: number, cy: number) {
  g.font = `bold ${CELL * 0.34}px ui-serif, Georgia, "Times New Roman", serif`
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.fillText(String(n), cx, cy + CELL * 0.024)
  // A bar under 6 and 9 tells them apart.
  if (n === 6 || n === 9) g.fillRect(cx - CELL * 0.07, cy + CELL * 0.17, CELL * 0.14, CELL * 0.02)
}
function sheet(paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = CELL * COLUMNS
  canvas.height = CELL * ROWS
  const g = canvas.getContext("2d")
  if (g) paint(g)
  return canvas
}
const eachFace = (paint: (n: number, x: number, y: number, cx: number, cy: number) => void) => {
  for (let f = 0; f < 20; f++) {
    const x = (f % COLUMNS) * CELL
    const y = Math.floor(f / COLUMNS) * CELL
    paint(f + 1, x, y, x + CELL * 0.5, y + CELL * (1 - CENTRE))
  }
}
// The marks of long use: fine strokes, the same on every die.
function wear(g: CanvasRenderingContext2D, x: number, y: number, seed: number, strokes: number, light: string, dark: string) {
  let s = seed * 7919 + 17
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647
  g.save()
  g.beginPath()
  g.rect(x, y, CELL, CELL)
  g.clip()
  g.lineWidth = 0.8
  for (let i = 0; i < strokes; i++) {
    const px = x + next() * CELL
    const py = y + next() * CELL
    const turn = next() * Math.PI
    const long = 3 + next() * 14
    g.strokeStyle = i % 2 ? light : dark
    g.beginPath()
    g.moveTo(px, py)
    g.lineTo(px + Math.cos(turn) * long, py + Math.sin(turn) * long)
    g.stroke()
  }
  g.restore()
}

const sheets = new Map<DieTone, HTMLCanvasElement>()
export function dieSheet(tone: DieTone) {
  const made = sheets.get(tone)
  if (made) return made
  const ink = DIE_INKS[tone]
  const canvas = sheet((g) => {
    eachFace((n, x, y, cx, cy) => {
      const fill = g.createRadialGradient(cx, cy, 6, cx, cy, CELL * 0.6)
      fill.addColorStop(0, ink.light)
      fill.addColorStop(1, ink.dark)
      g.fillStyle = fill
      g.fillRect(x, y, CELL, CELL)
      wear(g, x, y, n, 60, "rgba(255,226,170,.04)", "rgba(0,0,0,.07)")
      g.strokeStyle = ink.bevel
      outline(g, x, y, 0.88, 3)
      g.globalAlpha = 0.55
      outline(g, x, y, 0.8, 1.2)
      g.globalAlpha = 1
      g.fillStyle = ink.bevel
      gems(g, x, y)
      // Cut into the metal: shaded where the number goes in, lit along the edge below it.
      g.fillStyle = ink.lip
      number(g, n, cx + 1.2, cy + 2)
      g.fillStyle = ink.cut
      number(g, n, cx - 1, cy - 1.8)
      g.fillStyle = ink.number
      number(g, n, cx, cy)
    })
    // Across an edge, from the one face to the other: worn bright along the middle.
    const [shade, metal, shine] = ink.edge
    const w = CELL * EDGE.u
    const across = g.createLinearGradient(0, 0, w, 0)
    across.addColorStop(0, shade)
    across.addColorStop(0.28, metal)
    across.addColorStop(0.5, shine)
    across.addColorStop(0.72, metal)
    across.addColorStop(1, shade)
    g.fillStyle = across
    g.fillRect(0, 0, w, CELL * EDGE.v)
  })
  sheets.set(tone, canvas)
  return canvas
}

// How the metal lies, the same for every tone: height in red, roughness in green, metalness in blue. The numbers are cut
// in and filled with a duller paint, so they read whatever the metal reflects.
let relief: HTMLCanvasElement | undefined
function dieRelief() {
  relief ??= sheet((g) => {
    eachFace((n, x, y, cx, cy) => {
      g.fillStyle = "rgb(180,104,226)"
      g.fillRect(x, y, CELL, CELL)
      wear(g, x, y, n, 110, "rgba(196,80,230,.3)", "rgba(166,134,222,.3)")
      // Soft edges give the light a slope to catch.
      g.shadowBlur = 3
      g.strokeStyle = g.fillStyle = g.shadowColor = "rgb(236,64,250)"
      outline(g, x, y, 0.88, 3)
      gems(g, x, y)
      g.fillStyle = g.shadowColor = "rgb(60,170,70)"
      number(g, n, cx, cy)
      g.shadowBlur = 0
      g.shadowColor = "transparent"
    })
    g.fillStyle = "rgb(200,66,255)"
    g.fillRect(0, 0, CELL * EDGE.u, CELL * EDGE.v)
  })
  return relief
}

export function dieTexture(tone: DieTone) {
  const map = new THREE.CanvasTexture(dieSheet(tone))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Metal is dark with nothing to reflect. This is a candlelit room around the viewer, worked out from the way a ray
// leaves the die, so it costs no picture and no passes: a tall window over the left shoulder, a low fire to the right,
// and a pale wall behind that finds the rims.
const ROOM = /* glsl */ `
vec3 dieRoom( vec3 r, float rough ) {
	float soft = 0.1 + rough * 0.7;
	vec3 room = mix( vec3( 0.2, 0.1, 0.045 ), vec3( 0.62, 0.5, 0.36 ), smoothstep( -0.75, 0.8, r.y ) );
	vec2 w = abs( r.xy - vec2( -0.44, 0.52 ) ) - vec2( 0.16, 0.26 );
	float window = ( 1.0 - smoothstep( 0.0, soft, max( w.x, w.y ) ) ) * smoothstep( -0.3, 0.2, r.z );
	float fire = pow( max( dot( r, vec3( 0.66, -0.62, 0.42 ) ), 0.0 ), mix( 20.0, 4.0, rough ) );
	float rim = smoothstep( 0.3, 0.9, length( r.xy ) ) * smoothstep( 0.2, -0.5, r.z );
	return room + vec3( 2.6, 2.1, 1.4 ) * window + vec3( 1.2, 0.52, 0.16 ) * fire + vec3( 0.72, 0.46, 0.24 ) * rim;
}
`
/** The die's metal. A numbered one takes its painted sheet as `map`, and carries its own relief. */
export function dieMaterial(numbered: boolean) {
  const { color, metalness, roughness } = DIE_TONES.base
  const mat = new THREE.MeshStandardMaterial(numbered ? { metalness, roughness } : { color, metalness: 0.9, roughness: 0.42 })
  if (numbered) {
    const cut = new THREE.CanvasTexture(dieRelief())
    cut.anisotropy = 4
    mat.bumpMap = mat.roughnessMap = mat.metalnessMap = cut
    mat.bumpScale = 3
    mat.addEventListener("dispose", () => cut.dispose())
  }
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${ROOM}\nvoid main() {`)
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\nradiance += dieRoom( reflect( - geometryViewDir, geometryNormal ), material.roughness );")
  }
  mat.customProgramCacheKey = () => "d20"
  return mat
}

// How much of each face is flat. The rest is given to the edges.
const FLAT = 0.9
/**
 * An icosahedron, a unit from its middle to a corner. Numbered, its first twenty triangles are the faces, in order, each
 * with its cell of the sheet, and its edges and corners after them are bevelled. A bevel takes the light of the faces on
 * either side of it and turns from one to the other, so it reads as round.
 */
export function dieGeometry(numbered: boolean) {
  const solid = new THREE.IcosahedronGeometry(1, 0)
  if (!numbered) return solid
  const at = solid.getAttribute("position")
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const put = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => {
    position.push(p.x, p.y, p.z)
    normal.push(n.x, n.y, n.z)
    uv.push(u, v)
  }
  type Point = { p: THREE.Vector3; n: THREE.Vector3; u: number; v: number }
  const flank = new THREE.Vector3()
  const fromA = new THREE.Vector3()
  // A triangle of the bevel, wound to face outward, in the edges' metal.
  const bevel = (a: Point, b: Point, c: Point) => {
    flank.subVectors(b.p, a.p).cross(fromA.subVectors(c.p, a.p))
    for (const { p, n, u, v } of flank.dot(a.p) < 0 ? [a, c, b] : [a, b, c]) put(p, n, ((0.04 + u * 0.92) * EDGE.u) / COLUMNS, 1 - ((0.1 + v * 0.8) * EDGE.v) / ROWS)
  }
  // The faces, each kept to its flat part, and what is left between them to bridge.
  const edges = new Map<string, { n: THREE.Vector3; ends: THREE.Vector3[] }[]>()
  const caps = new Map<string, { out: THREE.Vector3; round: { p: THREE.Vector3; n: THREE.Vector3 }[] }>()
  const name = (v: THREE.Vector3) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`.replaceAll("-0.000", "0.000")
  for (let f = 0; f < 20; f++) {
    const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, f * 3 + k))
    const middle = corners.reduce((sum, c) => sum.add(c), new THREE.Vector3()).divideScalar(3)
    const n = middle.clone().normalize()
    const flat = corners.map((c) => c.clone().lerp(middle, 1 - FLAT))
    for (const [k, [u, v]] of CORNERS.entries()) {
      put(flat[k], n, ((f % COLUMNS) + u) / COLUMNS, 1 - (Math.floor(f / COLUMNS) + 1 - v) / ROWS)
      const cap = caps.get(name(corners[k])) ?? { out: corners[k].clone().normalize(), round: [] }
      cap.round.push({ p: flat[k], n })
      caps.set(name(corners[k]), cap)
      const ends = [k, (k + 1) % 3].sort((a, b) => (name(corners[a]) < name(corners[b]) ? -1 : 1))
      const edge = ends.map((e) => name(corners[e])).join("|")
      edges.set(edge, [...(edges.get(edge) ?? []), { n, ends: ends.map((e) => flat[e]) }])
    }
  }
  for (const [one, two] of edges.values()) {
    const [a, b] = one.ends.map((p, i) => ({ p, n: one.n, u: 0, v: i }))
    const [c, d] = two.ends.map((p, i) => ({ p, n: two.n, u: 1, v: i }))
    bevel(a, b, c)
    bevel(b, d, c)
  }
  for (const { out, round } of caps.values()) {
    const top = { p: round.reduce((sum, r) => sum.add(r.p), new THREE.Vector3()).divideScalar(round.length), n: out, u: 0.5, v: 0.5 }
    const east = round[0].p.clone().sub(top.p).normalize()
    const north = out.clone().cross(east)
    const turn = ({ p }: { p: THREE.Vector3 }) => Math.atan2(flank.subVectors(p, top.p).dot(north), flank.dot(east))
    const ring = [...round].sort((a, b) => turn(a) - turn(b))
    ring.forEach((r, i) => bevel(top, { ...r, u: 0.28, v: 0.5 }, { ...ring[(i + 1) % ring.length], u: 0.28, v: 0.5 }))
  }
  solid.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3))
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  return geo
}

/** Rest on a face, counted from 0: that face square to the viewer, its first corner straight up. */
export function restOn(geo: THREE.BufferGeometry, f: number) {
  const p = geo.getAttribute("position")
  const a = new THREE.Vector3().fromBufferAttribute(p, f * 3)
  const b = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 1)
  const c = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 2)
  const center = a.clone().add(b).add(c).divideScalar(3)
  const toFront = new THREE.Quaternion().setFromUnitVectors(center.clone().normalize(), new THREE.Vector3(0, 0, 1))
  const corner = a.clone().sub(center).applyQuaternion(toFront)
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(corner.x, corner.y)).multiply(toFront)
}

/** How a die waits to be rolled: tilted, with no face square to the viewer. */
export const DIE_TILTED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5)
const ABOUT = new THREE.Vector3(0.3, 1, 0.15).normalize()
/** Waiting, the die turns slowly and rises and falls a little. Returns its height. `t` is in seconds. */
export function idleDie(q: THREE.Quaternion, t: number) {
  q.setFromAxisAngle(ABOUT, t * 0.7).multiply(DIE_TILTED)
  return Math.sin(t * 1.6) * 0.04
}

export interface Tumble {
  from: THREE.Quaternion
  rest: THREE.Quaternion
  axis: THREE.Vector3
  turns: number
}
export const throwDie = (from: THREE.Quaternion, rest: THREE.Quaternion): Tumble => ({
  from: from.clone(),
  rest,
  axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
  turns: Math.PI * 2 * (2 + Math.random()),
})
const spun = new THREE.Quaternion()
/** The die `t` of the way, 0 to 1, through its tumble. Returns its height. */
export function tumbleDie(q: THREE.Quaternion, { from, rest, axis, turns }: Tumble, t: number, numbered = true) {
  // A numbered die slows more gently, so its face cannot be read until it lands.
  spun.setFromAxisAngle(axis, turns * (1 - t) ** (numbered ? 2 : 3)).multiply(rest)
  // The tumble takes over from wherever the die was turned, so it never jumps.
  q.copy(from).slerp(spun, Math.min(1, t / 0.12))
  return Math.sin(t * Math.PI) * 0.15
}
