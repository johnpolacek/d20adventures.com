// How the surfaces of Opus 5.6's Harvest Square are finished: worn setts with depth, plaster falling off its brick,
// hewn oak, sewn canvas, leaded glass. The shapes are packages/stage/src/builders/fair.ts, whose vertex colours say
// what each point is, and the maps are made by scripts/stage-textures-fair.mjs.
import * as THREE from "three"
import type { Stage } from "@d20/stage"
import { CURTAIN, VALANCE } from "../../packages/stage/src/builders/fair-folds"
import { served } from "@d20/stage/served"
import type { MaterialSpec } from "@d20/stage/spec/set"

export const FAIR_FILES = {
  ids: "/stage/textures/fair-cobbles-ids.webp",
  straw: "/stage/textures/fair-straw.webp",
  cloth: "/stage/textures/fair-canvas.webp",
  wall: "/stage/textures/fair-wall.webp",
  brick: "/stage/textures/fair-brick.webp",
  brickRelief: "/stage/textures/fair-brick-relief.webp",
  sky: "/stage/textures/fair-sky.webp",
  stain: "/stage/textures/fair-stain.webp",
  valance: "/stage/textures/fair-valance.webp",
  curtain: "/stage/textures/fair-curtain.webp",
  linen: "/stage/textures/fair-linen.webp",
  crumple: "/stage/textures/fair-crumple.webp",
  grass: "/stage/textures/fair-grass.webp",
}

const file = (name: string) => `/stage/textures/fair-${name}.webp`
const image = (name: string, more: Partial<Extract<MaterialSpec, { type: "image" }>> = {}): MaterialSpec => ({
  type: "image", map: file(name), normal: file(`${name}-relief`), relief: 1, roughness: 0.86, shade: true, ...more,
})
// Pieces from the shared builders, whose boards are drawn along their grain and not cut one by one.
const boards = (tint: string, plank: [number, number], seed: number): MaterialSpec => ({ type: "painted", map: file("oak"), size: [0.9, 1.8], tint, plank, seed, relief: 0.05, variance: 0.5, grime: 0.6, roughness: 0.86 })
const small = (roughness: number, metalness = 0): MaterialSpec => image("plaster", { size: [0.6, 0.6], relief: 0.35, roughness, metalness })

export const FAIR_MATERIALS: Record<string, MaterialSpec> = {
  ground: { type: "image", map: file("cobbles"), normal: file("cobbles-relief"), relief: 1, roughness: 0.8, footstep: "stone" },
  // The town beyond keeps the set's own shapes, with its walls less streaked and its roofs the brown of the near ones.
  plaster: { type: "masonry", a: "#a98f70", b: "#b89d7c", c: "#94816c", block: [5.5, 4.4], joint: 0.14, mortar: "#4a3a2d", relief: 0.03, grime: 0.3 },
  plasterB: { type: "masonry", a: "#a0845f", b: "#ab8d68", c: "#8c7a64", block: [4.6, 3.8], joint: 0.14, mortar: "#4a3a2d", relief: 0.03, grime: 0.3 },
  // The South Gate's rolling doors, their beam, chains and windlasses: the gate's own parts, in this build's oak and iron.
  door: image("oak", { size: [3.1, 3.1], relief: 1.4, roughness: 0.86, tint: "#664a3a" }),
  timber: image("oak", { size: [2.4, 2.4], relief: 1.2, roughness: 0.86, tint: "#44342a" }),
  iron: { type: "metal", color: "#1d1c1c", roughness: 0.52, metalness: 0.55 },
  // The gate's walls and towers, and what stands outside it: the same on both sides of the doors.
  stone: image("castle", { size: [1, 1], relief: 1.3, roughness: 0.92 }),
  stoneRed: image("brick", { size: [1, 1], relief: 1.2, roughness: 0.92 }),
  trim: image("castle", { size: [1, 1], relief: 1, roughness: 0.9 }),
  trimB: image("castle", { size: [1, 1], relief: 1, roughness: 0.9 }),
  dark: image("castle", { size: [1, 1], relief: 1.3, roughness: 0.94 }),
  carve: image("stone", { size: [3, 3], relief: 0.8, roughness: 0.9 }),
  earth: { type: "image", map: file("earth"), normal: file("earth-relief"), relief: 1, roughness: 0.95, footstep: "earth" },
  paving: { type: "image", map: file("cobbles"), normal: file("cobbles-relief"), relief: 1, roughness: 0.8, footstep: "stone" },
  wood: boards("#c2a07e", [0.3, 3.2], 3.1),
  table: boards("#bf9870", [0.24, 1.9], 11.2),
  crate: boards("#c9a67c", [0.2, 1.2], 2.6),
  crateDark: boards("#8a6c54", [0, 40], 8.8),
  barrel: boards("#a07c58", [0.105, 1.4], 4.4),
  pole: boards("#b0906f", [0, 60], 5.7),
  chest: boards("#8a6446", [0.11, 0.9], 23.4),
  wagonWood: boards("#cfab80", [0.22, 2.4], 9.3),
  ...Object.fromEntries(Object.entries({ tentRed: "#8c3f2a", tentRust: "#a05a38", tentWine: "#6b2f33", tentTeal: "#4b5626", tentOchre: "#b08a46", tentOrange: "#a05a38", tentGreen: "#4b5626", tentCream: "#c4a67c", clothDrab: "#8a765a", wagonCanvas: "#d8cbb0" })
    .map(([name, color]) => [name, { type: "cloth", color, canvas: true, ...(name === "wagonCanvas" ? { canvas: false, amp: 0.03 } : { tatters: [4, 0.1], amp: name === "clothDrab" ? 0.12 : 0.2 }) }])) as Record<string, MaterialSpec>,
  roofFar: { type: "masonry", a: "#6e5239", b: "#7d5f41", c: "#5f5640", block: [0.6, 0.4], relief: 0.02, grime: 0.4 },
  fairPlaster: image("limewash", { roughness: 0.93 }),
  fairTimber: image("oak", { relief: 1.6, roughness: 0.84, tint: "#342d28" }),
  fairTimberWarm: image("oak", { relief: 1.2, roughness: 0.8, tint: "#7a5f49" }),
  fairLog: image("oak", { relief: 1, roughness: 0.78 }),
  fairBoards: image("oak", { relief: 1.2, roughness: 0.8 }),
  fairTiles: image("tiles", { relief: 1, roughness: 0.88 }),
  fairFarTiles: image("tiles", { size: [3.4, 3.4], relief: 1, roughness: 0.9 }),
  fairStone: image("stone", { size: [2, 2], roughness: 0.92 }),
  fairAshlar: image("stone", { size: [3, 3], relief: 1.2, roughness: 0.92 }),
  fairSlate: image("stone", { size: [3, 3], relief: 0.8, tint: "#8d9095", roughness: 0.85 }),
  fairBrick: image("brick", { size: [2, 2], roughness: 0.9 }),
  fairGlass: image("plaster", { size: [1, 1], relief: 0, roughness: 0.16 }),
  fairCanvas: image("plaster", { relief: 0.2, roughness: 0.94, double: true }),
  fairValance: image("plaster", { relief: 0.2, roughness: 0.95, double: true }),
  fairCurtain: image("plaster", { relief: 0.2, roughness: 0.97, double: true }),
  fairDrape: image("plaster", { relief: 0.2, roughness: 0.96, double: true }),
  fairFlag: image("plaster", { relief: 0.2, roughness: 0.92, double: true }),
  fairBanner: { type: "image", map: file("banners"), roughness: 0.92, double: true, shade: true },
  fairVelvet: small(0.95),
  fairRug: small(0.95),
  fairWicker: { ...small(0.85), double: true } as MaterialSpec,
  fairPot: small(0.62),
  fairProduce: small(0.52),
  fairRope: small(0.95),
  fairStraw: { ...small(0.8), double: true } as MaterialSpec,
  fairGold: { ...small(0.3, 0.7), double: true } as MaterialSpec,
  fairBrass: { ...small(0.34, 1), tint: "#c79a4a", double: true } as MaterialSpec,
  fairPewter: { ...small(0.42, 1), tint: "#a9a7a0", double: true } as MaterialSpec,
  fairGem: small(0.08),
  fairIron: { ...small(0.6, 0.8), tint: "#2c2927", double: true } as MaterialSpec,
  fairVoid: { type: "plain", color: "#0c0a09", roughness: 1 },
  fairLight: { type: "plain", color: "#2a1c10", roughness: 0.4, emissive: "#ffb45e", emissiveIntensity: 1.6 },
}

