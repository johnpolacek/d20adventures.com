import * as THREE from "three"
import { canvasTexture } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { BAKED, CAVITY_FRAGMENT, ensureCobbleTexture, NOISE, NOISE_TEX, type SharedUniforms, stageMaterial, WIND_GUST } from "./atmosphere"
import { DEPTH_FADE_GLSL, sharedVfxDepthUniforms } from "../spell-vfx"
import { wetKey, wetSurface, type WetSurface } from "./wetness"
import { STAGE_COBBLE_PERIOD } from "./noise"

export interface MaterialContext {
  shared: SharedUniforms
  rand: Rand
}

export interface MasonryOptions extends WetSurface {
  a?: string
  b?: string
  c?: string
  mortar?: string
  block?: [number, number]
  joint?: number
  relief?: number
  grime?: number
  variance?: number
  seed?: number
  scale?: number
  roughness?: number
  ground?: boolean
  // Ground only: the gate approach's wear (cart ruts down the middle, dust toward the edges). Off for town squares.
  roads?: boolean
  // Ground only: rounded cobbles of about this size in metres, in place of the coursed blocks.
  stones?: number
  // Walls only: a lime render over the wall, stained and cracked, fallen away over about this share of it to show the
  // brick underneath.
  render?: number
  // Ground only: how much of the drifted dust that buries the stones in patches is kept, 1 unless given.
  dust?: number
  // Cobbles only: stone faces pitted and mottled, dark at the rim, with moss and straw in the joints. Off unless given.
  worn?: number
  doubleSided?: boolean
}

