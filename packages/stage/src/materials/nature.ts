import * as THREE from "three"
import { BAKED, CAVITY_FRAGMENT, NOISE, NOISE_TEX, type SharedUniforms, stageMaterial, WIND_GUST } from "./atmosphere"
import { RAIN_SLOPE, wetKey, wetSurface, type WetSurface } from "./wetness"
import type { MaterialContext } from "./surfaces"

// Natural surfaces painted from world position, so they need no uv and never tile: weathered rock with moss and lichen,
// a meadow floor, grass blades and running water.

// Bends the normal by a height field's screen-space gradient (the same trick as the masonry relief).
const PERTURB = /* glsl */ `
vec3 nPerturb(vec3 sp, vec3 n, vec2 dh, float fd){
 vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, n), r2 = cross(n, dx);
 float det = dot(dx, r1) * fd;
 return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}`

// With `shared` the pattern stays put on a bank that goes by a boat adrift. The water's does not: it goes with the boat.
const WORLD_VERTEX = (s: THREE.WebGLProgramParametersWithUniforms, shared?: SharedUniforms) => {
  const world = "(modelMatrix * vec4(transformed, 1.0)).xyz"
  if (shared) s.uniforms.uBank = shared.bank
  s.vertexShader = s.vertexShader
    .replace("#include <common>", `#include <common>\nvarying vec3 vNWorld; varying vec3 vNNormalW;${shared ? BAKED : ""}`)
    .replace("#include <fog_vertex>", `#include <fog_vertex>\nvNWorld = ${shared ? `baked(${world})` : world}; vNNormalW = normalize(mat3(modelMatrix) * objectNormal);`)
}

export interface RockOptions extends WetSurface {
  a?: string
  b?: string
  moss?: string
  mossLight?: string
  lichen?: string
  mossAmount?: number
  lichenAmount?: number
  relief?: number
  scale?: number
  seed?: number
}