// ── Shaders ──────────────────────────────────────────────────────────────────
type Shader = THREE.WebGLProgramParametersWithUniforms
type Edit = [token: string, code: string]
const COMMON = "#include <common>"
const MAP = "#include <map_fragment>"
const COLOUR = "#include <color_fragment>"
const ROUGH = "#include <roughnessmap_fragment>"
const NORMAL = "#include <normal_fragment_maps>"
const GLOW = "#include <emissivemap_fragment>"
const AFTER = "#include <aomap_fragment>"
const OUT = "#include <opaque_fragment>"
// One bad pixel would spread through the bloom and black out the frame.
// Smoke and dust hang low in the north street, and nowhere else.
const SAFE: Edit = [OUT, /* glsl */ `if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * .2;
{ float away1 = smoothstep(27.0, 70.0, uFairZ - fairAt.z) * smoothstep(16.0, 5.0, abs(fairAt.x));
 outgoingLight = mix(outgoingLight, vec3(.58, .48, .37), away1 * smoothstep(18.0, 60.0, length(vViewPosition)) * exp(-max(fairAt.y, 0.0) / 20.0) * .30); }
${OUT}`]

const PARS = /* glsl */ `
#include <common>
uniform sampler2D tCloth, tWall, tStain, tBrickRelief, tCrumple; uniform vec3 uFairSun;
// Where the middle of the square stands, north to south. The gate stands 67 m south of it.
uniform float uFairZ;
float fairLit = 1.0, fairAo = 1.0;
float fhash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float fhash3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float fluma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
`
// A relief map holds the normal's x and y, with the height in blue.
const RELIEF = /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
 vec2 fairXy = (texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * normalScale * (1.0 - .8 * smoothstep(35.0, 110.0, fairFar));
 normal = normalize(tbn * vec3(fairXy, sqrt(max(.06, 1.0 - dot(fairXy, fairXy)))));
#endif
`
const WORLD = "vec3 fairAt = cameraPosition - vViewPosition * mat3(viewMatrix); float fairFar = length(vViewPosition);"
const OCCLUDE = /* glsl */ `
#include <aomap_fragment>
reflectedLight.directDiffuse *= fairLit; reflectedLight.directSpecular *= fairLit;
reflectedLight.indirectDiffuse *= fairAo; reflectedLight.indirectSpecular *= fairAo;
`

const setts: Edit[] = [
  [COMMON, PARS + /* glsl */ `
uniform sampler2D tIds, tStraw, tRelief;
vec3 fairN = vec3(0.0, 0.0, 1.0); float fairRough = .85;
float sett(vec2 p, vec2 dx, vec2 dy){ return textureGrad(tRelief, p, dx, dy).b; }
`],
  [MAP, /* glsl */ `
${WORLD}
{
 vec3 look = normalize(fairAt - cameraPosition);
 const float S = 2.5; const float DEEP = .029;
 const mat2 SKEW = mat2(.985, .173, -.173, .985);
 vec2 ground = fairAt.xz;
 // The courses wander, and lie a little askew to the square.
 vec2 g = SKEW * ground / S + (texture2D(tCloth, ground / 41.0).rg - .5) * .16 + (textureLod(tCloth, ground / 9.0, 3.0).rg - .5) * .10;
 vec2 dx = dFdx(g), dy = dFdy(g);
 float near = 1.0 - smoothstep(13.0, 22.0, fairFar);
 vec2 q = g; float h = 1.0;
 if (near > 0.0 && look.y < -.01) {
  vec2 run = SKEW * look.xz / max(-look.y, .16) * DEEP / S * near;
  const float N = 26.0; vec2 st = run / N; float deep = 0.0; float last = 0.0;
  h = sett(q, dx, dy);
  for (float i = 0.0; i < N; i++) { if (deep >= 1.0 - h) break; last = (1.0 - h) - deep; q += st; deep += 1.0 / N; h = sett(q, dx, dy); }
  float over = deep - (1.0 - h);
  if (deep > 0.0) q -= st * clamp(over / max(over + last, 1e-4), 0.0, 1.0);
  h = sett(q, dx, dy);
  float hit = 0.0; vec2 up = SKEW * uFairSun.xz / max(uFairSun.y, .2) * DEEP / S;
  for (float i = 1.0; i <= 7.0; i++) { float t = i / 7.0 * (1.0 - h); hit = max(hit, sett(q + up * t, dx, dy) - (h + t)); }
  fairLit = 1.0 - near * smoothstep(.04, .34, hit) * .62;
 } else h = sett(q, dx, dy);
 vec3 rel = textureGrad(tRelief, q, dx, dy).xyz;
 vec3 rock = textureGrad(map, q, dx, dy).rgb / .181;
 vec4 id = textureLod(tIds, q, 0.0);
 vec3 who = vec3(floor(id.r * 255.0 + .5), floor(q) + (floor(id.gb * 2.55 + .5) - 1.0));
 float k1 = fhash3(who), k2 = fhash3(who.yzx + 3.7), k3 = fhash3(who.zxy + 9.1);
 // Each stone its own: umber, dark brown, slate, ochre and now and then a rust one.
 vec3 stone = mix(vec3(.140, .104, .074), vec3(.212, .156, .108), k1);
 stone = mix(stone, vec3(.088, .079, .071), smoothstep(.50, .62, k2));
 stone = mix(stone, vec3(.205, .150, .096), smoothstep(.76, .80, k2) * .8);
 stone = mix(stone, vec3(.196, .106, .072), smoothstep(.90, .93, k2) * .85);
 stone *= mix(.66, 1.24, k3) * vec3(1.08, 1.14, 1.24);
 float away = smoothstep(16.0, 46.0, fairFar);
 stone = mix(stone, vec3(.172, .131, .094), away * .4);
 vec3 broad = texture2D(tCloth, ground / 8.3).rgb;
 vec3 wide = texture2D(tCloth, ground.yx / 23.0).rgb;
 vec2 c0 = ground / .62 + vec2(k2, k3) * 7.0;
 vec3 chip = texture2D(tStain, c0).rgb / vec3(.61, .48, .34);
 float vein = texture2D(tCloth, ground / .83 + vec2(k3, k1) * 5.0).r, vein2 = texture2D(tCloth, ground.yx / .31 + vec2(k1, k2) * 5.0).r;
 float grit = texture2D(tCloth, ground / .37).b;
 // Rock that has been split and worn: pits, seams and pale scuffs over the photograph's own marks.
 float worn = fluma(rock);
 worn = mix(1.0, worn, .72);
 vec3 col = stone * mix(vec3(worn), rock, .25) * mix(1.0, clamp(fluma(chip), .5, 1.4), .5 * max(near, .5));
 float split = smoothstep(.62, .80, vein) * .6 + smoothstep(.60, .78, vein2) * .4;
 col *= 1.0 - .34 * split * max(near, .3);
 col *= 1.0 + .16 * smoothstep(1.05, 1.5, worn) + .22 * smoothstep(.44, .60, wide.g) * k1;
 // Feet have worn the crowns pale. The shoulders keep their dirt.
 float crown = smoothstep(.52, .90, h);
 col *= mix(vec3(.50, .44, .37), vec3(1.10, 1.08, 1.05), crown);
 // Trodden earth beds the stones and has crept over the low ones.
 float creep = mix(-.12, .08, smoothstep(.40, .62, broad.g * .5 + wide.g * .5)) - .05 * smoothstep(8.0, 22.0, fairFar);
 float soil = 1.0 - smoothstep(.40 + creep, .50 + creep * 1.2, h + (vein - .4) * .16 + (grit - .5) * .10 - (k3 - .5) * .12);
 vec3 earth = mix(vec3(.058, .043, .032), vec3(.102, .076, .055), broad.b) * mix(vec3(1.0), vec3(worn), .9) * (.55 + .9 * grit);
 // Moss in the damp joints.
 float moss = smoothstep(.50, .64, wide.g * .55 + broad.r * .25 + vein * .2) * (1.0 - away);
 earth = mix(earth, vec3(.062, .070, .018) * (.45 + 1.1 * grit) * worn, moss * .8);
 col = mix(col, mix(earth, stone * .55, away * .4), soil * .96);
 col = mix(col, earth * 1.5, smoothstep(.52, .70, broad.r * .45 + grit * .3 + vein2 * .25) * .3 * (1.0 - soil));
 col *= .68 + .32 * broad.g + .38 * wide.g;
 rel.xy = (rel.xy * 2.0 - 1.0) * mix(1.05, 1.3, away) * (1.0 - soil * .3);
 rel.xy += (vec2(k1, k3) - .5) * .34 * (1.0 - soil) * (1.0 - away);
 vec2 e0 = vec2(.010, 0.0);
 rel.xy -= vec2(texture2D(tStain, c0 + e0.xy).g - texture2D(tStain, c0 - e0.xy).g, texture2D(tStain, c0 + e0.yx).g - texture2D(tStain, c0 - e0.yx).g) * 1.0 * near * (1.0 - soil * .5);
 // Straw and chaff, caught in the joints and blown into drifts.
 const mat2 TURN = mat2(.809, .588, -.588, .809);
 vec4 s1 = texture2D(tStraw, TURN * ground / 1.15), s2 = texture2D(tStraw, ground.yx / 1.9 + .37), s3 = texture2D(tStraw, TURN * ground.yx / 4.6 + .61);
 float drift = smoothstep(.44, .64, wide.r * .45 + broad.g * .55);
 // Close to, a few long stalks lie over the stones and the rest is chaff in the joints.
 float bed = mix(.02 + .10 * drift, .72, soil);
 float a1 = s1.a * bed * mix(.30, .75, drift), a2 = s2.a * mix(bed, 1.0, smoothstep(.60, .72, k1 * .3 + drift * .7) * .8) * mix(.20, .70, drift), a3 = s3.a * mix(.55, 1.0, drift) * smoothstep(6.0, 13.0, fairFar);
 vec4 s4 = texture2D(tStraw, ground / 3.1 + .13); float a4 = s4.a * smoothstep(.40, .56, wide.b * .3 + broad.r * .4 + drift * .3) * smoothstep(4.0, 9.0, fairFar) * .85;
 col = mix(col, s3.rgb * 1.12, a3); col = mix(col, s4.rgb * 1.2, a4); col = mix(col, s2.rgb * .74, a2); col = mix(col, s1.rgb * .98, a1);
 rel.xy *= 1.0 - max(max(a1, a2), a4) * .6;
 // Past the gate the road runs out into fields.
 float field = smoothstep(68.0, 73.0, fairAt.z - uFairZ);
 col = mix(col, mix(vec3(.30, .23, .11), vec3(.17, .19, .075), broad.g + wide.g - .4), field);
 rel.xy *= 1.0 - field;
 fairN = vec3(rel.xy, sqrt(max(.05, 1.0 - dot(rel.xy, rel.xy))));
 // The relief lies square to the tile, so turn it with the courses.
 fairN.xy = fairN.xy * SKEW;
 fairAo = mix(1.0, smoothstep(.05, .62, h), .5);
 fairRough = mix(mix(.62, .82, k1), .97, max(soil, max(a1, a2)));
 diffuseColor.rgb = col * uTone;
}
`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = fairRough;"],
  [NORMAL, "normal = normalize((viewMatrix * vec4(fairN.x, fairN.z, fairN.y, 0.0)).xyz);"],
  [AFTER, OCCLUDE],
]

const plaster: Edit[] = [
  [COMMON, PARS + /* glsl */ `
uniform sampler2D tBrick;
float fairBroken = 0.0; vec2 fairBrickUv, fairWallUv; vec2 fairBump = vec2(0.0);
float bare(vec2 m, vec2 o){ return textureLod(tWall, m / 5.3 + o, 3.0).g * .56 + textureLod(tWall, m.yx / 2.1 + o, 2.4).g * .30 + (texture2D(tWall, m.yx / .83 + o.yx, 1.0).g - .5) * .14; }
`],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec2 m = vMapUv; vec3 panel = vColor.rgb;
 // A tall blank wall has one added to its number.
 float blank = step(1.0, panel.x); panel.x -= blank;
 vec2 o = vec2(fract(panel.x * 37.17), fract(panel.x * 91.73));
 float worst = fract(panel.x * 13.31), other = fract(panel.x * 57.7);
 // An old wall, photographed flaking to its undercoat, turned about so no two panels show the same piece of it.
 vec2 wm = m / 3.6 * (other < .5 ? vec2(-1.0, 1.0) : vec2(1.0)) + o; fairWallUv = wm;
 vec3 lime = texture2D(map, wm).rgb / vec3(.522, .446, .345);
 vec3 wall = texture2D(tWall, vec2(m.x / 3.1, m.y / 6.7) + o, 2.0).rgb;
 vec3 hair = texture2D(tWall, m / 2.4 + o.yx).rgb;
 vec3 broad = texture2D(tCloth, m / 5.1 + o.yx).rgb, cloud1 = texture2D(tCloth, m / 2.2 + o).rgb;
 float edge = min(panel.y, 1.0 - panel.y), low = 1.0 - panel.z;
 float here = bare(m, o);
 // Sound limewash is calm, a little rubbed and yellowed. The scan shows in full only where the wall has begun to go.
 float going = smoothstep(.46, .66, here * .7 + broad.g * .3);
 vec3 tone = mix(vec3(.700, .515, .345), vec3(.830, .645, .460), other);
 float f = clamp(fluma(lime), .1, 1.35);
 vec3 c = tone * mix(vec3(mix(1.0, pow(f, 1.1), .50)), pow(clamp(lime, .05, 1.35), vec3(1.1, 1.05, 1.0)), going * .6);
 c *= mix(vec3(1.0), vec3(1.0, .86, .68), smoothstep(.40, .60, cloud1.g) * .7);
 c *= .80 + .24 * cloud1.r + .20 * broad.g;
 // The top coat has come away in sheets with a hard, thick edge, and here and there the pale brick shows under it.
 float at = mix(.80, .66, step(.80, other)) - .10 * low * low;
 vec2 lit = vec2(-.018, .032);
 float there = bare(m + lit, o);
 float coat = at - mix(.10, .19, worst);
 float shed = smoothstep(coat, coat + .007, here), shed1 = smoothstep(coat, coat + .007, there);
 float gone = smoothstep(at, at + .008, here), above = smoothstep(at, at + .008, there);
 c = mix(c, c * mix(vec3(.80, .74, .66), vec3(.70, .67, .63), hair.g) * (.80 + .30 * f), shed);
 c *= 1.0 - .46 * shed * (1.0 - shed1) + .16 * (1.0 - shed) * shed1;
 vec2 bm = m / 2.9 + o;
 vec3 brick = texture2D(tBrick, bm).rgb / vec3(.227, .125, .077);
 brick = mix(vec3(fluma(brick)), brick, .22) * mix(vec3(.33, .245, .170), vec3(.46, .350, .245), broad.g);
 // Rain runs from the beam above and from the sills. On a blank wall it has run for years, green-black from the eaves.
 float runs = smoothstep(.30, .95, wall.b * (.50 + .75 * smoothstep(.10, 1.0, panel.z))) * (.15 + .75 * worst * worst);
 vec3 wet = mix(vec3(.52, .40, .26), vec3(.30, .28, .19), step(.6, fract(worst * 7.0)));
 c = mix(c, c * wet, runs * (.35 + .8 * broad.b * f) * .75 * (1.0 - blank * .6));
 vec3 long1 = texture2D(tWall, vec2(m.x / 5.3 + cloud1.g * .05, m.y / 21.0) + o).rgb;
 float wash = blank * smoothstep(.12, .70, long1.b * (.35 + .9 * smoothstep(.28, .62, texture2D(tCloth, vec2(m.x / 9.0, .3) + o).g))) * smoothstep(.02, .85, panel.z + (cloud1.g - .5) * .5);
 c = mix(c, c * mix(vec3(.25, .20, .13), vec3(.15, .165, .065), smoothstep(.42, .56, cloud1.g)), clamp(wash * (.75 + .6 * hair.g), 0.0, .95));
 float grime = (1.0 - smoothstep(0.0, .11, edge)) * .45 + smoothstep(.86, 1.0, panel.z) * .55 + smoothstep(.90, 1.0, low) * .5;
 c = mix(c, c * vec3(.40, .32, .24), clamp(grime * (.25 + 1.2 * broad.g), 0.0, .8) * (1.0 - .5 * blank));
 float crack = hair.r * step(.55, fract(worst * 3.3)) * (1.0 - gone);
 c *= 1.0 - .55 * crack;
 c = mix(c, brick, gone);
 c *= 1.0 - .58 * gone * (1.0 - above);
 // Splash and moss at the foot of the wall.
 float foot = 1.0 - smoothstep(.5, 3.2, fairAt.y + broad.g * 1.6);
 c = mix(c, c * vec3(.44, .40, .28), foot * .72);
 // The houses to the north take the sun all year, and have browned.
 c *= mix(vec3(.80, .76, .72), vec3(1.0), smoothstep(-24.0, -22.0, fairAt.z - uFairZ));
 diffuseColor.rgb = c * uTone;
 fairBroken = gone; fairBrickUv = bm;
 vec2 e = vec2(.012, 0.0);
 vec2 fall1 = vec2(here - bare(m + e.xy, o), here - bare(m + e.yx, o));
 fairBump = fall1 * (1.0 - gone) * (smoothstep(-.05, 0.0, here - at) + (1.0 - smoothstep(.0, .02, abs(here - coat)))) * 6.0 + crack * .3;
}
`],
  [NORMAL, /* glsl */ `
{
 vec2 n = (texture2D(normalMap, fairWallUv).xy * 2.0 - 1.0) * .95 + fairBump;
 n = mix(n, (texture2D(tBrickRelief, fairBrickUv).xy * 2.0 - 1.0) * 1.3, fairBroken);
 normal = normalize(tbn * vec3(n, sqrt(max(.1, 1.0 - dot(n, n)))));
}
`],
]