// Procedural ashlar: coursed blocks of irregular length, chipped arrises, mortar joints,
// rain streaks, soot near the ground, and sun-bleached tops. Relief is real shading,
// perturbing the normal from the analytic height of each block.
export function masonry(ctx: MaterialContext, name: string, o: MasonryOptions = {}) {
  const u = {
    mA: { value: new THREE.Color(o.a || "#8a5a46") },
    mB: { value: new THREE.Color(o.b || "#a88462") },
    mC: { value: new THREE.Color(o.c || "#6f6a68") },
    mMortar: { value: new THREE.Color(o.mortar || "#4a3a31") },
    mBlock: { value: o.ground && o.stones ? new THREE.Vector2(o.stones, o.stones) : new THREE.Vector2(...(o.block || [1.9, 0.95])) },
    mJoint: { value: o.joint ?? 0.05 },
    mRelief: { value: o.relief ?? 0.06 },
    mGrime: { value: o.grime ?? 1 },
    mVar: { value: o.variance ?? 0.32 },
    mSeed: { value: o.seed ?? ctx.rand(0, 50) },
    mScale: { value: o.scale ?? 1 },
    mRender: { value: o.render ?? 0 },
    mDustAmt: { value: o.dust ?? 1 },
    mWorn: { value: o.worn ?? 0 },
  }
  const m = new THREE.MeshStandardMaterial({ name, color: "#ffffff", roughness: o.roughness ?? 0.92, metalness: 0, side: o.doubleSided ? THREE.DoubleSide : THREE.FrontSide })
  m.userData.uniforms = u
  const ground = !!o.ground
  const roads = ground && o.roads !== false
  const cobbles = ground && !!o.stones
  const render = !ground && !!o.render
  if (cobbles) ensureCobbleTexture(ctx.shared)
  if (ground) m.defines = { MGROUND: "", ...(roads ? { MROADS: "" } : {}), ...(cobbles ? { MCOBBLE: "" } : {}) }
  else if (render) m.defines = { MRENDER: "" }
  return stageMaterial(m, ctx.shared, `masonry${ground ? (roads ? "g" : "gs") : ""}${cobbles ? "c" : ""}${render ? "r" : ""}` + wetKey(o), (s) => {
    Object.assign(s.uniforms, u)
    if (cobbles) s.uniforms.tCobble = ctx.shared.cobbleMap
    s.uniforms.uBank = ctx.shared.bank
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vMUV; varying vec3 vMWorld; varying vec3 vMNormalW;${BAKED}`)
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvMUV = uv; vMWorld = baked((modelMatrix * vec4(transformed, 1.0)).xyz); vMNormalW = normalize(mat3(modelMatrix) * objectNormal);")
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vMUV; varying vec3 vMWorld; varying vec3 vMNormalW;
uniform vec3 mA, mB, mC, mMortar; uniform vec2 mBlock; uniform float mJoint, mRelief, mGrime, mVar, mSeed, mScale, mRender, mDustAmt, mWorn;
#ifdef MCOBBLE
uniform sampler2D tCobble;
#endif
${NOISE}
${NOISE_TEX}
float mDome = 1.0;
float mCrackAmt = 0.0;
float mCell(vec2 uv, out float id, out float edge){
#ifdef MCOBBLE
 // Pre-baked periodic Voronoi cobble tile (12×12 stones): R=rounded border dist/0.65, G=dome/1.4, B=stone id.
 vec4 cob = texture(tCobble, uv / (mBlock.x * ${STAGE_COBBLE_PERIOD.toFixed(1)}) + vec2(mSeed * .173, mSeed * .291));
 id = cob.b;
 edge = cob.r * .65 * mBlock.x - (sNoise(uv * 1.1 + id * 1.3).r - .5) * .025;
 mDome = cob.g * 1.4;
 return id;
#endif
 vec2 p = uv / mBlock; float row = floor(p.y);
 p.x += mhash(vec2(row, mSeed)) * 5.0 + mod(row, 2.0) * .5;
 float col = floor(p.x), fx = fract(p.x), fy = fract(p.y), lo = 0.0, hi = 1.0;
 if (mhash(vec2(col, row) + mSeed) > .55){ float sp = .3 + .4 * mhash(vec2(col * 1.7, row * 3.1) + mSeed); if (fx < sp) hi = sp; else { lo = sp; col += .5; } }
 id = mhash(vec2(col, row * 1.31) + mSeed * 2.0);
 edge = min(min(fx - lo, hi - fx) * mBlock.x, min(fy, 1.0 - fy) * mBlock.y);
 return id;
}
float mHeight(vec2 uv, out float id, out float edge){
 mCell(uv, id, edge);
 vec4 st = sNoise(uv * .42 + vec2(id * 1.73, id * .91));
 edge -= st.r * mJoint * .8 + st.g * mJoint * .3;
#ifdef MCOBBLE
 // A cobble is domed, its rim rounded down into the joint.
 float bevel = smoothstep(mJoint * .3, mJoint * .3 + .1 * mScale, edge) * mDome;
 mCrackAmt = 0.0;
 return bevel * (.72 + .28 * (st.r * .6 + st.g * .4));
#else
 float bevel = smoothstep(mJoint * .35, mJoint * .35 + .12 * mScale, edge);
 // Occasional weathered blocks carry a hairline Voronoi fracture that stops cleanly at the mortar joint.
 mCrackAmt = (1.0 - smoothstep(.012, .055, st.a)) * step(.64, fract(id * 7.31)) * bevel;
 return bevel * (.72 + .28 * (st.r * .58 + st.g * .42)) - mCrackAmt * .14;
#endif
}
vec3 mPerturb(vec3 sp, vec3 n, vec2 dh, float fd){
 vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, n), r2 = cross(n, dx);
 float det = dot(dx, r1) * fd;
 return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float mId, mEdge; float mH = mHeight(vMUV, mId, mEdge);
float mCrack = mCrackAmt;
float mFoot = (fwidth(vMUV.x) + fwidth(vMUV.y)) * .5;
#ifdef MGROUND
// A road can cover a sliver of a pixel across the shot but many centimetres
// along it. Keep the old UV filter in Before and on vertical masonry.
float footprint = max(length(dFdx(vMWorld.xz)), length(dFdy(vMWorld.xz)));
float stone = uBeforeMaterials ? 1.0 : 1.0 - smoothstep(.18, .64, footprint / min(mBlock.x, mBlock.y));
if (!uBeforeMaterials) mFoot = max(mFoot, footprint);
#endif
float mSharp = 1.0 - smoothstep(mJoint * .5, mJoint * 3.0, mFoot);
vec3 mW = vMWorld;
float mBig = sWarp(mW.xz * .005 + vec2(mW.y * .006, mSeed * .07));
vec4 mMacro = sNoiseDual(vec2(mW.x + mW.z, mW.y) * .018 + vec2(.31, mSeed * .05));
vec3 mBase = mix(mA, mB, smoothstep(.32, .68, mBig));
mBase = mix(mBase, mC, smoothstep(.48, .78, mMacro.r) * .75);
#ifdef MGROUND
vec3 broadStone = mBase;
#endif
mBase *= 1.0 + (mId - .5) * mVar;
mBase = mix(mBase, mBase * vec3(1.18, .9, .78), step(.82, fract(mId * 9.7)) * .6);
float mStreak = smoothstep(.45, .84, sNoise(vec2((mW.x + mW.z) * .22, mW.y * .011 + mId * .07)).r);
mBase *= 1.0 - .6 * mStreak * mGrime;
#ifdef MGROUND
// Keep the mean stain and warmth as individual stones merge in the distance.
mBase = mix(broadStone * vec3(1.02, .99, .977) * (1.0 - .12 * mGrime), mBase, stone);
mSharp *= stone;
mCrack *= stone;
mId = mix(.5, mId, stone);
#endif
mBase *= .84 + .32 * (mMacro.r * .65 + mMacro.g * .35);
mBase *= 1.0 - .32 * mCrack * mSharp;
mBase *= mix(.58, 1.0, smoothstep(0.0, 5.5, mW.y));
mBase = mix(mBase, mBase * 1.32 + .015, clamp(vMNormalW.y, 0.0, 1.0) * .4 * mGrime);
float mMortarAmt = (1.0 - smoothstep(mJoint * .15, mJoint * .5, mEdge)) * mSharp;
cavityAO = 1.0 - max(.24 * mMortarAmt, .20 * mCrack * mSharp);
#ifdef MGROUND
#ifdef MROADS
float mDust = clamp(smoothstep(.36, .72, sWarp(mW.xz * .014)) + smoothstep(18.0, 60.0, mW.z) * .75 + smoothstep(24.0, 60.0, abs(mW.x)) * .6, 0.0, 1.0);
mDust = max(mDust, smoothstep(.25, 0.0, abs(abs(mW.x + sin(mW.z * .05) * 1.5) - 2.1)) * .7 * smoothstep(0.0, 14.0, mW.z));
#else
float mDust = smoothstep(.36, .72, sWarp(mW.xz * .014)) * .8;
#endif
mDust *= mDustAmt;
vec4 mDirtN = sNoiseDual(mW.xz * .09);
if (!uBeforeMaterials) mDirtN.g = mix(.5, mDirtN.g, 1.0 - smoothstep(.035, .15, footprint));
vec3 mDirt = mix(vec3(.43, .3, .21), vec3(.62, .47, .33), mDirtN.r) * (.82 + .3 * mDirtN.g);
mBase = mix(mBase, mDirt, mDust);
// Grain at arm's length: speckle and pitting in the stone, gone where a pixel covers more than a couple of centimetres.
float mFine = 1.0 - smoothstep(.006, .025, mFoot);
if (mFine > 0.0) {
 vec4 mGrain = sNoise(mW.xz * 1.85 + vec2(mId * 1.7, mId * .9));
 mBase *= 1.0 + ((mGrain.r - .5) * .22 + (mGrain.g - .5) * .16) * mFine;
}
mMortarAmt *= 1.0 - mDust;
cavityAO = mix(cavityAO, 1.0, mDust);
mH = mix(mH, mDirtN.r * .3, mDust);
#ifdef MCOBBLE
if (mWorn > 0.0) {
 // Stones a century underfoot: each face mottled and pitted, dark where it rounds into the joint, moss in the damp
 // joints, and the odd straw trodden in. The fine marks go where a pixel covers more than a few centimetres.
 float wNear = 1.0 - smoothstep(.02, .09, mFoot), wOpen = (1.0 - mDust) * mWorn * stone;
 // Worked out only where they show: most of a square is too far off for them.
 float wPit = .5, wMark = 0.0;
 if (wNear > 0.0) {
  vec4 wn = sNoise(mW.xz * 2.2 + vec2(mId * 1.9, mId * .7));
  wPit = 1.0 - wn.b;
  wMark = ((wn.r - .5) * .38 + (wn.g - .5) * .22 - wPit * .18) * wNear;
 }
 mBase *= 1.0 + wMark * wOpen;
 // The rim is wide where earth has packed in against the stone and all but gone where its neighbour sits tight.
 float wRim = 1.0 - smoothstep(mJoint * .4, mJoint * .4 + .008 + .034 * sNoise(mW.xz * .38 + mSeed * .07).r, mEdge);
 cavityAO = min(cavityAO, 1.0 - .22 * wRim * wOpen * wNear);
 mBase *= 1.0 - .58 * wRim * wOpen;
 if (wRim > 0.5) {
  float wMoss = smoothstep(.56, .74, sNoise(mW.xz * .11 + vec2(.5, mSeed * .07)).r) * smoothstep(.5, 1.0, wRim);
  mBase = mix(mBase, vec3(.12, .13, .07) * (.8 + .4 * wPit), wMoss * .4 * wOpen);
 }
 if (mFoot <= .009) {
  vec2 sq = mW.xz / .32, sc = floor(sq);
  float sa = mhash(sc * 2.3 + 1.7) * 3.14159; vec2 sd = vec2(cos(sa), sin(sa));
  vec2 sp = fract(sq) - .5 - (vec2(mhash(sc + 4.1), mhash(sc + 7.7)) - .5) * .3;
  float sAcross = abs(dot(sp, vec2(-sd.y, sd.x))) * .32;
  float sLen = .05 + .14 * mhash(sc * 3.1 + 2.2);
  float straw = step(.8, mhash(sc + mSeed * 3.0)) * (1.0 - smoothstep(.0012, .003, sAcross)) * (1.0 - smoothstep(sLen, sLen + .03, abs(dot(sp, sd)))) * (1.0 - smoothstep(.003, .009, mFoot));
  mBase = mix(mBase, vec3(.4, .31, .15), straw * .85 * mWorn);
 }
 // The marks fade out toward the rim, where the next stone's would meet them at a step.
 mH += wMark * .6 * wOpen * (1.0 - wRim);
}
#endif
#endif
mBase = mix(mBase, mMortar, mMortarAmt * .75);
#ifdef MRENDER
{
 // A lime render, measured along the wall and up it. Its wash is uneven, damp has greyed it low down and under each
 // ledge, branching hairline cracks run through it, and where it has fallen away the brick shows, a finger's depth behind.
 vec2 rp = vec2(mW.x + mW.z, mW.y);
 vec4 rLo = sNoiseDual(rp * .11 + mSeed * .07);
 vec4 rHi = sNoise(rp * .58 + (rLo.rg - .5) * .16 + vec2(.7, .23));
 float rBlot = rLo.r, rFine = rHi.r;
 vec3 rCol = mBase * (.72 + .56 * rBlot) * (.92 + .16 * rFine);
 rCol = mix(rCol, rCol * vec3(.7, .72, .68), smoothstep(.48, .8, sNoise(vec2(rp.x * .32, rp.y * .06) + vec2(.33, .17)).r) * .6);
 rCol *= 1.0 - .24 * smoothstep(.44, .8, sNoise(vec2(rp.x * .52, rp.y * .03) + mSeed * .09).r);
 float rLow = 1.0 - smoothstep(.8, 4.5, mW.y);
 // Domain-warped peel boundary gives jagged flaky lime edges rather than smooth blobby holes.
 float rN = sWarp(rp * .14 + vec2(mSeed * .31, .27)) + (rHi.g - .5) * .14 + (rHi.r - .5) * .06;
 float rT = mix(.8, .56, mRender) - rLow * .1;
 float rPeel = smoothstep(rT, rT + .012, rN);
 float rLip = smoothstep(rT - .035, rT, rN) * (1.0 - rPeel);
 float bNear = 1.0 - smoothstep(.015, .06, mFoot);
 vec3 rBrick = vec3(0.0);
 float bJoint = 0.0, bId = 0.0;
 if (rPeel > 0.001) {
  vec2 bq = rp / vec2(.46, .15); float bRow = floor(bq.y); bq.x += mod(bRow, 2.0) * .5 + mhash(vec2(bRow, mSeed)) * .25;
  vec2 bf = fract(bq); bId = mhash(floor(bq) + mSeed * 1.7);
  float bEdge = min(min(bf.x, 1.0 - bf.x) * .46, min(bf.y, 1.0 - bf.y) * .15);
  bJoint = (1.0 - smoothstep(.006, .02, bEdge)) * bNear;
  rBrick = mix(vec3(.4, .2, .14), vec3(.6, .34, .22), bId) * (.78 + .34 * rFine);
  rBrick = mix(rBrick, vec3(.56, .5, .43), bJoint * .85) * .9;
 }
 // Branching Voronoi plaster craze lines, warped by macro wash and gated so cracks cluster where plaster ages.
 float rCrack = (bNear > 0.0 && rPeel < 0.999) ? (1.0 - smoothstep(.012, .055, sNoise(rp * .24 + (rLo.rg - .5) * .14 + vec2(.41, .19)).a)) * smoothstep(.42, .72, rLo.g) * (1.0 - rPeel) * bNear : 0.0;
 cavityAO = 1.0 - max(.24 * rCrack, max(.12 * rLip * bNear, .22 * bJoint * rPeel));
 rCol *= 1.0 - .42 * rCrack;
 rCol = mix(rCol * (1.0 - .16 * rLip), rBrick, rPeel);
 mBase = rCol;
 mH = mix(.92 + .08 * rFine - .28 * rCrack, .3 + .3 * (1.0 - bJoint) + .1 * bId, rPeel);
}
#endif
diffuseColor.rgb *= mBase;`
      )
      .replace("#include <aomap_fragment>", CAVITY_FRAGMENT)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (.88 + .24 * mId) + mMortarAmt * .08 + mCrack * .08, .25, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{ vec2 mDh = vec2(dFdx(mH), dFdy(mH));
  if (mSharp > 0.001) normal = mPerturb(-vViewPosition, normal, mDh * mRelief * mSharp, faceDirection); }`
      )
    wetSurface(s, ctx.shared, o, "vMWorld", "vMNormalW.y", "mH")
  })
}

interface Varnish {
  clearcoat?: number
  clearcoatRoughness?: number
}
interface Fabric {
  sheen?: number
  sheenRoughness?: number
  sheenColor?: string
}

function surface(base: THREE.MeshStandardMaterialParameters, finish: Varnish & Fabric) {
  if (finish.clearcoat && finish.clearcoat > 0) return new THREE.MeshPhysicalMaterial({ ...base, clearcoat: finish.clearcoat, clearcoatRoughness: finish.clearcoatRoughness ?? 0.3 })
  if (finish.sheen && finish.sheen > 0) return new THREE.MeshPhysicalMaterial({ ...base, sheen: finish.sheen, sheenColor: finish.sheenColor ?? base.color, sheenRoughness: finish.sheenRoughness ?? 0.75 })
  return new THREE.MeshStandardMaterial(base)
}

export interface WoodOptions extends Varnish, WetSurface {
  a?: string
  b?: string
  c?: string
  dark?: string
  plank?: [number, number]
  relief?: number
  wear?: number
  variance?: number
  seed?: number
  grime?: number
  roughness?: number
  // A painted board texture (see the `painted` material): its grain replaces the procedural colour and ring grain.
  map?: THREE.Texture
  // [across, along] the grain in metres that the map covers.
  mapSize?: [number, number]
  tint?: string
  nails?: number
}

// Procedural timber: boards laid along the grain axis the Batch recorded for each piece (see woodGrain in kit/geometry),
// with sawn seams, ring and fibre grain, worn arrises, sun-greyed patches, ground grime and real relief in the normal.
// plank = [board width across the grain, board length along it] in metres; a width of 0 leaves a single round or solid piece.
export function wood(ctx: MaterialContext, name: string, o: WoodOptions = {}) {
  const u = {
    wA: { value: new THREE.Color(o.a || "#6a4b33") },
    wB: { value: new THREE.Color(o.b || "#7e5b3e") },
    wC: { value: new THREE.Color(o.c || "#5a4a3c") },
    wDark: { value: new THREE.Color(o.dark || "#20160f") },
    wPlank: { value: new THREE.Vector2(...(o.plank || [0.2, 2])) },
    wRelief: { value: o.relief ?? 0.05 },
    wWear: { value: o.wear ?? 1 },
    wVar: { value: o.variance ?? 0.35 },
    wSeed: { value: o.seed ?? 7.3 },
    wGrime: { value: o.grime ?? 0.6 },
    wMap: { value: o.map ?? null },
    wMapSize: { value: new THREE.Vector2(...(o.mapSize || [0.6, 1.2])) },
    wTint: { value: new THREE.Color(o.tint || "#ffffff") },
    wNails: { value: o.nails ?? 0 },
  }
  const m = surface({ name, color: "#ffffff", roughness: o.roughness ?? 0.9, metalness: 0 }, o)
  m.userData.wood = true
  m.userData.uniforms = u
  if (o.map) m.defines = { ...m.defines, WMAP: "" }
  return stageMaterial(m, ctx.shared, (o.map ? "woodmap" : "wood") + wetKey(o), (s) => {
    Object.assign(s.uniforms, u)
    s.uniforms.uBank = ctx.shared.bank
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 grain; varying vec4 vGr; varying vec2 vMUV; varying vec3 vMWorld; varying vec3 vMNormalW;${BAKED}`)
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvGr = grain; vMUV = uv; vMWorld = baked((modelMatrix * vec4(transformed, 1.0)).xyz); vMNormalW = normalize(mat3(modelMatrix) * objectNormal);")
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 vGr; varying vec2 vMUV; varying vec3 vMWorld; varying vec3 vMNormalW;
uniform vec3 wA, wB, wC, wDark; uniform vec2 wPlank; uniform float wRelief, wWear, wVar, wSeed, wGrime;
#ifdef WMAP
uniform sampler2D wMap; uniform vec2 wMapSize; uniform vec3 wTint; uniform float wNails;
#endif
${NOISE}
${NOISE_TEX}
vec2 wCoord(){
 vec3 g = normalize(vGr.xyz), n = normalize(vMNormalW), c = cross(n, g);
 c = dot(c, c) > 1e-4 ? normalize(c) : vec3(0.0, 0.0, 1.0);
 return vec2(dot(vMWorld, g), vGr.w > 0.0 ? vMUV.x * vGr.w : dot(vMWorld, c));
}
void wPlankCell(vec2 P, out float id, out float seam){
 float pw = wPlank.x, pl = wPlank.y;
 float row = pw > 0.0 ? floor(P.y / pw) : 0.0;
 float a = P.x + mhash(vec2(row * 1.37, wSeed)) * pl * 5.3;
 float col = floor(a / pl);
 id = mhash(vec2(col, row) * 1.13 + wSeed * 2.0);
 float fx = fract(a / pl), fy = pw > 0.0 ? fract(P.y / pw) : .5;
 seam = min(min(fx, 1.0 - fx) * pl, pw > 0.0 ? min(fy, 1.0 - fy) * pw : 9.0);
}
#ifdef WMAP
// Nail heads near each board's ends: two across a wide board, one across a narrow one. 1 on a head, 0 elsewhere.
float wNail(vec2 P, float foot){
 float pw = wPlank.x, pl = wPlank.y;
 if (pw <= 0.0 || wNails <= 0.0) return 0.0;
 float row = floor(P.y / pw);
 float a = P.x + mhash(vec2(row * 1.37, wSeed)) * pl * 5.3;
 float fx = fract(a / pl) * pl, fy = fract(P.y / pw) * pw;
 float ex = min(fx, pl - fx) - .045;
 float r = .0085 + foot * .5;
 float d = pw > .15 ? min(length(vec2(ex, fy - pw * .27)), length(vec2(ex, fy - pw * .73))) : length(vec2(ex, fy - pw * .5));
 float keep = step(1.0 - wNails, mhash(vec2(floor(a / pl + .5), row) + wSeed * 3.1));
 return (1.0 - smoothstep(r * .6, r, d)) * keep;
}
#endif
vec3 wPerturb(vec3 sp, vec3 n, vec2 dh, float fd){
 vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, n), r2 = cross(n, dx);
 float det = dot(dx, r1) * fd;
 return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec2 wP = wCoord(); float wFoot = max(length(dFdx(wP)), length(dFdy(wP)));
float wSharp = 1.0 - smoothstep(.012, .06, wFoot);
float wId, wSeam; wPlankCell(wP, wId, wSeam);
float wGroove = smoothstep(.002, .016 + wFoot * 1.5, wSeam - sNoise(wP * 1.1).r * .006);
#ifdef WMAP
// Each board shows its own patch of the painting; the gradient comes from the continuous coordinate so seams keep
// their mip level.
vec2 wT = vec2(wP.y / wMapSize.x, wP.x / wMapSize.y), wTo = wT + vec2(wId * 7.31, wId * 3.77), wGx = dFdx(wT), wGy = dFdy(wT);
vec4 wTex = textureGrad(wMap, wTo, wGx, wGy);
vec3 wCol = wTex.rgb * wTint * (1.0 + (wId - .5) * wVar);
float wLum = dot(wTex.rgb, vec3(.3, .55, .15));
float wH = wGroove * (.8 + .35 * wLum);
float wNailAmt = wNail(wP, wFoot);
#else
vec3 wCol = mix(wA, wB, smoothstep(.15, .85, wId)) * (1.0 + (wId - .5) * wVar);
vec4 wGrain = sNoise(vec2(wP.x * .16, wP.y * 1.45 + wId * 1.37));
vec4 wFib = sNoise(vec2(wP.x * .34, wP.y * 5.6 + wId * 2.31) + (wGrain.rg - .5) * .16);
// Domain-warped cathedral rings + occasional dark knot eyes (Worley F1 centers stretched along the grain).
float wKnot = step(.58, fract(wId * 6.13)) > 0.5 ? smoothstep(.78, .93, 1.0 - sNoise(vec2(wP.x * .14 + wId * 2.3, wP.y * .95 + wId * 1.1)).b) : 0.0;
float wRing = .5 + .5 * sin(wP.y * 22.0 + wGrain.r * 9.0 + wGrain.g * 2.2 + wKnot * 5.5 + wId * 40.0);
float wSplit = (wSharp > 0.001 && step(.62, fract(wId * 5.7)) > 0.5) ? (1.0 - smoothstep(.01, .05, sNoise(vec2(wP.x * .08, wP.y * .95 + wId * 1.9)).a)) * wSharp : 0.0;
float wH = wGroove * (.60 + .20 * wRing + .12 * wFib.g * wSharp - .16 * wSplit - .08 * wKnot * wSharp);
wCol = mix(wCol, wC, smoothstep(.52, .88, sNoise(vec2(wP.x * .07, wP.y * .32) + wSeed * .09).r) * .55);
wCol *= mix(1.0, .82 + .34 * wFib.g, wSharp * .8 + .2) * mix(1.0, .88 + .22 * wRing, wSharp * .7 + .3);
wCol = mix(wCol, wDark * 1.25, wKnot * .55 * wSharp);
wCol = mix(wCol, wDark, wSplit * .55);
#endif
float wSeamAmt = 1.0 - smoothstep(.002, .012 + wFoot, wSeam);
cavityAO = 1.0 - .25 * wSeamAmt * wSharp;
#ifndef WMAP
cavityAO = min(cavityAO, 1.0 - .2 * wSplit);
#endif
float wWearAmt = smoothstep(.06, .012, wSeam) * (1.0 - wSeamAmt);
wCol = mix(wCol, wCol * 1.32 + .015, wWearAmt * .5 * wWear);
wCol = mix(wCol, wDark, wSeamAmt * .8);
wCol *= mix(.62, 1.0, smoothstep(0.0, 1.4, vMWorld.y));
wCol *= 1.0 - wGrime * .28 * smoothstep(.36, .76, sNoiseDual(vMWorld.xz * .24 + vMWorld.y * .14).r);
wCol = mix(wCol, wCol * 1.22 + .01, clamp(normalize(vMNormalW).y, 0.0, 1.0) * .3);
#ifdef WMAP
wCol = mix(wCol, mix(vec3(.05, .045, .04), vec3(.22, .09, .04), sNoise(wP * 5.0).r), wNailAmt * .9);
#endif
diffuseColor.rgb *= wCol;`
      )
      .replace("#include <aomap_fragment>", CAVITY_FRAGMENT)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (.9 + .2 * wId) - wWearAmt * .12 + wSeamAmt * .06, .3, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
#ifdef WMAP
{ // The painting's relief is sloped in texture space, a texel or the pixel's footprint across, whichever is wider. Taken
 // from the screen instead, each magnified texel shades as a flat facet (stair steps up a post) and a slanted face
 // aliases into speckle.
 vec2 e = max(1.0 / vec2(textureSize(wMap, 0)), max(abs(wGx), abs(wGy)));
 vec3 Y = vec3(.3, .55, .15);
 vec2 gT = vec2(dot(textureGrad(wMap, wTo + vec2(e.x, 0.0), wGx, wGy).rgb - textureGrad(wMap, wTo - vec2(e.x, 0.0), wGx, wGy).rgb, Y) / e.x,
  dot(textureGrad(wMap, wTo + vec2(0.0, e.y), wGx, wGy).rgb - textureGrad(wMap, wTo - vec2(0.0, e.y), wGx, wGy).rgb, Y) / e.y) * .5;
 vec2 dh = vec2(dFdx(wGroove), dFdy(wGroove)) * (.8 + .35 * wLum) + wGroove * .35 * vec2(dot(gT, wGx), dot(gT, wGy)) + vec2(dFdx(wNailAmt), dFdy(wNailAmt)) * .5;
 normal = wPerturb(-vViewPosition, normal, dh * wRelief * (wSharp * .7 + .3), faceDirection); }
#else
{ vec2 wDh = vec2(dFdx(wH), dFdy(wH));
  normal = wPerturb(-vViewPosition, normal, wDh * wRelief * (wSharp * .7 + .3), faceDirection); }
#endif`
      )
    wetSurface(s, ctx.shared, o, "vMWorld", "vMNormalW.y", "wH")
  })
}