// Weathered field stone: broad mottling, fine grain, hairline cracks and vertical weather streaks, with moss that
// gathers on upward faces, in hollows and toward the foot, and pale lichen rosettes on bare stone. Projected three
// ways from world position, so a menhir, a boulder and a flagstone share the same rock.
export function rock(ctx: MaterialContext, name: string, o: RockOptions = {}) {
  const u = {
    rA: { value: new THREE.Color(o.a || "#5d625c") },
    rB: { value: new THREE.Color(o.b || "#7a7d74") },
    rMossDark: { value: new THREE.Color(o.moss || "#2f4a26") },
    rMossLit: { value: new THREE.Color(o.mossLight || "#5a7a34") },
    rLichen: { value: new THREE.Color(o.lichen || "#a9b39a") },
    rMossAmt: { value: o.mossAmount ?? 0.5 },
    rLichenAmt: { value: o.lichenAmount ?? 0.5 },
    rRelief: { value: o.relief ?? 0.5 },
    rScale: { value: o.scale ?? 1 },
    rSeed: { value: o.seed ?? ctx.rand(0, 50) },
  }
  const m = new THREE.MeshStandardMaterial({ name, color: "#ffffff", roughness: 0.9, metalness: 0 })
  m.userData.uniforms = u
  return stageMaterial(m, ctx.shared, "rock" + wetKey(o), (s) => {
    Object.assign(s.uniforms, u)
    WORLD_VERTEX(s, ctx.shared)
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vNWorld; varying vec3 vNNormalW;
uniform vec3 rA, rB, rMossDark, rMossLit, rLichen; uniform float rMossAmt, rLichenAmt, rRelief, rScale, rSeed;
${NOISE}
${NOISE_TEX}
${PERTURB}
vec3 rW(vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); return w / max(w.x + w.y + w.z, 1e-4); }
vec4 rTri(vec3 p, vec3 w, float s){
 vec3 q = p * s + vec3(rSeed * .17, rSeed * .29, rSeed * .41);
 return sNoise(q.yz) * w.x + sNoise(q.xz) * w.y + sNoise(q.xy) * w.z;
}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 rP = vNWorld; vec3 rN = normalize(vNNormalW); vec3 rWt = rW(rN);
float rFoot = max(length(dFdx(rP)), length(dFdy(rP)));
float rSharp = 1.0 - smoothstep(.02, .14, rFoot);
vec4 rLo = rTri(rP, rWt, .16 * rScale);
vec4 rMid = rTri(rP + vec3(rLo.gr * .42, rLo.r * .3), rWt, .38 * rScale);
vec4 rHi = rTri(rP + vec3(rLo.rg * .32, rLo.r * .24), rWt, .68 * rScale);
float rBig = rLo.r * .72 + rMid.r * .28;
float rCrack = (1.0 - smoothstep(.02, .11, rLo.a)) * smoothstep(.34, .7, rLo.r);
rCrack = max(rCrack, (1.0 - smoothstep(.015, .07, rHi.a)) * smoothstep(.45, .78, rLo.g) * .45 * rSharp);
float rPatch = rLo.r * .55 + rMid.r * .3 + rHi.b * .15;
float rUp = smoothstep(-.15, .75, rN.y);
float rFootY = 1.0 - smoothstep(.2, 1.6, rP.y);
float rCav = 1.0 - smoothstep(.32, .62, rBig);
float rMoss = smoothstep(.56, .68, rPatch * .58 + rUp * .3 + rCav * .15 + rFootY * .16 + rCrack * .18 + (rMossAmt - .5) * .55);
vec3 rStone = mix(rA, rB, smoothstep(.26, .74, rBig));
rStone *= .84 + .32 * (rHi.r * .55 + rHi.g * .45);
rStone *= 1.0 - .3 * smoothstep(.44, .82, sNoise(vec2((rP.x + rP.z) * .42, rP.y * .065 + rSeed * .13)).r);
rStone = mix(rStone, rStone * vec3(.92, 1.0, .95) * 1.18, smoothstep(.54, .82, rMid.g) * .4);
rStone *= 1.0 - .42 * rCrack * (.45 + .55 * rSharp);
float rLich = smoothstep(.66, .82, 1.0 - rHi.b) * smoothstep(.42, .72, rMid.r) * (1.0 - rMoss) * rLichenAmt;
if (rSharp > 0.001 && rMoss < 0.999 && rLichenAmt > 0.0) {
 rLich = max(rLich, smoothstep(.74, .88, 1.0 - rTri(rP, rWt, 1.45 * rScale).b) * smoothstep(.48, .76, rLo.r) * (1.0 - rMoss) * rLichenAmt * .75 * rSharp);
}
rStone = mix(rStone, rLichen, rLich * .52);
vec3 rMossC = mix(rMossDark, rMossLit, smoothstep(.28, .74, rMid.g) * (.55 + .45 * rUp));
rMossC *= .86 + .28 * rHi.r;
vec3 rCol = mix(rStone, rMossC, rMoss);
rCol *= mix(.45, 1.0, smoothstep(0.0, .9, rP.y));
float rStrata = sin((rP.y + rLo.r * 1.5 + rLo.g * .45) * 5.2 * rScale) * .5 + .5;
float rH = mix(rLo.r * .56 + rLo.g * .18 + rStrata * .12 + rHi.r * .14 * rSharp - rCrack * .26, .56 + (rHi.g * .55 + rHi.r * .45) * .24, rMoss * .8);
cavityAO = 1.0 - .2 * rCrack * rSharp * (1.0 - rMoss);
diffuseColor.rgb *= rCol;`
      )
      .replace("#include <aomap_fragment>", CAVITY_FRAGMENT)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(.80 + (rHi.r - .5) * .16 + rCrack * .16 - rLich * .1, .98, rMoss), .55, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{ vec2 rDh = vec2(dFdx(rH), dFdy(rH));
  normal = nPerturb(-vViewPosition, normal, rDh * rRelief * (.38 + .62 * rSharp), faceDirection); }`
      )
    wetSurface(s, ctx.shared, o, "vNWorld", "vNNormalW.y", "rH")
  })
}

export interface MeadowOptions extends WetSurface {
  grass?: string
  grassDark?: string
  moss?: string
  dry?: string
  dirt?: string
  litter?: string
  dirtAmount?: number
  pebbles?: number
  litterAmount?: number
  flowers?: number
  relief?: number
  seed?: number
  // A worn track painted into the floor itself along these points [x, z], `pathWidth` metres across: bare trodden
  // earth down the middle, its edges wandering and broken where the grass and moss creep back in.
  path?: [number, number][]
  pathWidth?: number
  // Ground trodden bare inside these rectangles [x0, z0, x1, z1]: a camp, a fairground, the apron of a gate. The edge
  // wanders and frays over `wornEdge` metres (default 8), and grass keeps a hold in patches toward it.
  worn?: [number, number, number, number][]
  wornEdge?: number
}