// Wood takes its colour from the vertex and its grain from the map. `deep` sets how black its shakes are, `silver` how far
// the weather has greyed it.
// `board` gives each board its own shade, the one its shape was built with unless the shape carries none, and can slip
// the grain along so no two boards show the same knot.
const wood = (scale: [number, number], deep: number, silver = 0.18, board = "vec3 dye = vColor.rgb;"): Edit[] => [
  [COMMON, PARS + "vec2 fairSlip = vec2(0.0);\n"],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 ${board}
 vec2 m = vMapUv * vec2(${scale[0].toFixed(3)}, ${scale[1].toFixed(3)}) + fairSlip;
 vec3 t = texture2D(map, m).rgb / vec3(.146, .122, .094);
 vec3 fine = texture2D(map, m * vec2(2.7, 1.9) + .31).rgb / vec3(.146, .122, .094);
 vec3 broad = texture2D(tCloth, fairAt.xz / 3.1 + fairAt.y / 4.3).rgb;
 vec3 c = pow(t, vec3(${deep.toFixed(2)})) * mix(vec3(1.0), fine, .45);
 c = mix(vec3(fluma(c)), c, .5) * dye;
 c *= .72 + .56 * broad.g;
 // Weathered silver on what stands in the rain, damp at its foot.
 c = mix(c, vec3(fluma(c)) * vec3(1.30, 1.18, 1.04), ${silver.toFixed(2)} * smoothstep(.40, .60, broad.r));
 c *= mix(.62, 1.0, smoothstep(0.0, .55, fairAt.y));
 diffuseColor.rgb *= c * uTone;
}
`],
  [NORMAL, RELIEF.replace("vNormalMapUv).xy", `vNormalMapUv * vec2(${scale[0].toFixed(3)}, ${scale[1].toFixed(3)}) + fairSlip).xy`)],
]

// Canvas in two-metre widths, sewn, patched and stained. Light comes through what hangs between the sun and the eye.
// `settled` names the picture of folds a hanging sheet carries, its size in metres and how strongly it is drawn.
const canvas = (o: { sewn?: boolean; through: number; crease: number; dirt?: number; settled?: [string, number, number, number] }): Edit[] => [
  [COMMON, PARS + `uniform sampler2D tValance, tCurtain, tLinen; vec2 fairFold = vec2(0.0);