function blendPixel(d: Uint8ClampedArray, idx: number, r: number, g: number, b: number, a: number) {
  const ia = 255 - a
  d[idx] = (d[idx] * ia + r * a + 127) / 255
  d[idx + 1] = (d[idx + 1] * ia + g * a + 127) / 255
  d[idx + 2] = (d[idx + 2] * ia + b * a + 127) / 255
}

// Coarse woven sacking for sacks and baskets: a thread grid with slubs, used as colour and as bump.
function burlapMap(rand: Rand) {
  const t = canvasTexture(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 216
      d[i + 1] = 205
      d[i + 2] = 176
      d[i + 3] = 255
    }
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const k = rand()
        const r = k < 0.3 ? 168 : k < 0.7 ? 230 : 196
        const g = k < 0.3 ? 150 : k < 0.7 ? 220 : 180
        const b = k < 0.3 ? 112 : k < 0.7 ? 192 : 140
        for (let dy = 0; dy < 3; dy++) {
          let idx = ((y + dy) * w + x) * 4
          for (let dx = 0; dx < 3; dx++, idx += 4) {
            d[idx] = r
            d[idx + 1] = g
            d[idx + 2] = b
          }
        }
      }
    }
    for (let y = 3; y < h; y += 4) {
      let idx = y * w * 4
      for (let x = 0; x < w; x++, idx += 4) blendPixel(d, idx, 90, 72, 48, 42)
    }
    for (let x = 3; x < w; x += 4) {
      for (let y = 0; y < h; y++) blendPixel(d, (y * w + x) * 4, 90, 72, 48, 42)
    }
    c.putImageData(img, 0, 0)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = rand.pick(["#6d5a3a30", "#f4ead022"])
      c.fillRect(rand(0, w), rand(0, h), rand(6, 26), 2)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(5, 4)
  return t
}