// A path's points smoothed into a curve, a few to each stretch, so its bends are not corners.
function smoothPath(pts: [number, number][]) {
  if (pts.length < 3) return pts.map(([x, z]) => new THREE.Vector2(x, z))
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)))
  return curve.getPoints(Math.min(48, (pts.length - 1) * 3)).map((v) => new THREE.Vector2(v.x, v.z))
}

function pathBox(path: THREE.Vector2[] | null, pad: number) {
  if (!path) return new THREE.Vector4()
  const xs = path.map((p) => p.x)
  const zs = path.map((p) => p.y)
  return new THREE.Vector4(Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad)
}

// A meadow floor seen up close: broad patches of lush and dry grass and cushion moss, fine blade speckle, bare earth
// with pebbles, fallen leaves and the odd wildflower. Detail fades with distance so it never shimmers.
export function meadow(ctx: MaterialContext, name: string, o: MeadowOptions = {}) {
  const path = o.path?.length && o.path.length > 1 ? smoothPath(o.path) : null
  const u = {
    gGrass: { value: new THREE.Color(o.grass || "#3f6a34") },
    gDark: { value: new THREE.Color(o.grassDark || "#22401f") },
    gMoss: { value: new THREE.Color(o.moss || "#4d7a2c") },
    gDry: { value: new THREE.Color(o.dry || "#6a6a3a") },
    gSoilCol: { value: new THREE.Color(o.dirt || "#3d3226") },
    gLitter: { value: new THREE.Color(o.litter || "#6a4a2a") },
    gDirtAmt: { value: o.dirtAmount ?? 0.4 },
    gPebbles: { value: o.pebbles ?? 0.5 },
    gLitterAmt: { value: o.litterAmount ?? 0.4 },
    gFlowers: { value: o.flowers ?? 0.3 },
    gRelief: { value: o.relief ?? 0.6 },
    gSeed: { value: o.seed ?? ctx.rand(0, 50) },
    gPath: { value: path ?? [] },
    gPathW: { value: o.pathWidth ?? 1.4 },
    // The ground the path can reach: a floor far from it does not walk the path's line at every pixel.
    gPathBox: { value: pathBox(path, (o.pathWidth ?? 1.4) * 1.5) },
    gWorn: { value: (o.worn ?? []).map(([a, b, c, d]) => new THREE.Vector4(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d))) },
    gWornE: { value: o.wornEdge ?? 8 },
  }
  const worn = o.worn?.length ?? 0
  const m = new THREE.MeshStandardMaterial({ name, color: "#ffffff", roughness: 0.95, metalness: 0 })
  m.userData.uniforms = u
  if (path || worn) m.defines = { ...(path ? { GPATH: path.length } : {}), ...(worn ? { GWORN: worn } : {}) }
  return stageMaterial(m, ctx.shared, `meadow${path ? `path${path.length}` : ""}${worn ? `worn${worn}` : ""}` + wetKey(o), (s) => {
    Object.assign(s.uniforms, u)
    WORLD_VERTEX(s, ctx.shared)
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vNWorld; varying vec3 vNNormalW;
uniform vec3 gGrass, gDark, gMoss, gDry, gSoilCol, gLitter; uniform float gDirtAmt, gPebbles, gLitterAmt, gFlowers, gRelief, gSeed;
${NOISE}
${NOISE_TEX}
${PERTURB}
#ifdef GPATH
uniform vec2 gPath[GPATH]; uniform float gPathW; uniform vec4 gPathBox;
// How far a point lies from the path's line.
float gPathD(vec2 p){
 if (p.x < gPathBox.x || p.y < gPathBox.y || p.x > gPathBox.z || p.y > gPathBox.w) return 1e4;
 float d2 = 1e8;
 for (int i = 0; i < GPATH - 1; i++){ vec2 a = gPath[i], ab = gPath[i + 1] - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); vec2 q = p - a - ab * t; d2 = min(d2, dot(q, q)); }
 return sqrt(d2);
}
// 1 on the trodden earth, 0 off it. The half width swells and narrows along the way, the edge wanders over a metre or
// so and frays at the scale of a hand, and tongues of grass reach in from the verges.
float gPathMask(vec2 p, float d){
 float hw = gPathW * .5 * (.75 + .5 * sNoise(p * .045 + vec2(.41, .17)).r);
 vec4 wv = sNoise(p * .22 + vec2(.13, .29));
 float e = d - hw + (wv.r - .5) * gPathW * .55 + (wv.g - .5) * .22;
 float m = 1.0 - smoothstep(-.18, .22, e);
 m *= smoothstep(.18, .44, sNoise(p * .38 + vec2(.71, .19)).r + .45 * (1.0 - smoothstep(0.0, hw, d)));
 return m;
}
#endif
#ifdef GWORN
uniform vec4 gWorn[GWORN]; uniform float gWornE;
// 1 on ground trodden bare, 0 on the grass round it. The edge wanders by several metres and frays at a stride, and
// grass keeps a hold in patches that thicken toward it.
float gWornMask(vec2 p){
 float d = 1e4;
 for (int i = 0; i < GWORN; i++){ vec2 q = abs(p - (gWorn[i].xy + gWorn[i].zw) * .5) - (gWorn[i].zw - gWorn[i].xy) * .5; d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }
 if (d > gWornE * 1.5) return 0.0;
 vec4 wv = sNoise(p * .017 + vec2(.27, .61)); vec4 wf = sNoise(p * .16 + vec2(.13, .29));
 float e = d + (wv.r - .5) * gWornE * 2.2 + (wf.r - .5) * gWornE * .3;
 float m = 1.0 - smoothstep(-gWornE * .2, gWornE * .2, e);
 m *= smoothstep(.16, .46, sNoise(p * .07 + vec2(.71, .19)).r + .7 * smoothstep(0.0, gWornE * 1.6, -d));
 return m;
}
#endif
vec2 gH2(vec2 p){ return vec2(mhash(p + gSeed), mhash(p * 1.37 + 17.1 + gSeed)); }
// A pebble per cell where the cell's dice allow: x = coverage, y = dome height.
vec2 gPebble(vec2 p, float scale, float dens){
 vec2 c = p * scale, id = floor(c), f = fract(c); vec2 h = gH2(id);
 if (mhash(id * .71 + 3.3 + gSeed) > dens) return vec2(0.0);
 vec2 d = (f - (.25 + .5 * h)) * vec2(1.0, 1.0 + h.x * .8);
 float r = .08 + .14 * h.y, q = length(d) / r;
 return vec2(1.0 - smoothstep(.8, 1.0, q), sqrt(max(1.0 - q * q, 0.0)));
}
vec3 gDirtC(vec2 p, float sharp){
 vec4 n = sNoise(p * .32 + gSeed * .11);
 vec4 hi = sNoise(p * 1.4 + n.rg * .12);
 float crack = (1.0 - smoothstep(.02, .11, n.a)) * smoothstep(.35, .75, n.r) * sharp;
 return gSoilCol * mix(1.0, .72 + .48 * hi.r, sharp) * (.8 + .35 * n.r) * (1.0 - .22 * crack);
}
float gDirtMask(vec2 p){ return smoothstep(.58, .72, sWarp(p * .055 + vec2(.33, .19) + gSeed * .07) + gDirtAmt * .6 - .2); }
// The path's own mask is taken once, at the pixel: its neighbours' would change the relief by less than a pixel shows.
// So is a worn patch's.
#if defined(GPATH) && defined(GWORN)
#define G_DIRT(p) max(gDirtMask(p), max(gTrod, gBare))
#elif defined(GPATH)
#define G_DIRT(p) max(gDirtMask(p), gTrod)
#elif defined(GWORN)
#define G_DIRT(p) max(gDirtMask(p), gBare)
#else
#define G_DIRT(p) gDirtMask(p)
#endif`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec2 gP = vNWorld.xz;
float gFoot = fwidth(gP.x) + fwidth(gP.y);
float gSharp = 1.0 - smoothstep(.015, .09, gFoot);
float gMid = 1.0 - smoothstep(.06, .4, gFoot);
float gBig = sWarp(gP * .018 + gSeed * .13);
vec4 gMacro = sNoiseDual(gP * .065 + gSeed * .19);
vec4 gTuft = sNoise(gP * .42 + gMacro.rg * .12 + gSeed * .09);
vec4 gFine = gSharp > 0.001 ? sNoise(gP * 2.1 + gTuft.rg * .08) : vec4(.5);
vec3 gCol = mix(gDark, gGrass, smoothstep(.28, .72, gBig));
gCol = mix(gCol, gMoss, smoothstep(.5, .72, gMacro.r) * .75);
gCol = mix(gCol, gDry, smoothstep(.58, .8, gMacro.g) * .55);
gCol *= .8 + .4 * mix(.5, gTuft.r * .65 + gTuft.g * .35, gMid);
float gBl = gFine.r * .55 + gFine.g * .45;
gCol *= mix(1.0, .58 + .78 * gBl, gSharp * .85);
#ifdef GPATH
float gPd = gPathD(gP);
float gTrod = gPd < gPathW * 1.3 ? gPathMask(gP, gPd) : 0.0;
#endif
#ifdef GWORN
float gBare = gWornMask(gP);
#endif
float gDirt = G_DIRT(gP);
if (gDirt > 0.001) {
 vec3 gSoil = gDirtC(gP, gSharp);
 #ifdef GPATH
 // Down the middle the earth is packed, a shade paler, with darker scuffed hollows in it.
 gSoil *= mix(1.0, (1.28 + .16 * gTuft.r) * mix(1.0, .72, smoothstep(.54, .78, gTuft.b)), gTrod * (1.0 - smoothstep(0.0, gPathW * .4, gPd)));
 #endif
 gCol = mix(gCol, gSoil, gDirt);
}
float gPebMask = 0.0;
float gPebH = 0.0;
if (gSharp > 0.001) {
 // Fallen leaves: small rotated ovals in a share of cells.
 { vec2 c = gP * 5.0, id = floor(c), f = fract(c) - .5; vec2 h = gH2(id + 9.0);
   float a = h.x * 6.283; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f - (h - .5) * .5);
   float leaf = (1.0 - smoothstep(.8, 1.0, length(q / vec2(.2, .09)))) * step(mhash(id * 1.9 + gSeed), gLitterAmt * (.35 + gDirt * .8)) * gSharp;
   gCol = mix(gCol, gLitter * (.7 + .6 * h.y), leaf * .85); }
 // Pebbles: grey domes, lit on top.
 { vec2 pb = gPebble(gP, 3.2, gPebbles * (.12 + gDirt * .6));
   vec3 pc = mix(gSoilCol * 1.5, vec3(.26, .27, .25), .35 + .3 * mhash(floor(gP * 3.2) + 2.0)) * (.55 + .5 * pb.y);
   gPebMask = pb.x * gSharp;
   gPebH = pb.y;
   gCol = mix(gCol, pc, gPebMask); }
 // Wildflowers: rare bright specks in the grass.
 if (gDirt < 0.999) {
   vec2 c = gP * 9.0, id = floor(c), f = fract(c); vec2 h = gH2(id + 31.0);
   float fl = (1.0 - smoothstep(.04, .07, length(f - (.2 + .6 * h)))) * step(mhash(id * 2.3 + 5.0 + gSeed), gFlowers * .06) * (1.0 - gDirt) * gSharp;
   vec3 fc = h.x < .45 ? vec3(.62, .22, .32) : h.x < .75 ? vec3(.78, .78, .7) : vec3(.75, .45, .18);
   gCol = mix(gCol, fc, fl);
 }
}
float gClump = gTuft.r * .65 + gTuft.g * .35;
float gSoilCrack = (1.0 - smoothstep(.02, .11, gTuft.a)) * smoothstep(.35, .75, gTuft.r);
float gH = mix(gBl * .5 + gClump * .5, gTuft.g * .32 + gFine.r * .15 - gSoilCrack * .22, gDirt) * gSharp + gPebH * 1.6;
#if defined(GPATH) || defined(GWORN)
gH += gDirt * (gTuft.r * .85 + (1.0 - gTuft.b) * .35);
#endif
diffuseColor.rgb *= gCol;`
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(.95, .84 + .12 * gTuft.r, gDirt) - gPebMask * .14, .7, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{ vec2 gDh = vec2(dFdx(gH), dFdy(gH));
  normal = nPerturb(-vViewPosition, normal, gDh * gRelief * .08, faceDirection); }`
      )
    // Relief fades into the distance. A missing height sample isn't a depression.
    wetSurface(s, ctx.shared, o, "vNWorld", "vNNormalW.y", "mix(.65, gH * 2.1 + .14, gSharp)")
  })
}