float crease1(vec2 m){ return texture2D(tCloth, m / 1.3).g * .45 + texture2D(tCloth, m.yx / .52 + .3).g * .35 + texture2D(tCloth, m / .21 + .7).g * .20; }`],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec2 m = vMapUv;
 vec3 a = texture2D(tCloth, m / 2.9).rgb, b = texture2D(tCloth, m.yx / 4.3 + .23).rgb;
 // The same linen near and far, so its slubs show at any distance.
 vec3 thread = texture2D(tLinen, m / .55).rgb, slub = texture2D(tLinen, m / 1.7 + .37).rgb, wide1 = texture2D(tLinen, m / 4.6 + .11).rgb;
 vec3 old = texture2D(tStain, m / 3.1 + .41).rgb / vec3(.633, .497, .351);
 vec3 c = vColor.rgb;
 float close1 = 1.0 - smoothstep(5.0, 14.0, fairFar);
 float weave = mix(.5, thread.b * .35 + slub.b * .4 + wide1.b * .25, max(close1, .35));
 // Sun has faded it, rain has left tide marks and hands have dirtied it.
 c = mix(c, vec3(fluma(c)) * vec3(1.42, 1.22, .96), smoothstep(.30, .70, b.g) * .24);
 c *= mix(vec3(1.0), clamp(old, .3, 1.4), ${(o.dirt ?? 0.4).toFixed(2)});
 float tide = b.g * .6 + a.g * .4;
 c = mix(c, c * vec3(.74, .62, .46), smoothstep(.45, .58, tide) * .20);
 c *= 1.0 - .10 * smoothstep(.016, .0, abs(tide - .455));
 float rub = crease1(m);
 // It has been folded away wet and never lies quite flat.
 vec3 big = texture2D(tCrumple, m / 2.7).rgb, less = texture2D(tCrumple, m.yx / 1.1 + .37).rgb;
 c *= .93 + .14 * smoothstep(.34, .52, rub);
 c *= 1.0 + (big.b - .5) * .16 + (less.b - .5) * .16;
 c *= clamp(1.0 + (weave - .5) * 4.2, .5, 1.5);
${o.settled ? ` float hang = -m.y;
 c = mix(c, c * vec3(.60, .47, .33), smoothstep(.35, 1.0, hang) * smoothstep(.35, .62, a.g + (b.r - .4) * .3) * .55);` : ""}
${o.sewn ? /* glsl */ `
 // Two widths lapped and sewn, with the cloth puckered along the seam.
 float side = (fract(m.x * .5 + .5) - .5) * 2.0, near1 = abs(side);
 c *= 1.0 - .10 * smoothstep(.034, .030, near1);
 c *= 1.0 - .42 * smoothstep(.006, .001, abs(near1 - .032));
 c = mix(c, c * .45, smoothstep(.0040, .0018, abs(side - .016)) * step(.42, fract(m.y * 34.0)) * close1);
 fairFold.x += -sign(side) * smoothstep(.045, .034, near1) * smoothstep(.022, .034, near1) * .9;
 fairFold += vec2(.25, 1.0) * sin(m.y * 62.0 + 3.0 * sin(m.y * 7.0)) * .26 * exp(-near1 * 17.0);
 vec2 cell = floor(m * vec2(.5, .8)), in1 = (fract(m * vec2(.5, .8)) - .5) / vec2(.5, .8);
 if (fhash(cell + 7.3) < .10) {
  float turn1 = (fhash(cell + 1.7) - .5) * .5; in1 = mat2(cos(turn1), sin(turn1), -sin(turn1), cos(turn1)) * in1;
  vec2 d2 = abs(in1 + (rub - .4) * .03) - vec2(.095, .08); float d = max(d2.x, d2.y);
  c = mix(c, c * vec3(.86, .82, .76), smoothstep(.003, -.003, d));
  c *= 1.0 - .30 * smoothstep(.007, .0, abs(d));
  c = mix(c, c * .5, smoothstep(.0036, .001, abs(d + .010)) * step(.42, fract((in1.x + in1.y) * 46.0)) * .7);
 }` : ""}
 diffuseColor.rgb = c * uTone;
 vec2 e = vec2(.012, 0.0);
 fairFold -= vec2(crease1(m + e.xy) - rub, crease1(m + e.yx) - rub) * ${o.crease.toFixed(2)};
 fairFold += ((thread.xy + slub.xy * 1.3 + wide1.xy) * 2.0 - 3.3) * .55 * close1;
 fairFold += (big.xy * 2.0 - 1.0) * .16 + (less.yx * 2.0 - 1.0) * .30;
${o.settled ? ` vec3 lay = texture2D(${o.settled[0]}, vec2(m.x / ${o.settled[1].toFixed(3)}, m.y / ${o.settled[2].toFixed(3)})).xyz * 2.0 - 1.0;
 float hang1 = sqrt(max(.04, 1.0 - dot(lay.xy, lay.xy)));
 fairFold += lay.xy / hang1 * ${o.settled[3].toFixed(2)};` : ""}
}
`],
  [NORMAL, "normal = normalize(tbn * normalize(vec3(fairFold, 1.0)));"],
  [GLOW, /* glsl */ `
#include <emissivemap_fragment>
{ float behind = max(0.0, -dot(normal, normalize((viewMatrix * vec4(uFairSun, 0.0)).xyz)));
 totalEmissiveRadiance += diffuseColor.rgb * mix(diffuseColor.rgb, vec3(1.0), .35) * vec3(1.0, .84, .62) * behind * ${o.through.toFixed(2)}; }`],
]