// Weave and dirt for every cloth surface.
const FABRIC_SWATCHES: readonly [number, number, number, number][] = [
  [109, 96, 74, 24],
  [255, 255, 255, 28],
  [60, 46, 26, 20],
]
function fabricMap(rand: Rand) {
  const t = canvasTexture(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 221
      d[i + 1] = 214
      d[i + 2] = 200
      d[i + 3] = 255
    }
    for (let i = 0; i < 16000; i++) {
      const [r, g, b, a] = rand.pick(FABRIC_SWATCHES)
      const fx = rand(0, w)
      const fy = rand(0, h)
      const fw = rand(1, 3)
      const fh = rand(1, 7)
      const x0 = Math.max(0, fx | 0)
      const y0 = Math.max(0, fy | 0)
      const x1 = Math.min(w, Math.round(fx + fw))
      const y1 = Math.min(h, Math.round(fy + fh))
      for (let y = y0; y < y1; y++) {
        let idx = (y * w + x0) * 4
        for (let x = x0; x < x1; x++, idx += 4) blendPixel(d, idx, r, g, b, a)
      }
    }
    c.putImageData(img, 0, 0)
    for (let i = 0; i < 40; i++) {
      const g = c.createRadialGradient(rand(0, w), rand(0, h), 1, rand(0, w), rand(0, h), rand(20, 70))
      g.addColorStop(0, "#5a412a24")
      g.addColorStop(1, "#5a412a00")
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// Sewn canvas for an awning: a plain weave in panels a pace wide, a seam and its two rows of stitches between them,
// water marks, drips and a patch. It tiles, so an awning shows several panels at a weave fine enough to stand under.
const CANVAS_SLUBS: readonly [number, number, number, number][] = [
  [77, 63, 44, 26],
  [255, 248, 230, 22],
]
function canvasMap(rand: Rand) {
  const t = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = "#d6cfbf"
    c.fillRect(0, 0, w, h)
    // Each mark is drawn again a tile over, so nothing is cut at the tile's edge.
    const wrapped = (draw: (ox: number, oy: number) => void) => {
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) draw(ox, oy)
    }
    const wrappedX = (draw: (ox: number) => void) => {
      for (const ox of [-w, 0, w]) draw(ox)
    }
    for (let i = 0; i < 18; i++) {
      const [x, y, r] = [rand(0, w), rand(0, h), rand(30, 90)]
      const tone = rand.pick(["#6b522f", "#7a6a4c", "#57493a", "#8a7a5a"])
      wrapped((ox, oy) => {
        const cx = x + ox
        const cy = y + oy
        if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) return
        const g = c.createRadialGradient(cx, cy, r * 0.2, cx, cy, r)
        g.addColorStop(0, `${tone}20`)
        g.addColorStop(0.7, `${tone}1a`)
        g.addColorStop(1, `${tone}00`)
        c.fillStyle = g
        c.fillRect(cx - r, cy - r, r * 2, r * 2)
      })
    }
    for (let i = 0; i < 40; i++) {
      const [x, y, len, wide] = [rand(0, w), rand(0, h), rand(60, 260), rand(3, 14)]
      wrapped((ox, oy) => {
        const tint = rand.pick(["#4a3a2622", "#fff6e01c"])
        const rx = x + ox
        const ry = y + oy
        if (rx + wide < 0 || rx > w || ry + len < 0 || ry > h) return
        const g = c.createLinearGradient(rx, 0, rx + wide, 0)
        g.addColorStop(0, "#4a3a2600")
        g.addColorStop(0.5, tint)
        g.addColorStop(1, "#4a3a2600")
        c.fillStyle = g
        c.fillRect(rx, ry, wide, len)
      })
    }
    // Soft folds where the cloth hangs between its ties, a few to a panel.
    // Drawn three times per tile (matching the original 3×3 wrap grid) for rich fold depth.
    for (let i = 0; i < 9; i++) {
      const [x, wide] = [rand(0, w), rand(26, 70)]
      wrappedX((ox) => {
        const cx = x + ox
        if (cx + wide < 0 || cx - wide > w) return
        const g = c.createLinearGradient(cx - wide, 0, cx + wide, 0)
        g.addColorStop(0, "#3a2e2000")
        g.addColorStop(0.42, "#3a2e2024")
        g.addColorStop(0.58, "#fff6de22")
        g.addColorStop(1, "#fff6de00")
        c.fillStyle = g
        for (let k = 0; k < 3; k++) c.fillRect(cx - wide, 0, wide * 2, h)
      })
    }
    // The weave: over and under, a thread to a pixel, with no run long enough to read as grain.
    const img = c.getImageData(0, 0, w, h)
    const d = img.data
    for (let y = 0; y < h; y += 2) {
      const row0 = y * w
      const row1 = (y + 1) * w
      for (let x = 0; x < w; x += 2) {
        const sx = x + (rand() < 0.08 ? 1 : 0)
        blendPixel(d, (row0 + sx) * 4, 74, 60, 42, 28)
        blendPixel(d, (row1 + x + 1) * 4, 255, 251, 232, 18)
      }
    }
    for (let i = 0; i < 5000; i++) {
      const [r, g, b, a] = rand.pick(CANVAS_SLUBS)
      const fx = rand(0, w)
      const fy = rand(0, h)
      const fw = rand(1, 3)
      const x0 = Math.max(0, fx | 0)
      const y0 = Math.min(h - 1, Math.max(0, fy | 0))
      const x1 = Math.min(w, Math.round(fx + fw))
      let idx = (y0 * w + x0) * 4
      for (let x = x0; x < x1; x++, idx += 4) blendPixel(d, idx, r, g, b, a)
    }
    c.putImageData(img, 0, 0)
    // A patch sewn over a tear.
    const [px, py, pw, ph] = [rand(60, 180), rand(90, 380), rand(34, 60), rand(28, 50)]
    c.fillStyle = "#8b7b5e55"
    c.fillRect(px, py, pw, ph)
    c.strokeStyle = "#3f32227a"
    c.setLineDash([4, 3])
    c.strokeRect(px + 2.5, py + 2.5, pw - 5, ph - 5)
    // Seams at the tile's edge and its middle: the fold's shadow, its lit lip and a row of stitches each side.
    for (const x of [0, w / 2]) {
      wrappedX((ox) => {
        const sx = x + ox
        if (sx + 12 < 0 || sx - 12 > w) return
        for (let k = 0; k < 3; k++) {
          c.fillStyle = "#3a2e2060"
          c.fillRect(sx - 1, 0, 3, h)
          c.fillStyle = "#fff7e23a"
          c.fillRect(sx + 2, 0, 2, h)
          c.strokeStyle = "#3f322266"
          c.lineWidth = 1
          c.setLineDash([5, 4])
          for (const dx of [-7, 9]) {
            c.beginPath()
            c.moveTo(sx + dx + 0.5, 0)
            c.lineTo(sx + dx + 0.5, h)
            c.stroke()
          }
        }
      })
    }
    c.setLineDash([])
  }, true, true)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 2)
  return t
}