export interface GrassOptions {
  base?: string
  tip?: string
  roughness?: number
  backlight?: number
}

// Grass blades and heather: each blade shades from a dark root to its tip colour along uv.y (0 at the root, 1 at the
// tip), and its tip sways in the wind. Blade normals point up, so a meadow lights like the ground it grows from.
// Past about 5 m blades flatten toward one shade and sway less, so thin far blades don't flicker.
// uv.x carries a per-tuft random value for colour variety. Casts no shadow: thousands of blades would only add noise.
// Opt-in sun-through-blade backlight translucency adapted from patch/forests (Victor Zakharov / Patch, MIT).
export function grass(ctx: MaterialContext, name: string, o: GrassOptions = {}) {
  const backlight = o.backlight ?? 0
  const hasBacklight = backlight > 0
  const u: Record<string, { value: unknown }> = {
    gBase: { value: new THREE.Color(o.base || "#1b2d18") },
    gTip: { value: new THREE.Color(o.tip || "#5c8040") },
    ...(hasBacklight ? { uGrassBacklight: { value: backlight } } : {}),
  }
  const m = new THREE.MeshStandardMaterial({ name, color: "#ffffff", roughness: o.roughness ?? 0.95, metalness: 0, side: THREE.DoubleSide })
  m.userData.noShadow = true
  m.userData.uniforms = u
  return stageMaterial(m, ctx.shared, hasBacklight ? "grass-lit" : "grass", (s) => {
    Object.assign(s.uniforms, u)
    s.uniforms.uTime = ctx.shared.time
    s.uniforms.uWind = ctx.shared.wind
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uTime, uWind; varying vec2 vGUv; varying float vGDist;\n${WIND_GUST}`).replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
vGUv = uv;
vec3 gWPos;
{ vec4 gp = vec4(position, 1.0);
#ifdef USE_BATCHING
 gp = batchingMatrix * gp;
#endif
#ifdef USE_INSTANCING
 gp = instanceMatrix * gp;
#endif
 gWPos = (modelMatrix * gp).xyz;
 vGDist = -(modelViewMatrix * gp).z; }
// Far off, a blade's tip is thinner than a pixel, and its sway makes it flicker in and out. So it sways less there.
float gSw = uv.y * uv.y * mix(1.0, .25, smoothstep(6.0, 20.0, vGDist));
float gPh = gWPos.x * .32 + gWPos.z * .25;
vec2 gWave = wGust(uTime * 1.15 - gPh);
float gFl = sin(uTime * 3.1 + gPh * 2.3) * (.14 + .22 * gWave.y);
transformed.x += (gWave.x * 1.15 + gFl) * gSw * uWind * .085;
transformed.z += (gWave.x * .65 + sin(uTime * 1.4 + gPh * 1.7) * .25) * gSw * uWind * .05;`
    )
    if (hasBacklight) s.uniforms.uSun = ctx.shared.sun
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        hasBacklight
          ? "#include <common>\nuniform vec3 gBase, gTip, uSun; uniform float uGrassBacklight; varying vec2 vGUv; varying float vGDist;"
          : "#include <common>\nuniform vec3 gBase, gTip; varying vec2 vGUv; varying float vGDist;"
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 gC = mix(gBase, gTip * (.78 + .44 * vGUv.x), smoothstep(0.0, .55, vGUv.y));
// With distance the pale tips settle toward one even shade, so subpixel blades stop sparkling against the ground.
gC = mix(gC, mix(gBase, gTip, .3), smoothstep(5.0, 18.0, vGDist) * .8);
diffuseColor.rgb *= gC;`
      )
    if (hasBacklight) {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#if NUM_DIR_LIGHTS > 0
 { vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
   float back = pow(max(dot(normalize(vViewPosition), -sunV), 0.0), 3.0);
   float tip = smoothstep(0.2, 1.0, vGUv.y);
   float fade = 1.0 - smoothstep(10.0, 28.0, vGDist);
   totalEmissiveRadiance += diffuseColor.rgb * vec3(1.05, 1.15, 0.6) * directionalLights[0].color * back * tip * fade * uGrassBacklight; }
#endif`
      )
    }
  })
}