const glass: Edit[] = [
  [COMMON, PARS + "vec2 fairPane = vec2(0.0); float fairLead = 0.0; vec3 fairSeen = vec3(0.0);"],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec2 m = vMapUv; vec2 d = vec2(m.x / .115 + m.y / .165, m.x / .115 - m.y / .165);
 vec2 cell = floor(d), f = abs(fract(d) - .5);
 float lead = smoothstep(.418, .452, max(f.x, f.y));
 lead = max(lead, smoothstep(.0, .004, .016 - min(m.x, m.y)));
 float k = fhash(cell + vColor.rg * 91.0), j = fhash(cell.yx + vColor.gb * 57.0);
 fairPane = (vec2(k, j) - .5) * .30; fairLead = lead;
 vec3 pane = mix(vec3(.020, .026, .030), vec3(.105, .118, .112), k * k) + step(.92, j) * vec3(.13, .085, .03);
 diffuseColor.rgb = mix(pane, vec3(.012, .010, .009), lead);
 // Each pane sits a little askew and shows its own piece of the sky or of the houses over the way.
 vec3 flat1 = normalize(cross(dFdx(fairAt), dFdy(fairAt))), look = normalize(fairAt - cameraPosition);
 if (dot(flat1, look) > 0.0) flat1 = -flat1;
 vec3 back = reflect(look, normalize(flat1 + (vec3(k, j, fhash(cell + 3.1)) - .5) * .34));
 vec3 seen = mix(vec3(.040, .032, .025), vec3(.20, .265, .35), smoothstep(-.02, .42, back.y));
 fairSeen = seen * (1.0 - lead) * (.12 + .34 * k) * (.45 + .55 * pow(1.0 - abs(dot(flat1, look)), 2.0));
}
`],
  [GLOW, "#include <emissivemap_fragment>\ntotalEmissiveRadiance += fairSeen;"],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(.12, .7, fairLead);"],
  [NORMAL, "normal = normalize(tbn * normalize(vec3(mix(fairPane, vec2(0.0), fairLead), 1.0)));"],
]

// Masonry and tiles, stained in broad patches so no course repeats.
// `block` lays courses of that size over the stone, each block of its own tone, so far walls still read as built.
const laid = (gain: string, moss: number, block?: [number, number, number], gap = 0.45): Edit[] => [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [COLOUR, /* glsl */ `
{
 vec3 broad = texture2D(tCloth, fairAt.xz / 9.7 + fairAt.y / 13.1).rgb, fine = texture2D(tCloth, fairAt.zx / 1.7 + fairAt.y / 1.3).rgb;
 vec3 c = diffuseColor.rgb * vec3(${gain}) * vColor.rgb;
 c *= .62 + .50 * broad.g + .30 * fine.g;
 float tuft = texture2D(tWall, fairAt.xz / 2.3 + fairAt.y / 2.9).g;
 float green = smoothstep(.47, .60, broad.g * .5 + fine.g * .2 + tuft * .27) * ${moss.toFixed(2)};
 c = mix(c, (.045 + fluma(c)) * mix(vec3(.74, .84, .28), vec3(1.10, 1.02, .42), fine.r), green);
${block ? `
 vec2 m = vMapUv * ${block[2].toFixed(2)}; m += (texture2D(tCloth, m / 7.0).rg - .5) * .5 + (texture2D(tWall, m / 2.6).rg - .5) * .10; m.y += .20 * sin(m.y * 1.9) + .10 * sin(m.y * .7); float row = floor(m.y / ${block[1].toFixed(2)});
 float wide = ${block[0].toFixed(2)} * (.60 + .85 * fhash(vec2(row, 3.0)));
 float along = m.x / wide + fhash(vec2(row, 9.0)); vec2 id = vec2(floor(along), row);
 float tone1 = fhash(id), tone2 = fhash(id + 5.0);
 vec2 in2 = vec2(fract(along) * wide, m.y - row * ${block[1].toFixed(2)}); vec2 gap = min(in2, vec2(wide, ${block[1].toFixed(2)}) - in2);
 float px = fwidth(m.y) + .001; float joint = 1.0 - smoothstep(.022, .055 + px, min(gap.x, gap.y) + (fine.g - .5) * .03);
 c *= mix(.66, 1.20, tone1) * mix(vec3(1.08, 1.0, .90), vec3(.92, 1.0, 1.10), tone2) * (.72 + .5 * tuft);
 c *= 1.0 - joint * ${gap.toFixed(2)}; c *= .62 + .76 * texture2D(tStain, m / 7.3).g / .497 * (.7 + .5 * fhash(id + 9.0)) * .72; c *= 1.0 + .16 * smoothstep(.10 + px, .03, ${block[1].toFixed(2)} - in2.y) * (1.0 - joint);
 // Damp streaks down the wall.
 c = mix(c, c * vec3(.36, .37, .28), smoothstep(.3, .95, texture2D(tWall, vec2(vMapUv.x * ${block[2].toFixed(1)} / 7.0, vMapUv.y * ${block[2].toFixed(1)} / 21.0)).b) * smoothstep(.40, .62, broad.g) * smoothstep(.0, 1.0, (fairAt.y - 12.0) / 22.0) * .75);` : ""}
 diffuseColor.rgb = c * uTone;
}
`],
  [NORMAL, RELIEF],
]

const plainly = (extra = "", after: Edit[] = []): Edit[] => [
  [COMMON, PARS],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec3 t = texture2D(map, vMapUv).rgb / vec3(.479, .472, .430);
 vec3 broad = texture2D(tCloth, vMapUv * .6 + fairAt.xz / 2.0).rgb;
 vec3 c = diffuseColor.rgb * vColor.rgb * mix(vec3(1.0), t, .8) * (.80 + .40 * broad.g);
 ${extra}
 diffuseColor.rgb = c * uTone;
}
`],
  [NORMAL, RELIEF],
  ...after,
]
const WEAVE = /* glsl */ `vec2 w = vMapUv * .6 * vec2(26.0, 34.0); float r = floor(w.y); float over = sin((w.x + r) * 3.14159); c *= .42 + .75 * abs(sin(w.y * 3.14159)) * (.62 + .38 * over);`
const RUG = /* glsl */ `vec2 w = vMapUv * .6; vec2 g = w * vec2(9.0, 12.0); vec2 q = abs(fract(g) - .5); float dia = abs(q.x + q.y - .32); float line = smoothstep(.075, .03, dia) + smoothstep(.13, .08, q.x + q.y); float band = smoothstep(.06, .03, abs(fract(w.y * 3.0) - .5)); c = mix(c, vec3(.44, .31, .19), clamp(line, 0.0, 1.0) * .8); c = mix(c, vec3(.05, .06, .13), band * .85); c *= .74 + .4 * abs(sin(w.x * 260.0));`