// Frayed hems and moth holes, used as an alpha mask on banners and awning valances.
export function tatters(rand: Rand, holes = 6, depth = 0.16) {
  return canvasTexture(
    256,
    512,
    (c, w, h) => {
      c.fillStyle = "#fff"
      c.fillRect(0, 0, w, h)
      c.fillStyle = "#000"
      c.beginPath()
      c.moveTo(0, h)
      for (let x = 0; x <= w; x += 4) {
        const tear = rand() ** 3 * depth * h + rand(0, 10) + Math.sin(x * 0.05) * 6
        c.lineTo(x, h - tear)
      }
      c.lineTo(w, h)
      c.fill()
      for (let i = 0; i < holes; i++) {
        const cx = rand(20, w - 20)
        const cy = rand(h * 0.45, h * 0.95)
        const r = rand(3, 12)
        c.beginPath()
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2
          const rr = r * rand(0.4, 1.3)
          c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 1.6)
        }
        c.fill()
      }
    },
    false
  )
}

// Clusters of small painted leaves on a clear ground, tiling. Alpha-tested, so a crown reads as ragged foliage with
// gaps of sky rather than a smooth ball. Pale, so each foliage material's colour tints it.
function leafMap(rand: Rand) {
  const t = canvasTexture(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    for (let i = 0; i < 1500; i++) {
      const x = rand(0, w)
      const y = rand(0, h)
      const l = Math.round(rand(150, 255))
      c.fillStyle = `rgb(${Math.round(l * rand(0.85, 1))}, ${l}, ${Math.round(l * rand(0.75, 0.95))})`
      c.save()
      c.translate(x, y)
      c.rotate(rand(0, Math.PI * 2))
      c.beginPath()
      c.ellipse(0, 0, rand(5, 11), rand(2.5, 5), 0, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 2)
  return t
}

// A shaft of light: brightest through the middle of its height, fading out at top and bottom, with faint streaks.
function shaftMap(rand: Rand) {
  const t = canvasTexture(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, "rgba(255,255,255,0)")
    g.addColorStop(0.25, "rgba(255,255,255,0.55)")
    g.addColorStop(0.7, "rgba(255,255,255,0.4)")
    g.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = "destination-out"
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(0,0,0,${rand(0.1, 0.5)})`
      c.fillRect(rand(0, w), 0, rand(2, 14), h)
    }
  })
  t.wrapS = THREE.RepeatWrapping
  return t
}

// Soft cloud for mist banks: overlapping blurred puffs along a band, faded to nothing at every edge so a card never
// shows its outline where it meets the ground or the sky.
function mistMap(rand: Rand) {
  return canvasTexture(512, 256, (c, w, h) => {
    for (let i = 0; i < 70; i++) {
      const x = rand(0.04, 0.96) * w
      const y = h * (0.5 + rand(-0.18, 0.18))
      const r = rand(0.12, 0.3) * h
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(255,255,255,${rand(0.12, 0.3)})`)
      g.addColorStop(1, "rgba(255,255,255,0)")
      c.fillStyle = g
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    c.globalCompositeOperation = "destination-in"
    const fx = c.createLinearGradient(0, 0, w, 0)
    fx.addColorStop(0, "rgba(0,0,0,0)")
    fx.addColorStop(0.2, "rgba(0,0,0,1)")
    fx.addColorStop(0.8, "rgba(0,0,0,1)")
    fx.addColorStop(1, "rgba(0,0,0,0)")
    c.fillStyle = fx
    c.fillRect(0, 0, w, h)
    const fy = c.createLinearGradient(0, 0, 0, h)
    fy.addColorStop(0, "rgba(0,0,0,0)")
    fy.addColorStop(0.35, "rgba(0,0,0,1)")
    fy.addColorStop(0.65, "rgba(0,0,0,1)")
    fy.addColorStop(1, "rgba(0,0,0,0)")
    c.fillStyle = fy
    c.fillRect(0, 0, w, h)
  })
}

// Textures shared by the materials of one set, made on first use.
export class TextureBank {
  private mistTex?: THREE.Texture
  mist() {
    if (!this.mistTex) this.mistTex = this.keep(mistMap(this.rand))
    return this.mistTex
  }
  private burlapTex?: THREE.Texture
  private bumpTex?: THREE.Texture
  burlapBump() {
    if (!this.bumpTex) {
      this.bumpTex = this.keep(this.burlap().clone())
      this.bumpTex.colorSpace = THREE.NoColorSpace
    }
    return this.bumpTex
  }
  private fabricTex?: THREE.Texture
  private leafTex?: THREE.Texture
  readonly owned: THREE.Texture[] = []
  constructor(private rand: Rand) {}
  burlap() {
    if (!this.burlapTex) this.burlapTex = this.keep(burlapMap(this.rand))
    return this.burlapTex
  }
  fabric() {
    if (!this.fabricTex) this.fabricTex = this.keep(fabricMap(this.rand))
    return this.fabricTex
  }
  private canvasTex?: THREE.Texture
  canvas() {
    if (!this.canvasTex) this.canvasTex = this.keep(canvasMap(this.rand.fork("canvas")))
    return this.canvasTex
  }
  leaves() {
    if (!this.leafTex) this.leafTex = this.keep(leafMap(this.rand))
    return this.leafTex
  }
  private shaftTex?: THREE.Texture
  shaft() {
    if (!this.shaftTex) this.shaftTex = this.keep(shaftMap(this.rand))
    return this.shaftTex
  }
  keep<T extends THREE.Texture>(t: T) {
    this.owned.push(t)
    return t
  }
  dispose() {
    for (const t of this.owned) t.dispose()
    this.owned.length = 0
  }
}

export interface ClothOptions extends Fabric {
  map?: THREE.Texture
  alphaMap?: THREE.Texture | null
  amp?: number
  freq?: number
}

// Wind moves cloth in the vertex shader. The baked `sway` attribute is 0 where the
// fabric is fixed (a pole, a batten) and 1 at its free edge.
export function cloth(ctx: MaterialContext, bank: TextureBank, name: string, color: string, o: ClothOptions = {}) {
  const m = surface({ name, color, roughness: 0.94, side: THREE.DoubleSide, map: o.map || bank.fabric(), alphaMap: o.alphaMap || null, alphaTest: o.alphaMap ? 0.5 : 0 }, o)
  if (o.alphaMap) m.userData.alphaToCoverageOnMsaa = true
  m.userData.sway = true
  const amp = (o.amp ?? 0.35).toFixed(3)
  const freq = (o.freq ?? 1).toFixed(3)
  return stageMaterial(m, ctx.shared, `cloth${amp}-${freq}`, (s) => {
    s.uniforms.uTime = ctx.shared.time
    s.uniforms.uWind = ctx.shared.wind
    // `clothWind` is how far the wind has carried a point at time `t`. A painted set asks it where the cloth hung at
    // time 0, when its paintings were made (render/painted.ts).
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float sway; uniform float uTime, uWind;
vec3 clothWind(vec3 p, vec3 n, float t){
 float ph = p.x * .21 + p.z * .17;
 float wv = sin(t * 1.6 * ${freq} + p.y * .45 + ph) * .6 + sin(t * 2.7 * ${freq} + p.x * .9 - p.y * .7) * .3 + sin(t * .7 + ph * 2.0) * .4;
 vec3 o = normalize(n + vec3(.35, 0.0, .2)) * wv * sway * uWind * ${amp};
 o.x += sway * sway * uWind * ${amp} * .6 * (1.0 + sin(t * .9 + ph));
 return o; }`
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += clothWind(position, objectNormal, uTime);")
    // Thin cloth lets the light through: the side turned from the sun glows with it, dimmer, as canvas does, so an
    // awning seen from below shows its colour instead of a black sheet.
    s.uniforms.uClothSun = ctx.shared.sun
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uClothSun;")
      // Cloth passing right by the lens, a string of bunting or the edge of an awning, filled the frame with flat
      // colour. It thins out, dithered, over the last metre before the camera.
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
{ float keep = smoothstep(.8, 1.8, length(vViewPosition));
  if (keep < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > keep) discard; }`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#if NUM_DIR_LIGHTS > 0
 { float through = max(-dot(normal, normalize((viewMatrix * vec4(uClothSun, 0.0)).xyz)), 0.0);
   totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * through * .1; }
#endif`
      )
  })
}