export interface WaterOptions {
  color?: string
  reflect?: number
  ripple?: number
  flow?: [number, number]
  mirror?: number
  rise?: number
  rain?: number
  glint?: number
  glade?: { way: [number, number, number]; color?: string; gain?: number }
}

// Running water: a near-mirror that reflects the sky (and so the moon), shaped by directional swell and warped
// capillary ripples drifting downstream, with optional expanding rain rings.
// Wave trains and rain packets adapted from gokayfem/glsl-studies (liquids/lib/12_deep_water_swell.glsl &
// 14_rain_rings_on_a_pond.glsl, MIT).
export function water(ctx: MaterialContext, name: string, o: WaterOptions = {}) {
  const f = o.flow ?? [0, 1]
  const len = Math.hypot(f[0], f[1]) || 1
  const u = {
    wReflect: { value: o.reflect ?? 3 },
    wRipple: { value: o.ripple ?? 1 },
    wFlow: { value: new THREE.Vector2(f[0] / len, f[1] / len) },
    wMirror: { value: o.mirror ?? 0 },
    ...(o.rise ? { wRise: { value: o.rise } } : {}),
    ...(o.rain ? { wRain: { value: o.rain } } : {}),
    ...(o.glint ? { wGlint: { value: o.glint } } : {}),
    ...(o.glade ? { wGlade: { value: new THREE.Vector3(...o.glade.way).normalize() }, wGladeColor: { value: new THREE.Color(o.glade.color ?? "#cfe2f4").multiplyScalar(o.glade.gain ?? 1) } } : {}),
  }
  const m = new THREE.MeshStandardMaterial({ name, color: o.color || "#081218", roughness: 0.07, metalness: 0 })
  m.userData.noShadow = true
  m.userData.uniforms = u
  // The stage draws a planar reflection for water that asks for one (render/mirror.ts).
  if (o.mirror) {
    m.userData.mirror = true
    m.defines = { ...m.defines, WMIRROR: "" }
  }
  if (o.rise) m.defines = { ...m.defines, WRISE: "" }
  if (o.rain) m.defines = { ...m.defines, WRAIN: "" }
  if (o.glint) m.defines = { ...m.defines, WGLINT: "" }
  if (o.glade) m.defines = { ...m.defines, WGLADE: "" }
  const key = `water${o.mirror ? "mirror" : ""}${o.rise ? "rise" : ""}${o.rain ? "rain" : ""}${o.glint ? "glint" : ""}${o.glade ? "glade" : ""}`
  return stageMaterial(m, ctx.shared, key, (s) => {
    Object.assign(s.uniforms, u)
    s.uniforms.uTime = ctx.shared.time
    s.uniforms.tReflect = ctx.shared.reflectMap
    s.uniforms.uReflectMatrix = ctx.shared.reflectMatrix
    s.uniforms.uMirrorOn = ctx.shared.mirrorOn
    WORLD_VERTEX(s)
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vNWorld; varying vec3 vNNormalW;
uniform float wReflect, wRipple, uTime; uniform vec2 wFlow;
#ifdef WMIRROR
uniform sampler2D tReflect; uniform mat4 uReflectMatrix; uniform float uMirrorOn, wMirror;
#endif
#ifdef WRISE
uniform float wRise;
#endif
#ifdef WRAIN
uniform float wRain;
#endif
#ifdef WGLINT
uniform float wGlint;
#endif
#ifdef WGLADE
uniform vec3 wGlade, wGladeColor;
#endif
${NOISE}
${NOISE_TEX}
vec2 wCoord(vec2 p){ return vec2(dot(p, vec2(wFlow.y, -wFlow.x)), dot(p, wFlow)); }
float wSwell(vec2 q){
 float a = .85 * q.y + .32 * q.x - 1.05 * uTime + .35 * sin(.22 * q.y - .26 * q.x);
 float b = .52 * q.y - .41 * q.x - .82 * uTime;
 float grp = .82 + .18 * cos(.14 * q.y + .12 * q.x - .24 * uTime);
 return grp * (.26 * sin(a) - .042 * cos(2.0 * a))
      + .11 * sin(b)
      + .055 * sin(1.35 * q.y + .45 * q.x - 1.3 * uTime + .9 * sin(b));
}
float wCap(vec2 q){
 vec2 w = q + vec2(.13 * sin(.91 * q.y + .52 * uTime), .11 * sin(1.23 * q.x));
 vec4 a = sNoise(w * vec2(.28, .16) - vec2(0.0, uTime * .11));
 vec4 b = sNoise(w * vec2(.72, .46) + vec2(uTime * .035, -uTime * .22) + (a.rg - .5) * .08);
 return .48 * a.r + .18 * a.g + .24 * b.r + .10 * b.g;
}
#ifdef WRAIN
${RAIN_SLOPE}
#endif`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{ vec2 p = vNWorld.xz; vec2 q = wCoord(p);
 float dist = length(vNWorld - cameraPosition);
 float e = max(.04, dist * .002);
 vec2 ax = vec2(wFlow.y, -wFlow.x);
 float s0 = wSwell(q), c0 = wCap(q);
 vec2 gs = vec2(wSwell(q + vec2(e, 0.0)) - s0, wSwell(q + vec2(0.0, e)) - s0) / e;
 vec2 gc = vec2(wCap(q + vec2(e, 0.0)) - c0, wCap(q + vec2(0.0, e)) - c0) / e * exp(-.025 * dist);
 vec2 gL = (gs * .16 + gc * .20) * wRipple * (1.0 - .75 * smoothstep(35.0, 145.0, dist));
 vec2 gW = ax * gL.x + wFlow * gL.y;
#ifdef WRAIN
 if (!uBeforeVfx) gW += wRainSlope(p * 1.15, max(length(dFdx(p)), length(dFdy(p))));
#endif
 vec3 nW = normalize(vec3(-gW.x, 1.0, -gW.y));
 normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`
      )
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
radiance *= wReflect;
#endif
#if defined( WMIRROR ) && defined( RE_IndirectSpecular )
if (uMirrorOn > .5) {
 // The ripples smear the reflection mostly up and down the screen, into the long streaks of lit windows on water.
 vec3 nWr = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
#ifdef WRISE
 // Each ripple leans its own way, so the sky comes down the water in broken bars.
 vec2 wl = wCoord(vNWorld.xz);
 float lean = sNoise(wl * vec2(.12, .8) + vec2(uTime * .02, -uTime * .1)).r * .6 + sNoise(wl * vec2(.5, 2.6) + vec2(uTime * .05, -uTime * .2)).r * .4 - .5;
 vec3 planar = vec3(0.0);
 // And each place on it is many ripples, so what it shows is drawn out up and down.
 for (int i = 0; i < 8; i++) {
  vec4 rt = uReflectMatrix * vec4(mix(vNWorld.xz, cameraPosition.xz, wRise * clamp(.1 + .2 * float(i) + 1.5 * lean, 0.0, 2.2)), vNWorld.y, 1.0).xzyw;
  planar += textureProj(tReflect, rt + vec4(nWr.x * .03, nWr.z * .1, 0.0, 0.0) * rt.w).rgb * .125;
 }
#else
 vec4 rc = uReflectMatrix * vec4(vNWorld, 1.0);
 rc.x += nWr.x * .03 * rc.w;
 rc.y += nWr.z * .12 * rc.w;
 vec3 planar = textureProj(tReflect, rc).rgb;
#endif
 radiance = mix(radiance, planar * wReflect, wMirror);
}
#endif
#if defined( WGLADE ) && defined( RE_IndirectSpecular )
// The moon's path: every ripple that tilts far enough throws the moon back, so it lies in broken bars, widest near the
// far shore and narrowing toward the eye.
{ vec3 nG = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
 vec3 toEye = normalize(vNWorld - cameraPosition);
 float gd = length(vNWorld - cameraPosition);
 vec4 gw = sNoise(wCoord(vNWorld.xz) * vec2(.16, .62) + vec2(uTime * .05, -uTime * .16));
 float calm = 1.0 - .7 * smoothstep(16.0, 60.0, gd);
 vec3 rG = reflect(toEye, normalize(vec3((nG.x * 1.6 + (gw.r - .5) * .22) * calm, nG.y, (nG.z * 1.6 + (gw.g - .5) * .3) * calm)));
 vec2 ga = normalize(rG.xz), gb = normalize(wGlade.xz);
 float side = ga.x * gb.y - ga.y * gb.x, rise = rG.y - wGlade.y;
 float bar = smoothstep(.42, .74, sNoise(wCoord(vNWorld.xz) * vec2(.34, 1.9) + vec2(gw.r * .4, -uTime * .3)).r);
 // Far bars are finer than a pixel, so they settle into one soft sheen.
 bar = mix(bar, .3, smoothstep(22.0, 60.0, gd));
 radiance += wGladeColor * step(0.0, dot(ga, gb)) * exp(-side * side * 260.0) * exp(-rise * rise * 9.0) * (.1 + 1.6 * bar) * smoothstep(3.0, 14.0, gd); }
#endif
#ifdef WGLINT
// Water this smooth throws a lamp back hundreds of times over white in a pixel or two. Bloom spreads each one across the
// frame, and it flashes as the ripples and the camera move.
{ vec3 g = reflectedLight.directSpecular;
 reflectedLight.directSpecular = g * min(1.0, wGlint / max(max(g.r, max(g.g, g.b)), 1e-4)); }
#endif`
      )
  })
}