// The great doors' planks stand .84 m apart, from the edge of a 4 m gap (slidingDoors, builders/fortifications.ts).
const GATE_BOARD = /* glsl */ `float lot = fract(sin(floor((abs(fairAt.x) - 2.0) / .84) * 12.9898 + sign(fairAt.x)) * 43758.5453);
 fairSlip = vec2(fract(lot * 7.13), fract(lot * 13.7)); vec3 dye = vec3(.62 + .62 * lot, .62 + .60 * lot, .62 + .56 * lot);`
// Masonry in courses `tall` metres high, each cut from one of the four in the photograph and slid along by its own amount,
// so a tower a hundred metres high never repeats. `dress` is how far the stones are cleaned of the photograph's lichen.
const castle = (tone: string, tall: number, dress: number): Edit[] => [
  [COMMON, PARS + "vec2 fairLie;\n"],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec2 m = vMapUv; float row = floor(m.y / ${tall.toFixed(2)}); float in1 = fract(m.y / ${tall.toFixed(2)});
 float r1 = fhash(vec2(row, 3.7)), r2 = fhash(vec2(row, 11.3));
 // The photograph's bed joints, from its foot up.
 float pick = floor(r1 * 4.0);
 vec2 bed = pick < 1.0 ? vec2(.177, .428) : pick < 2.0 ? vec2(.428, .687) : pick < 3.0 ? vec2(.687, .930) : vec2(-.070, .177);
 float turn = r2 < .5 ? -1.0 : 1.0;
 vec2 span = vec2(1.0 / (${tall.toFixed(2)} * 4.0), (bed.y - bed.x) / ${tall.toFixed(2)});
 vec2 at = vec2(m.x * span.x * turn + r2 * 7.0 + r1, mix(bed.x, bed.y, in1));
 vec2 sc = vec2(span.x * turn, span.y), atx = dFdx(m) * sc, aty = dFdy(m) * sc;
 // Each course jumps to its own piece of the photograph, so the size to read it at comes from the wall, not the picture.
 float a2 = dot(atx, atx), b2 = dot(aty, aty), lod = 11.0 + .5 * log2(max(sqrt(a2 * b2), max(a2, b2) * .2));
 vec3 t = textureLod(map, at, lod).rgb / vec3(.297, .243, .146);
 vec3 rel = textureLod(normalMap, at, lod).xyz; float h = rel.z; fairLie = (rel.xy * 2.0 - 1.0) * vec2(turn, 1.0);
 // Each stretch of wall has its own cast of stone: honey, grey, rust.
 vec3 broad = texture2D(tCloth, vec2(m.x / 19.0, m.y / 13.0) + .3).rgb, near1 = texture2D(tCloth, m / 4.3).rgb;
 vec3 c = ${tone} * mix(mix(vec3(fluma(t)), t, .55), vec3(1.0), ${dress.toFixed(2)});
 c *= mix(vec3(.80, .78, .78), vec3(1.16, 1.06, .92), smoothstep(.38, .62, broad.g)) * (.80 + .22 * r1 + .24 * near1.g);
 c = mix(c, c * vec3(1.12, .90, .74), smoothstep(.52, .68, broad.r) * .45);
 // Rain has run down from every ledge, wide and thin, and blackened the wall in tongues.
 vec3 run1 = texture2D(tWall, vec2(m.x / 11.0 + near1.g * .04, m.y / 47.0)).rgb, run2 = texture2D(tWall, vec2(m.x / 4.1, m.y / 29.0) + .4).rgb;
 float wet = smoothstep(.30, .85, run1.b * (.45 + 1.1 * smoothstep(.36, .60, broad.b))) * .62 + smoothstep(.45, .95, run2.b) * .26 * smoothstep(.40, .60, near1.r);
 c = mix(c, c * vec3(.34, .32, .28), clamp(wet * (.55 + .7 * near1.b), 0.0, .8));
 // Moss and splashed earth about the foot.
 float foot = 1.0 - smoothstep(1.0, 9.0, fairAt.y + (near1.g - .5) * 9.0);
 c = mix(c, c * vec3(.52, .58, .30), foot * .55);
 c *= 1.0 - .45 * (1.0 - smoothstep(0.0, 1.2, fairAt.y));
 c *= .62 + .50 * smoothstep(.05, .55, h);
 diffuseColor.rgb = c * uTone;
}
`],
  [NORMAL, /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
{
 vec2 n = fairLie * normalScale * (1.0 - .6 * smoothstep(60.0, 200.0, fairFar));
 normal = normalize(tbn * vec3(n, sqrt(max(.06, 1.0 - dot(n, n)))));
}
#endif
`],
]
// Old brick between the stone ribs of the towers.
const towerBrick: Edit[] = [
  [COMMON, PARS],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 vec2 m = vMapUv;
 vec3 broad = texture2D(tCloth, vec2(m.x / 17.0, m.y / 11.0)).rgb, near1 = texture2D(tCloth, m / 3.7 + .2).rgb;
 vec3 t = texture2D(map, m / 4.4).rgb / vec3(.227, .125, .077);
 vec3 c = mix(vec3(.300, .128, .078), vec3(.360, .215, .130), smoothstep(.40, .62, broad.g)) * mix(vec3(fluma(t)), t, .5);
 // Lime from the joints has washed over it, and patches have been mended in stone colour.
 c = mix(c, vec3(.42, .31, .21) * (.5 + .5 * fluma(t)), smoothstep(.50, .66, near1.g * .6 + broad.b * .4) * .6);
 vec3 run1 = texture2D(tWall, vec2(m.x / 9.0 + near1.g * .04, m.y / 41.0)).rgb;
 c = mix(c, c * vec3(.36, .33, .30), clamp(smoothstep(.30, .85, run1.b * (.45 + 1.1 * smoothstep(.36, .60, broad.r))) * (.5 + .7 * near1.b), 0.0, .75));
 c *= .74 + .5 * near1.r;
 c *= 1.0 - .5 * (1.0 - smoothstep(0.0, 2.0, fairAt.y));
 diffuseColor.rgb = c * uTone;
}
`],
  [NORMAL, RELIEF.replace("vNormalMapUv).xy", "vNormalMapUv / 4.4).xy")],
]
// Outside the gate: a meadow, trodden to bare earth under the camp and along the road. The same ground from either side.
const field: Edit[] = [
  [COMMON, PARS + "uniform sampler2D tGrass, tStraw; vec3 fairN = vec3(0.0, 0.0, 1.0);\n"],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `
{
 // From the gate's face, east and south. This ground fills most cameras, so it reads only the pictures that will show.
 vec2 p = vec2(fairAt.x, fairAt.z - uFairZ - 67.0);
 vec3 wide = texture2D(tCloth, p / 37.0).rgb, broad = texture2D(tCloth, p.yx / 11.0 + .4).rgb, near1 = texture2D(tCloth, p / 3.1).rgb;
 const mat2 TURN = mat2(.809, .588, -.588, .809);
 float wander = sin(p.y * .103) * .8 + sin(p.y * .041 + 1.3) * .9;
 // Grass past the pitches, thin where people cut across it.
 float camp = length(max(abs(vec2(p.x, p.y - 62.0)) - vec2(56.0, 72.0), 0.0)), road = abs(p.x - .8 - wander * .5) - 5.5;
 float bare = p.y < -9.0 ? 40.0 : min(camp, max(road, 0.0) * 2.2 + step(275.0, p.y) * 40.0);
 float green = smoothstep(2.0, 11.0, bare + (broad.g - .5) * 26.0 + (near1.g - .5) * 9.0);
 vec3 dirt = texture2D(map, p / 2.3).rgb / vec3(.472, .263, .127);
 dirt = mix(vec3(fluma(dirt)), dirt, .6);
 vec3 c = mix(vec3(.225, .158, .100), vec3(.330, .245, .165), smoothstep(.36, .62, wide.g * .5 + broad.g * .5)) * dirt;
 // Damp hollows, and dust where the most feet go.
 c *= mix(vec3(1.0), vec3(.56, .52, .48), smoothstep(.54, .70, broad.b * .6 + near1.r * .4) * .8);
 c *= .80 + .40 * near1.g;
 // Wheels have cut two pairs of ruts up the road.
 float lane = min(abs(abs(p.x - 4.0 - wander) - .78), abs(abs(p.x - 10.2 + wander) - .80));
 float rut = (1.0 - smoothstep(.10, .34, lane + (near1.b - .5) * .18)) * smoothstep(3.0, 14.0, p.y) * smoothstep(.30, .55, wide.r + near1.r * .3);
 c *= 1.0 - .42 * rut;
 // Straw dropped by carts and beasts.
 float drift = smoothstep(.46, .66, wide.b * .4 + broad.r * .6);
 vec4 s1 = texture2D(tStraw, TURN * p / 1.5), s2 = texture2D(tStraw, p.yx / 4.1 + .37);
 c = mix(c, s2.rgb, s2.a * drift * .75); c = mix(c, s1.rgb * .9, s1.a * mix(.12, .75, drift));
 vec2 n = (texture2D(normalMap, p / 2.3).xy * 2.0 - 1.0) * 1.1 * (1.0 - smoothstep(20.0, 70.0, fairFar)) * (1.0 - green * .5);
 float gl = fluma(texture2D(tGrass, TURN * p / 4.3).rgb) / .22;
 vec3 grass = mix(vec3(.082, .140, .030), vec3(.178, .212, .058), smoothstep(.36, .64, wide.r * .5 + broad.r * .5)) * mix(1.0, gl, .75);
 grass = mix(grass, vec3(.27, .22, .10) * gl, smoothstep(.56, .70, broad.b * .5 + wide.b * .5) * .6);
 c = mix(c, grass, green);
 fairN = vec3(n, sqrt(max(.1, 1.0 - dot(n, n))));
 diffuseColor.rgb = c * uTone;
}
`],
  [NORMAL, "normal = normalize((viewMatrix * vec4(fairN.x, fairN.z, fairN.y, 0.0)).xyz);"],
]
const FINISHES: Record<string, { edits: Edit[]; tone?: number }> = {
  ground: { edits: setts, tone: 1.12 },
  stone: { edits: castle("vec3(.400, .316, .222)", 1.02, 0.12) },
  dark: { edits: castle("vec3(.235, .186, .138)", 1.2, 0.1) },
  trim: { edits: castle("vec3(.480, .392, .285)", 0.8, 0.45) },
  trimB: { edits: castle("vec3(.405, .310, .215)", 0.8, 0.4) },
  stoneRed: { edits: towerBrick },
  carve: { edits: castle("vec3(.490, .400, .295)", 6, 0.8) },
  earth: { edits: field },
  field: { edits: field },
  fairPlaster: { edits: plaster, tone: 1 },
  fairTimber: { edits: wood([1.9, 0.75], 1.75, 0.5), tone: 1 },
  door: { edits: wood([1, 1], 1.3, 0.35, GATE_BOARD), tone: 1 },
  timber: { edits: wood([1, 1], 1.2, 0.3, "vec3 dye = vec3(1.0);"), tone: 1 },
  fairTimberWarm: { edits: wood([2.2, 0.8], 1.1), tone: 1 },
  fairLog: { edits: wood([2.2, 0.7], 1), tone: 0.86 },
  fairBoards: { edits: wood([1.5, 0.75], 1), tone: 0.86 },
  fairTiles: { edits: laid("1.08, .66, .50", 0.7) },
  fairFarTiles: { edits: laid(".92, .64, .52", 0.35) },
  fairStone: { edits: laid(".95, .95, .92", 0.45) },
  fairAshlar: { edits: laid("2.15, 2.02, 1.86", 0.6, [1.35, 0.72, 3], 0.6) },
  fairSlate: { edits: laid("2.5, 2.62, 2.78", 0.25, [0.8, 0.62, 3], 0.85) },
  fairBrick: { edits: laid(".9, .85, .8", 0.1) },
  fairGlass: { edits: glass },
  fairCanvas: { edits: canvas({ sewn: true, through: 1.4, crease: 3.5 }) },
  fairValance: { edits: canvas({ sewn: true, through: 1.25, crease: 2, dirt: 0.3, settled: ["tValance", VALANCE.span, VALANCE.tall, 0.2] }) },
  fairCurtain: { edits: canvas({ through: 0.2, crease: 5, dirt: 0.4, settled: ["tCurtain", CURTAIN.span, CURTAIN.tall, 0.4] }) },
  fairDrape: { edits: canvas({ through: 0.1, crease: 7 }) },
  fairFlag: { edits: canvas({ through: 1.1, crease: 2, dirt: 0.25 }) },
  fairBanner: { edits: [[COMMON, PARS], [MAP, `${WORLD}\n#include <map_fragment>`], [COLOUR, `{ vec3 t = texture2D(tCloth, vMapUv * vec2(2.2, 3.1)).rgb; diffuseColor.rgb *= vColor.rgb * (.70 + .36 * t.g + .22 * texture2D(tCloth, vMapUv * vec2(7.0, 11.0)).b) * uTone; }`]] },
  fairVelvet: { edits: plainly("", [[GLOW, "#include <emissivemap_fragment>\n{ float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); totalEmissiveRadiance += diffuseColor.rgb * rim * .5; }"]]) },
  fairRug: { edits: plainly(RUG) },
  fairWicker: { edits: plainly(WEAVE) },
  fairPot: { edits: plainly() },
  fairProduce: { edits: plainly() },
  fairRope: { edits: plainly("c *= .7 + .5 * abs(sin(vMapUv.y * 40.0 + vMapUv.x * 90.0));") },
  fairStraw: { edits: plainly() },
  fairGold: { edits: plainly("", [[GLOW, "#include <emissivemap_fragment>\n{ vec3 v = normalize(vViewPosition); float shine = pow(max(0.0, dot(normal, normalize(v + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))), 14.0); totalEmissiveRadiance += diffuseColor.rgb * (.16 + 1.3 * shine); }"]]) },
  fairBrass: { edits: plainly() },
  fairPewter: { edits: plainly() },
  fairGem: { edits: plainly("", [[GLOW, "#include <emissivemap_fragment>\n{ float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5); vec3 v = normalize(vViewPosition); float shine = pow(max(0.0, dot(normal, normalize(v + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))), 60.0); totalEmissiveRadiance += diffuseColor.rgb * (.30 + rim * .7) + vec3(.9, .92, .88) * shine * .8; }"]]) },
  fairIron: { edits: plainly() },
}