// Leaves. With a painted map (a clump of leaves cut out from the art) the builders lay crowns and bushes as clusters of
// leaf cards instead of leafy spheres.
// Opt-in 2-layer wind sway (height-squared rolling gust + distance-attenuated leaf flutter) adapted from
// patch/forests (Victor Zakharov / Patch, MIT) and blendi/terrarium (Patch, MIT).
export function foliage(ctx: MaterialContext, bank: TextureBank, name: string, color: string, roughness = 0.9, map?: THREE.Texture, sway = 0, backlight = 0.45, round = false, edges = true) {
  const m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness: 0, map: map ?? bank.leaves(), alphaTest: map ? 0.4 : 0.5, side: THREE.DoubleSide })
  m.userData.alphaToCoverageOnMsaa = true
  if (map) m.userData.cards = true
  const hasSway = sway > 0
  const key = map ? (hasSway ? "foliagecards-sway" : "foliagecards") : hasSway ? "foliage-sway" : "foliage"
  return stageMaterial(m, ctx.shared, `${key}${round ? "-round" : ""}${edges ? "" : "-turned"}`, (s) => {
    leafLight(s, ctx.shared, backlight)
    // The normals already follow the crown, so a card seen from behind is lit as the crown is, not turned over.
    if (round) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;")
      // A card turned from the eye would shine like a mirror at that glancing angle. Leaves here have no shine at all.
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;")
    if (hasSway) {
      s.uniforms.uTime = ctx.shared.time
      s.uniforms.uWind = ctx.shared.wind
      s.uniforms.uFoliageSway = { value: sway }
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uTime, uWind, uFoliageSway;\n${WIND_GUST}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
{ vec4 fGp = vec4(position, 1.0);
#ifdef USE_BATCHING
 fGp = batchingMatrix * fGp;
#endif
#ifdef USE_INSTANCING
 fGp = instanceMatrix * fGp;
#endif
 vec3 fWPos = (modelMatrix * fGp).xyz;
 float fDist = length((modelViewMatrix * fGp).xyz);
 float fH = clamp(fWPos.y / 6.0, 0.0, 1.0);
 vec2 fG = wGust(uTime * 1.15 - fWPos.x * 0.09 - fWPos.z * 0.07);
 float fBend = fH * fH * (fG.x * 1.1 + sin(uTime * 2.3 + fWPos.z * 0.17) * 0.18) * uWind * uFoliageSway * 0.16;
 float fNear = (1.0 - smoothstep(14.0, 45.0, fDist)) * smoothstep(0.05, 0.4, fWPos.y);
 float fFl = sin(uTime * 5.2 + dot(fWPos, vec3(1.7, 2.3, 1.1))) * 0.035 * (0.35 + 0.65 * fG.y) * uWind * uFoliageSway * fNear;
 transformed += vec3(fBend * 0.8 + fFl, fBend * -0.15 + fFl * 0.5, fBend * 0.6 - fFl * 0.7); }`
        )
    }
    if (map) {
      // Alpha-tested cards thin out and vanish in small mips, so distant crowns disappear. Boost alpha by the mip level
      // being sampled, keeping the leaves' coverage at any distance.
      s.fragmentShader = s.fragmentShader.replace(
        "#include <alphatest_fragment>",
        `{ vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
 float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
 diffuseColor.a *= 1.0 + mip * 0.3;${edges ? "" : "\n diffuseColor.a *= smoothstep(0.16, 0.44, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));"} }
#include <alphatest_fragment>`
      )
    }
  })
}
// The pipeline enables the shared depth sampler only for the deferred cards.
// Fire outputs premultiplied light, mist uses ordinary source alpha.
function softCard(s: THREE.WebGLProgramParametersWithUniforms, flame: boolean) {
  Object.assign(s.uniforms, sharedVfxDepthUniforms())
  s.fragmentShader = DEPTH_FADE_GLSL + s.fragmentShader.replace(
    "#include <alphatest_fragment>",
    `diffuseColor${flame ? "" : ".a"} *= smoothstep(0.0, ${flame ? "0.085" : "0.65"}, vfxSceneDepthDiff());
#include <alphatest_fragment>`
  )
}