function finish(material: THREE.Material, name: string, as: string, uniforms: Record<string, THREE.IUniform>, stop: AbortSignal) {
  const { edits, tone = 1 } = FINISHES[as]
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${key.call(material)}|fair:${as}`
  material.onBeforeCompile = function (shader: Shader, renderer) {
    compile.call(this, shader, renderer)
    if (stop.aborted) return
    const own = (this as THREE.MeshStandardMaterial).normalMap
    Object.assign(shader.uniforms, uniforms, { uTone: { value: tone }, tRelief: { value: own } })
    let code = shader.fragmentShader
    for (const [token, text] of [...edits, SAFE]) {
      if (!code.includes(token)) throw new Error(`${name} has no ${token} to finish`)
      code = code.replace(token, () => (token === COMMON ? `${text}\nuniform float uTone;` : text))
    }
    shader.fragmentShader = code
  }
  material.needsUpdate = true
  return () => {
    material.onBeforeCompile = compile
    material.customProgramCacheKey = key
    material.needsUpdate = true
  }
}

const SKY_TOP = 45
// The sky from the horizon to 45 degrees, its north over its south in the picture, running out to plain blue above.
function skyDome(map: THREE.Texture, gain: number, fog: THREE.Color) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
    uniforms: { tSky: { value: map }, uGain: { value: gain }, uHaze: { value: fog } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }",
    fragmentShader: /* glsl */ `
varying vec3 vDir; uniform sampler2D tSky; uniform float uGain; uniform vec3 uHaze;
void main(){
 vec3 d = normalize(vDir);
 float up = degrees(asin(clamp(d.y, -1.0, 1.0)));
 // The picture is drawn closer toward the middle of each half.
 float round1 = atan(d.x, abs(d.z)) / 1.57079633; round1 = sign(round1) * abs(round1) * (1.5 - .5 * abs(round1));
 vec2 uv = vec2(.5 + .5 * round1, clamp(up / ${SKY_TOP.toFixed(1)}, .003, .997) * .5 + (d.z < 0.0 ? .5 : 0.0));
 vec3 c = textureLod(tSky, uv, 0.0).rgb;
 c = mix(c, vec3(.045, .115, .36), smoothstep(41.0, 66.0, up)) * uGain;
 c = mix(c, uHaze, (1.0 - smoothstep(-1.0, 6.0, up)) * .3);
 gl_FragColor = vec4(c, 1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 24), material)
  mesh.name = "fair-sky"
  mesh.frustumCulled = false
  return mesh
}