// Mist banks: soft unlit cloud cards in the fog's colour, blended over the scene and fogged with it.
export function mist(ctx: MaterialContext, bank: TextureBank, name: string, color: string, opacity = 0.5) {
  const m = new THREE.MeshBasicMaterial({ name, color, map: bank.mist(), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  m.userData.noShadow = true
  // A card is a flat sheet, and a camera that comes up to one or looks along it sees the sheet: the Owlbear's reveal
  // orbits through the tree line's mist, and a pale wall with a hard edge slid across the screen. So a card thins to
  // nothing close to the camera and where it is seen edge on, and mist stays something in the distance. A card lying
  // flat over water is always seen near edge on, so it keeps its edge.
  // The bank breathes: its thickness follows a slow cloud noise in world space that drifts with the wind, so fog slides
  // over a painted set, whose own paint holds still.
  m.userData.vfxSoftDepth = true
  return stageMaterial(m, ctx.shared, "mist", (s) => {
    softCard(s, false)
    s.uniforms.uTime = ctx.shared.time
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMistView; varying vec3 vMistWorld;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vMistView = -mvPosition.xyz;
{ vec4 mw = vec4(transformed, 1.0);
#ifdef USE_BATCHING
 mw = batchingMatrix * mw;
#endif
#ifdef USE_INSTANCING
 mw = instanceMatrix * mw;
#endif
 vMistWorld = (modelMatrix * mw).xyz; }`
      )
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTime; varying vec3 vMistView; varying vec3 vMistWorld;\n${NOISE_TEX}`).replace(
      "#include <map_fragment>",
      `#include <map_fragment>
{ vec3 mistNormal = normalize(cross(dFdx(vMistView), dFdy(vMistView)));
 float mistEdge = smoothstep(0.08, 0.4, abs(dot(normalize(vMistView), mistNormal)));
 diffuseColor.a *= smoothstep(1.5, 8.0, length(vMistView)) * mix(mistEdge, 1.0, abs((mistNormal * mat3(viewMatrix)).y));
 vec2 mistAt = vMistWorld.xz * .028 + vec2(vMistWorld.y * .05, 0.0);
 float mistN = sNoise(mistAt + uTime * vec2(.017, .006)).r * .65 + sNoise(mistAt * 1.9 - uTime * vec2(.008, .02)).r * .35;
 diffuseColor.a *= mix(.15, 1.7, smoothstep(.25, .7, mistN)); }`
    )
  })
}
// A cut-out painting on a card (hanging moss): alpha-tested, lit from both sides, no shadow.
export function card(ctx: MaterialContext, name: string, map: THREE.Texture, tint = "#ffffff", roughness = 0.95) {
  const m = new THREE.MeshStandardMaterial({ name, color: tint, roughness, metalness: 0, map, alphaTest: 0.35, side: THREE.DoubleSide })
  m.userData.noShadow = true
  m.userData.alphaToCoverageOnMsaa = true
  m.userData.card = true
  return stageMaterial(m, ctx.shared, "card")
}
export function glow(ctx: MaterialContext, bank: TextureBank, name: string, color: string, opacity = 0.35) {
  const m = new THREE.MeshBasicMaterial({ name, color, map: bank.shaft(), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  m.userData.noShadow = true
  return stageMaterial(m, ctx.shared, "glow")
}
// Live flame on upright cards, uv.y from the root to the tip: tongues of fire that lick upward and sway, white-gold at
// the root and deep red where they break off. Unlit and shadowless.
// Each card takes its own pattern from its facing, so crossed cards, and fires turned apart, never move as one.
export function fire(ctx: Pick<MaterialContext, "shared">, name: string, color = "#ff7a26", intensity = 1, form: FireForm = "cards") {
  if (form !== "cards") return fireForm(ctx, name, color, intensity, form)
  // Premultiplied: mostly added light, with enough cover at the core to read against a sunlit wall.
  const m = new THREE.MeshBasicMaterial({
    name,
    color,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    // Fog would add its haze across the whole card, flame or not, and draw a grey box round a distant fire.
    fog: false,
  })
  m.userData.noShadow = true
  m.userData.fire = true
  m.userData.vfxSoftDepth = true
  return stageMaterial(m, ctx.shared, "fire", (s) => {
    softCard(s, true)
    s.uniforms.uTime = ctx.shared.time
    s.uniforms.uGain = { value: intensity }
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFUv; varying float vFSeed;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFUv = uv; vFSeed = dot(normalize((modelMatrix * vec4(normal, 0.0)).xyz), vec3(3.17, 0.0, 7.31));")
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTime; uniform float uGain; varying vec2 vFUv; varying float vFSeed;\n${NOISE}`).replace(
      "#include <map_fragment>",
      `#include <map_fragment>
 { float y = vFUv.y, t = uTime + vFSeed * 4.0;
   float n = mfbm(vec2(vFUv.x * 2.6 + vFSeed, y * 1.7 - t * 1.9));
   float m2 = mfbm(vec2(vFUv.x * 5.0 - vFSeed, y * 3.2 - t * 3.1));
   float sway = (n - .5) * .5 * y + sin(t * 2.3 + y * 3.0) * .05 * y;
   float hw = mix(.46, .04, pow(max(y, 0.0001), .75)) * (.8 + .5 * n);
   float body = 1.0 - smoothstep(hw * .45, hw, abs(vFUv.x - .5 - sway));
   float top = 1.0 - smoothstep(.35, 1.0, y + (m2 - .5) * .55);
   float root = smoothstep(0.0, .08, y);
   float a = clamp(body * top * root, 0.0, 1.0);
   float flick = .85 + .15 * sin(t * 13.0) * sin(t * 7.3 + 1.0);
   vec3 c = mix(vec3(1.0, .78, .38), diffuse, smoothstep(.04, .5, y + (1.0 - body) * .55));
   c = mix(c, vec3(.62, .1, .02), smoothstep(.5, 1.0, y + (1.0 - body) * .35));
   diffuseColor = vec4(c * a * flick * uGain * 1.5, a * .45); }`
    )
  })
}
export type FireForm = "cards" | "tongues" | "blaze" | "halo" | "glint"
// The fire's other forms, asked for by a set's `form`. `tongues`: each card a row of four separate tongues of its own
// heights, joined by a hot bed at the root, gold in the core, orange in the body and red at the tips, and covering
// more than it adds, so crossed cards stack to a bright fire and not to a white smear. `halo`: a soft round glow
// centred on the card, taller than wide with a broken, shifting edge, faded as the card turns edge-on, for the light
// about a candle flame. `blaze`: one wide sheet of flame, its edge torn into wisps by warped noise, threads of heat running
// up it and a near-white heart low down, for a hearth fire seen from in front. `glint`: a gap in far leaves as a lens
// spreads it, an even round light with a soft rim, that adds to whatever is behind it and to its neighbours.
function fireForm(ctx: Pick<MaterialContext, "shared">, name: string, color: string, intensity: number, form: Exclude<FireForm, "cards">) {
  const halo = form === "halo" || form === "glint"
  const m = new THREE.MeshBasicMaterial({
    name,
    color,
    transparent: true,
    blending: halo ? THREE.AdditiveBlending : THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    fog: false,
  })
  m.userData.noShadow = true
  m.userData.fire = true
  m.userData.vfxSoftDepth = !halo
  return stageMaterial(m, ctx.shared, `fire-${form}`, (s) => {
    if (!halo) softCard(s, true)
    s.uniforms.uTime = ctx.shared.time
    s.uniforms.uGain = { value: intensity }
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFUv; varying float vFSeed; varying float vFFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFUv = uv; vFSeed = dot(normalize((modelMatrix * vec4(normal, 0.0)).xyz), vec3(3.17, 0.0, 7.31));")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFFace = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));")
    const body = form === "glint"
      ? `{ float r = length((vFUv - .5) * 2.0);
   diffuseColor = vec4(diffuse, (1.0 - smoothstep(.62, 1.0, r)) * (.8 + .2 * smoothstep(.2, .7, r)) * uGain * smoothstep(.1, .4, vFFace)); }`
      : halo
      ? `{ vec2 q = (vFUv - .5) * 2.0;
   // Taller than wide, its heart a little above the card's middle, and its edge broken and shifting.
   q = vec2(q.x * 1.3, q.y * .9 - .12);
   float edge = mfbm(vec2(atan(q.y, q.x) * 1.6 + vFSeed, uTime * .8 + vFSeed * 3.0));
   float r = length(q) * (.8 + .45 * edge);
   float g = exp(-r * r * 6.0) * (1.0 - smoothstep(.65, 1.0, r));
   float flick = .9 + .1 * sin(uTime * 9.0 + vFSeed * 7.0) * sin(uTime * 5.3 + vFSeed);
   float a = g * smoothstep(.15, .7, vFFace) * flick * uGain;
   diffuseColor = vec4(diffuse, clamp(a, 0.0, 1.0)); }`
      : form === "blaze"
      ? `{ float y = vFUv.y, x = vFUv.x - .5, t = uTime * .95 + vFSeed * 9.0;
   float n1 = mfbm(vec2(x * 4.2 + vFSeed * 3.0, y * 2.2 - t * 1.5));
   float n2 = mfbm(vec2(x * 9.0 + n1 * 2.4, y * 4.4 - t * 2.6 + vFSeed));
   float wx = x + (n1 - .47) * .42 * y + (n2 - .47) * .16 * y;
   // How high each part of the sheet stands: a few peaks that wander, and nothing at the ends.
   float peak = mfbm(vec2(wx * 6.5 + vFSeed * 5.0, t * .55));
   float hgt = (.26 + .95 * smoothstep(.22, .72, peak)) * (1.0 - pow(min(abs(wx) * 2.04, 1.0), 2.6));
   float body = smoothstep(0.0, .3, hgt - y * (.8 + .6 * n2));
   float thread = 1.0 - abs(2.0 * mfbm(vec2(wx * 13.0 + n1 * 1.6, y * 2.4 - t * 2.9)) - .94);
   thread = clamp(thread, 0.0, 1.0); thread *= thread;
   float a = clamp(body * (.06 + 1.2 * thread), 0.0, 1.0) * smoothstep(.02, .2, y + (n2 - .45) * .3) * (1.0 - smoothstep(.42, .5, abs(x)));
   float heat = body * (1.0 - y * .95) * (.45 + .8 * thread);
   vec3 c = mix(vec3(.17, .012, 0.0), diffuse * vec3(.72, .62, .3), smoothstep(.04, .3, heat));
   c = mix(c, vec3(1.0, .4, .02), smoothstep(.3, .68, heat));
   c = mix(c, vec3(1.7, .86, .2), smoothstep(.8, 1.15, heat));
   float flick = .92 + .08 * sin(t * 10.0) * sin(t * 6.1 + 1.0);
   diffuseColor = vec4(c * a * flick * uGain, a * .86); }`
      : `{ float y = vFUv.y, x = vFUv.x - .5, t = uTime * 1.15 + vFSeed * 4.0;
   float a = 0.0, heat = 0.0;
   for (int i = 0; i < 4; i++) {
     float fi = float(i);
     float off = (fi - 1.5) * .19 + sin(vFSeed * 5.1 + fi * 2.3) * .05;
     float hgt = (.5 + .45 * fract(sin(vFSeed * 12.9 + fi * 78.2) * 43758.5)) * (.86 + .14 * sin(t * (2.1 + fi * .7) + fi));
     float yy = y / hgt;
     float n = mfbm(vec2(x * 3.0 + fi * 1.7 + vFSeed, y * 2.2 - t * 2.2));
     float sway = (n - .5) * .3 * yy + sin(t * 2.7 + fi * 1.9 + yy * 4.0) * .04 * yy;
     float w = (.2 - abs(fi - 1.5) * .03) * pow(max(1.0 - yy, 0.0001), .6) * (.75 + .5 * n);
     float d = abs(x - off - sway);
     float s = (1.0 - smoothstep(w * .3, w, d)) * smoothstep(1.0, .72, yy + (n - .5) * .3);
     a = max(a, s);
     heat = max(heat, s * (1.0 - yy) * (1.0 - smoothstep(0.0, w * .8, d)));
   }
   float bed = (1.0 - smoothstep(0.0, .42, y)) * (1.0 - smoothstep(.2, .47, abs(x)));
   a = max(a, bed * .85) * smoothstep(0.0, .05, y);
   heat = max(heat, bed * .75);
   float flick = .88 + .12 * sin(t * 11.0) * sin(t * 6.7 + 1.0);
   vec3 c = mix(vec3(.4, .025, 0.0), diffuse, smoothstep(.0, .3, heat));
   c = mix(c, vec3(1.0, .36, .025), smoothstep(.35, .85, heat));
   // Deep in hue and dim but for the core: the frame's AgX curve pales and whitens bright colour, so the body is kept
   // low enough to stay orange and only the hottest part runs bright.
   diffuseColor = vec4(c * a * flick * uGain * (.5 + .6 * smoothstep(.55, 1.0, heat)), a * .8); }`
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uTime; uniform float uGain; varying vec2 vFUv; varying float vFSeed; varying float vFFace;\n${NOISE}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n ${body}`)
  })
}
// A seer's crystal ball: dark polished glass that takes the sky's reflections, with a slow swirl of light turning inside
// it and a bright rim. Made for a sphere: the swirl follows the surface normal, so it needs no UVs.
export function orb(ctx: MaterialContext, name: string, color = "#0f1a28", glow = "#7fb2ff", lens?: THREE.Texture) {
  // A picture in it already holds the lights of the room, so the sun leaves only a soft one of its own.
  const m = new THREE.MeshStandardMaterial({ name, color, roughness: lens ? 0.15 : 0.04, metalness: 0, envMapIntensity: lens ? 0.9 : 1.8 })
  return stageMaterial(m, ctx.shared, lens ? "orb-lens" : "orb", (s) => {
    s.uniforms.uTime = ctx.shared.time
    if (lens) s.uniforms.uLens = { value: lens }
    s.uniforms.uGlow = { value: new THREE.Color(glow) }
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOrbN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOrbN = normal;")
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTime; uniform vec3 uGlow; varying vec3 vOrbN;${lens ? " uniform sampler2D uLens;" : ""}\n${NOISE}`).replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
 { vec3 d = normalize(vOrbN); float t = uTime * .22;
   float sw = mfbm(vec2(atan(d.z, d.x) * 1.4 + t + d.y * 1.6, d.y * 2.2 - t * .6));
   float facing = clamp(dot(normal, normalize(vViewPosition + vec3(1e-5))), 0.0, 1.0);
   float rimBase = 1.0 - facing;
   float rim = rimBase * rimBase * rimBase;
   totalEmissiveRadiance += uGlow * (smoothstep(.35, .8, sw) * pow(max(facing, 0.0001), 1.5) * 1.1 + rim * .45);
   ${lens ? "totalEmissiveRadiance += texture2D(uLens, normalize(normal).xy * .492 + .5).rgb;" : ""} }`
    )
  })
}
export function burlap(ctx: MaterialContext, bank: TextureBank, name: string, color: string, roughness = 0.95, finish: Fabric = {}) {
  const t = bank.burlap()
  const m = surface({ name, color, roughness, metalness: 0, map: t, bumpMap: bank.burlapBump(), bumpScale: 1.6 }, finish)
  return stageMaterial(m, ctx.shared, "burlap", (s) => {
    // Before, height came from the sRGB colour sampler. Preserve that response for dated views.
    const bump = THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll("texture2D( bumpMap,", "weaveSample(")
    s.fragmentShader = s.fragmentShader.replace("#include <bumpmap_pars_fragment>", bump.replace("vec2 dHdxy_fwd()", `
vec4 weaveSample(vec2 st) { return uBeforeMaterials ? texture2D(map, st) : texture2D(bumpMap, st); }
vec2 dHdxy_fwd()`))
  })
}
// Procedural forged/brushed metal: world-space triplanar satin grain, tarnish mottling, micro-pitting and subtle relief.
// Wear scales automatically with base roughness so gold/silver/steel stay clean while wrought iron/lead show age.
// Techniques adapted from gokayfem/glsl-studies (wear/lib/01_directional_scuff_scratches, 04_pitting_corrosion, 12_rust_spread, MIT).
export function metal(ctx: MaterialContext, name: string, color: string, roughness = 0.45, metalness = 0.75) {
  const m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness })
  return stageMaterial(m, ctx.shared, "metal", (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMetWorld; varying vec3 vMetNormalW;")
      .replace(
        "#include <fog_vertex>",
        `#include <fog_vertex>
{ vec4 mp = vec4(transformed, 1.0);
 vec3 mn = objectNormal;
#ifdef USE_BATCHING
 mp = batchingMatrix * mp;
 mn = mat3(batchingMatrix) * mn;
#endif
#ifdef USE_INSTANCING
 mp = instanceMatrix * mp;
 mn = mat3(instanceMatrix) * mn;
#endif
 vMetWorld = (modelMatrix * mp).xyz;
 vMetNormalW = normalize(mat3(modelMatrix) * mn); }`
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vMetWorld; varying vec3 vMetNormalW;
${NOISE}
${NOISE_TEX}
vec3 metW(vec3 n){ vec3 w = n * n; w *= w; return w / max(w.x + w.y + w.z, 1e-4); }
float metTriBrush(vec3 p, vec3 w, vec2 s){ return sNoise(p.yz * s).r * w.x + sNoise(p.xz * s).r * w.y + sNoise(p.xy * s).r * w.z; }
vec3 metPerturb(vec3 sp, vec3 n, vec2 dh, float fd){
 vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, n), r2 = cross(n, dx);
 float det = dot(dx, r1) * fd;
 return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 metP = vMetWorld; vec3 metN = normalize(vMetNormalW); vec3 metWt = metW(metN);
float metFoot = max(length(dFdx(metP)), length(dFdy(metP)));
float metSharp = 1.0 - smoothstep(.004, .035, metFoot);
float metAge = smoothstep(.22, .72, roughness);
vec4 metLo = sNoiseTri(metP, metWt, .52);
vec4 metHi = sNoiseTri(metP + vec3(metLo.rg * .18, metLo.r * .14), metWt, 2.6);
float metPatina = metLo.r * .65 + metLo.g * .35;
float metGrit = metHi.r;
float metBrush = metSharp > 0.001 ? metTriBrush(metP, metWt, vec2(.55, 6.5)) : .5;
// Forged hammer dimples (.b) and oxidation micro-veins (.a) scale with metal roughness so gold/steel stay sleek while wrought iron reads hand-forged.
float metHammer = (1.0 - metLo.b) * metAge;
float metVein = (1.0 - smoothstep(.02, .12, metLo.a)) * smoothstep(.35, .75, metLo.g) * metAge;
float metPitRaw = clamp((.42 - metGrit) * 4.0, 0.0, 1.0);
float metPit = metPitRaw * metPitRaw * metAge;
float metShade = mix(.88, 1.12, metPatina) * (1.0 + (metBrush - .5) * .12 * metSharp);
metShade *= 1.0 - (.32 * metPit + .22 * metVein) * metSharp;
metShade *= mix(1.0 - .18 * metAge, 1.0, smoothstep(0.0, .6, metP.y));
diffuseColor.rgb *= metShade;`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (metPatina - .48) * (.18 + .18 * metAge) + metPit * .24 + metVein * .18 - (metBrush - .5) * .06 * metSharp, .12, .98);`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{ float metH = (.0035 * metPatina + .002 * metGrit - .0055 * metPit + .0045 * metHammer - .003 * metVein + .001 * metBrush) * metSharp * (.35 + .65 * metAge);
  normal = metPerturb(-vViewPosition, normal, vec2(dFdx(metH), dFdy(metH)) * 2.5, faceDirection); }`
      )
  })
}
// Window glass, `form: "seeded"`: as the set's plain glass, but each pane a shade off the next, with faint dark rain
// specks, and the sky's and the lamps' reflections held down so the panes keep their colour. A pane's tone comes from
// the whole part of its uv, so a builder gives each pane its own offset (`leadedLights` in builders/tavern.ts); the
// specks from the fraction.
export function seededGlass(ctx: MaterialContext, name: string, color: string, opacity: number, roughness: number, emissive?: string, emissiveIntensity = 1) {
  const m = new THREE.MeshPhysicalMaterial({
    name,
    color,
    roughness,
    metalness: 0,
    transparent: true,
    opacity,
    depthWrite: false,
    envMapIntensity: 0.3,
    // A lamp near the window throws a glare, not a milky wash, across the panes.
    specularIntensity: 0.2,
    ...(emissive ? { emissive: new THREE.Color(emissive), emissiveIntensity } : {}),
  })
  m.userData.glass = true
  m.userData.noShadow = true
  return stageMaterial(m, ctx.shared, "glass-seeded", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGUv;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGUv = uv;")
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vGUv;
float gHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec2 gId = floor(vGUv); vec2 gF = fract(vGUv);
float gTone = gHash(gId + .37);
diffuseColor.rgb *= mix(.9, 1.1, gTone);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))), .08 * gHash(gId + 4.1));
vec2 gG = gF * vec2(9.0, 12.0) + gId * 7.0; vec2 gC = floor(gG); vec2 gR = fract(gG) - .5;
float gH = gHash(gC);
vec2 gO = vec2(fract(gH * 13.7), fract(gH * 71.3)) - .5;
float gSpeck = step(.7, gH) * (1.0 - smoothstep(.06, .16, length((gR - gO * .55) * vec2(1.0, .75))));
diffuseColor.rgb *= 1.0 - gSpeck * .3;`
      )
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(.88, 1.12, gTone);")
  })
}
export function plain(ctx: MaterialContext, name: string, color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}, finish: Varnish & { antiTile?: boolean | number; metalness?: number; matte?: boolean } = {}) {
  const m = surface({ name, color, roughness, metalness: 0, ...extra }, finish)
  // Without a scalar, the map supplies the whole metal fraction. Before remains dielectric.
  if (m.metalnessMap && finish.metalness === undefined) m.metalness = 1
  const strength = Number(finish.antiTile ?? 0)
  return stageMaterial(m, ctx.shared, `${strength ? "std-breakup" : "std"}${finish.matte ? "-matte" : ""}`, (s) => {
    if (finish.matte) s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;")
    // Bypass only the added data maps. Keep the original normal, tint and scalar roughness.
    if (m.aoMap) s.fragmentShader = s.fragmentShader.replace("#include <aomap_fragment>", "if (!uBeforeMaterials) {\n#include <aomap_fragment>\n}")
    if (m.roughnessMap || m.metalnessMap || strength) {
      s.uniforms.uBaseMetalness = { value: extra.metalness ?? 0 }
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uBaseMetalness;")
        .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
if (uBeforeMaterials) { roughnessFactor = roughness; metalnessFactor = uBaseMetalness; }`)
    }
    if (!strength) return
    s.uniforms.uBreakup = { value: strength }
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE_TEX}\nuniform float uBreakup;`)
      .replace("#include <lights_physical_fragment>", `
if (!uBeforeMaterials) {
 vec3 pos = cameraPosition - vViewPosition * mat3(viewMatrix);
 vec2 plane = pos.xz + pos.y * vec2(.68, -.82);
 float stain = (sNoiseDual(plane * .104).r - .5) * uBreakup;
 diffuseColor.rgb *= 1.0 + stain * vec3(.96, 1.04, 1.16);
 roughnessFactor = clamp(roughnessFactor - stain * .34, .045, 1.0);
}
#include <lights_physical_fragment>`)
  })
}