export interface FairFinish {
  files: typeof FAIR_FILES
  sky: { gain: number }
  // Where the square's middle stands in this set, north to south: 0 in the square itself.
  z?: number
  // Materials finished under another name.
  as?: Record<string, string>
  // The set is the Gates, with the square behind its doors (gates-fair.ts).
  gates?: boolean
}

// Finishes a built stage. Resolves to what puts it back.
export async function finishFair(stage: Stage, look: FairFinish) {
  const loader = new THREE.TextureLoader()
  const entries = await Promise.all(Object.entries(look.files).map(async ([name, path]) => [name, await loader.loadAsync(served(path))] as const))
  const maps = Object.fromEntries(entries) as Record<keyof typeof FAIR_FILES, THREE.Texture>
  for (const [name, t] of entries) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    // Soft noise looks the same without it, and every surface reads it several times over.
    t.anisotropy = name === "cloth" || name === "wall" || name === "stain" ? 1 : 8
    t.colorSpace = name === "brick" || name === "straw" || name === "sky" || name === "stain" || name === "grass" ? THREE.SRGBColorSpace : THREE.NoColorSpace
  }
  // A stone's number must not blend with its neighbour's.
  maps.ids.minFilter = maps.ids.magFilter = THREE.NearestFilter
  maps.ids.generateMipmaps = false
  maps.sky.wrapT = THREE.ClampToEdgeWrapping
  const inner = stage as unknown as { sky: THREE.Mesh; shared: { sun: THREE.IUniform } }
  const uniforms: Record<string, THREE.IUniform> = {
    uFairSun: inner.shared.sun, uFairZ: { value: look.z ?? 0 }, tGrass: { value: maps.grass },
    tCloth: { value: maps.cloth }, tIds: { value: maps.ids }, tStraw: { value: maps.straw }, tWall: { value: maps.wall },
    tStain: { value: maps.stain }, tValance: { value: maps.valance }, tCurtain: { value: maps.curtain }, tLinen: { value: maps.linen }, tCrumple: { value: maps.crumple },
    tBrick: { value: maps.brick }, tBrickRelief: { value: maps.brickRelief },
  }
  const over = new AbortController()
  const done = new Set<THREE.Material>()
  const undo: (() => void)[] = []
  stage.world.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined
    if (!m || Array.isArray(m) || done.has(m)) return
    const as = look.as?.[m.name] ?? m.name
    if (!FINISHES[as]) return
    done.add(m)
    // Strung pennants would litter the square with loose shadows.
    if (m.name === "fairFlag") (o as THREE.Mesh).castShadow = false
    for (const t of [(m as THREE.MeshStandardMaterial).map, (m as THREE.MeshStandardMaterial).normalMap]) if (t) t.anisotropy = Math.max(t.anisotropy, 8)
    undo.push(finish(m, m.name, as, uniforms, over.signal))
  })
  // Pale woodsmoke, where the stage draws soot.
  const SOOT = "vec3(0.32, 0.28, 0.25)"
  stage.world.traverse((o) => {
    const m = (o as THREE.Points).material as THREE.ShaderMaterial | undefined
    if (!m || Array.isArray(m) || !m.fragmentShader?.includes(SOOT)) return
    const was = m.fragmentShader
    m.fragmentShader = was.replace(SOOT, "vec3(0.64, 0.55, 0.46)")
    m.needsUpdate = true
    undo.push(() => { m.fragmentShader = was; m.needsUpdate = true })
  })
  const fog = (stage.scene.fog as THREE.FogExp2 | null)?.color ?? new THREE.Color("#cfd6dc")
  const dome = skyDome(maps.sky, look.sky.gain, fog)
  dome.renderOrder = inner.sky.renderOrder
  // The stage reads its own sky's visibility to light the day, so it stays on and draws nothing.
  inner.sky.geometry.setDrawRange(0, 0)
  stage.scene.add(dome)
  return () => {
    over.abort()
    for (const back of undo) back()
    dome.removeFromParent()
    dome.geometry.dispose()
    ;(dome.material as THREE.Material).dispose()
    inner.sky.geometry.setDrawRange(0, Infinity)
    for (const [, t] of entries) t.dispose()
  }
}