// Both cutout cards and modelled trees see the same light. Cool moonlight scatters much less.
export function leafLight(s: THREE.WebGLProgramParametersWithUniforms, shared: SharedUniforms, amount: number) {
  s.uniforms.uLeafSun = shared.sun
  s.uniforms.uLeafLight = { value: amount }
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform vec3 uLeafSun; uniform float uLeafLight;")
    .replace("#include <opaque_fragment>", `
#if NUM_DIR_LIGHTS > 0
 if (!uBeforeMaterials) {
  vec3 sun = normalize(mat3(viewMatrix) * uLeafSun);
  vec3 light = directionalLights[0].color;
  float wrap = saturate(.24 - .76 * dot(normal, sun));
  float through = pow(saturate(dot(-normalize(vViewPosition), sun)), 3.0);
  float day = smoothstep(.63, 1.03, light.r / max(light.b, .001));
  float fade = (1.0 - smoothstep(12.0, 48.0, length(vViewPosition))) * mix(.08, 1.0, day);
  outgoingLight += diffuseColor.rgb * light * vec3(1.04, 1.15, .66) * (uLeafLight * fade * wrap * (.12 + .58 * through));
 }
#endif
#include <opaque_fragment>`)
}

export function decal(ctx: MaterialContext, name: string, o: { color: string; opacity: number; roughness?: number }) {
  const m = new THREE.MeshStandardMaterial({
    name, color: o.color, roughness: o.roughness ?? .94, opacity: o.opacity,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  m.userData.noShadow = m.userData.decal = true
  return stageMaterial(m, ctx.shared, "decal", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPatch;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPatch = uv * 2.0 - 1.0;")
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE_TEX}\nvarying vec2 vPatch;`)
      .replace("#include <map_fragment>", `
if (uBeforeMaterials) discard;
vec3 patchPos = cameraPosition - vViewPosition * mat3(viewMatrix);
vec2 stain = sNoiseDual((patchPos.xz + patchPos.y * .78) * .74).rg;
diffuseColor.a *= (1.0 - smoothstep(.18, 1.0, length(vPatch) + .46 * (stain.r - .36))) * smoothstep(.08, .68, stain.g);
`)
  })
}
