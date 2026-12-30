// How the surfaces of Opus 5.6's Harvest Square are finished: worn setts with depth, plaster falling off its brick,
// hewn oak, sewn canvas, leaded glass. The shapes are packages/stage/src/builders/fair.ts, whose vertex colours say
// what each point is, and the maps are made by scripts/stage-textures-fair.mjs.
import * as THREE from "three"
import type { Stage } from "@d20/stage"
import { HALL_FIRES } from "../../packages/stage/src/builders/auctionhall"
import { CURTAIN, VALANCE } from "../../packages/stage/src/builders/fair-folds"
import { served } from "@d20/stage/served"
import type { FAIR_FILES, FairFinish } from "./harvest-fair-look"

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
 float at = mix(mix(.80, .66, step(.80, other)) - .10 * low * low, .672, blank);
 vec2 lit = vec2(-.018, .032);
 float there = bare(m + lit, o);
 float coat = at - mix(.10, .19, worst);
 float shed = smoothstep(coat, coat + .007, here), shed1 = smoothstep(coat, coat + .007, there);
 float gone = smoothstep(at, at + .008, here), above = smoothstep(at, at + .008, there);
 c = mix(c, c * mix(vec3(.80, .74, .66), vec3(.70, .67, .63), hair.g) * (.80 + .30 * f), shed);
 c *= 1.0 - .46 * shed * (1.0 - shed1) + .16 * (1.0 - shed) * shed1;
 vec2 bm = m / 2.9 + o;
 vec3 brick = texture2D(tBrick, bm).rgb / vec3(.227, .125, .077);
 brick = mix(vec3(fluma(brick)), brick, .22) * mix(vec3(.37, .215, .140), vec3(.50, .330, .225), broad.g);
 // Rain runs from the beam above and from the sills. On a blank wall it has run for years, green-black from the eaves.
 float runs = smoothstep(.30, .95, wall.b * (.50 + .75 * smoothstep(.10, 1.0, panel.z))) * (.15 + .75 * worst * worst);
 vec3 wet = mix(vec3(.52, .40, .26), vec3(.30, .28, .19), step(.6, fract(worst * 7.0)));
 c = mix(c, c * wet, runs * (.35 + .8 * broad.b * f) * .75 * (1.0 - blank * .6));
 vec3 long1 = texture2D(tWall, vec2(m.x / 5.3 + cloud1.g * .05, m.y / 11.0) + o).rgb;
 float wash = blank * smoothstep(.12, .70, long1.b * (.35 + .9 * smoothstep(.28, .62, texture2D(tCloth, vec2(m.x / 9.0, .3) + o).g))) * smoothstep(.02, .85, panel.z + (cloud1.g - .5) * .5);
 c = mix(c, c * mix(vec3(.25, .20, .13), vec3(.15, .165, .065), smoothstep(.42, .56, cloud1.g)), clamp(wash * (.25 + .3 * hair.g), 0.0, .26));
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
const canvas = (o: { sewn?: boolean; through: number; crease: number; dirt?: number; settled?: [string, number, number, number]; bold?: boolean }): Edit[] => [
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
 c *= clamp(1.0 + (weave - .5) * ${o.bold ? "1.9" : "4.2"}, .5, 1.5);
${o.settled ? ` float hang = -m.y;
 c = mix(c, c * vec3(.60, .47, .33), smoothstep(.35, 1.0, hang) * smoothstep(.35, .62, a.g + (b.r - .4) * .3) * .55);` : ""}
${o.sewn ? /* glsl */ `
 // Two widths lapped and sewn, with the cloth puckered along the seam.
 float side = (fract(m.x * .5 + .5) - .5) * 2.0, near1 = abs(side);
 c *= 1.0 - ${o.bold ? ".30 * smoothstep(.055, .045, near1)" : ".10 * smoothstep(.034, .030, near1)"};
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
const GATE_BOARD = /* glsl */ `float slat = (abs(fairAt.x) - 2.0) / .84; float lot = fract(sin(floor(slat) * 12.9898 + sign(fairAt.x)) * 43758.5453), lot1 = fract(lot * 57.31);
 fairSlip = vec2(fract(lot * 7.13), fract(lot * 13.7)); float edge1 = min(fract(slat), 1.0 - fract(slat)) * .84;
 vec3 dye = vec3(1.08, 1.0, .92) * mix(.78, 1.42, lot1) * mix(.12, 1.0, smoothstep(.016, .05 + fwidth(fairAt.x), edge1)) * mix(.80, 1.0, smoothstep(.04, .16, edge1));`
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
 c = mix(c, c * vec3(.46, .44, .39), clamp(wet * (.25 + .4 * near1.b), 0.0, .34));
 // Moss and splashed earth about the foot.
 float foot = 1.0 - smoothstep(1.0, 9.0, fairAt.y + (near1.g - .5) * 9.0);
 c = mix(c, c * vec3(.52, .58, .30), foot * .55);
 c *= 1.0 - .45 * (1.0 - smoothstep(0.0, 1.2, fairAt.y));
 c *= .46 + .68 * smoothstep(.05, .50, h);
 // The photograph's mortar is as pale as its stone, so its joints are darkened where they lie, and each block takes a tone.
 vec3 cut = pick < 1.0 ? vec3(.292, .435, .925) : pick < 2.0 ? vec3(.202, .505, .841) : pick < 3.0 ? vec3(.259, .578, .894) : vec3(.129, .517, .722);
 float u1 = fract(at.x); vec3 past = step(cut, vec3(u1)); float nth = past.x + past.y + past.z;
 vec2 block = nth > 2.5 ? vec2(0.0, floor(at.x) + 1.0) : vec2(nth, floor(at.x));
 vec3 off = abs(fract(vec3(u1) - cut + .5) - .5); float side = min(off.x, min(off.y, off.z)) / span.x, lie = min(in1, 1.0 - in1) * ${tall.toFixed(2)};
 float px1 = max(length(dFdx(m)), length(dFdy(m)));
 float joint = 1.0 - smoothstep(.016, .05 + px1, min(side, lie) + (near1.b - .5) * .03);
 c *= mix(mix(.74, 1.24, fhash(vec2(block.x + block.y * 4.0, row))), 1.0, smoothstep(.03, .12, px1)) * (1.0 - .62 * joint * (1.0 - smoothstep(.12, .6, px1)));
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
 // Under the eye the same earth is read again a hand across, for its clods, grit and trodden hollows.
 float close1 = 1.0 - smoothstep(7.0, 18.0, fairFar); vec2 clod = vec2(0.0);
 if (close1 > 0.0) {
  vec2 q = TURN * p / .83;
  float grit = fluma(texture2D(map, q).rgb) / .29, tread = texture2D(tCloth, p / 1.7 + .2).r;
  c *= mix(1.0, clamp(pow(grit, 2.4), .28, 1.5) * mix(.60, 1.10, smoothstep(.34, .62, tread)), close1);
  clod = (texture2D(normalMap, q).xy * 2.0 - 1.0) * TURN * close1;
 }
 // Wheels have cut two pairs of ruts up the road.
 float lane = min(abs(abs(p.x - 4.0 - wander) - .78), abs(abs(p.x - 10.2 + wander) - .80));
 float rut = (1.0 - smoothstep(.10, .34, lane + (near1.b - .5) * .18)) * smoothstep(3.0, 14.0, p.y) * smoothstep(.30, .55, wide.r + near1.r * .3);
 c *= 1.0 - .42 * rut;
 // Straw dropped by carts and beasts.
 float drift = smoothstep(.46, .66, wide.b * .4 + broad.r * .6);
 vec4 s1 = texture2D(tStraw, TURN * p / 1.5), s2 = texture2D(tStraw, p.yx / 4.1 + .37);
 c = mix(c, s2.rgb, s2.a * drift * .75); c = mix(c, s1.rgb * .9, s1.a * mix(.12, .75, drift));
 vec2 n = (texture2D(normalMap, p / 2.3).xy * 2.0 - 1.0) * 1.1 * (1.0 - smoothstep(20.0, 70.0, fairFar)) * (1.0 - green * .5) + clod * 1.9;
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
// The same earth without its close reading, as it was until December 27.
const smoothField = field.map(([at, code]): Edit => [at, code.replace("float close1 = 1.0 - smoothstep(7.0, 18.0, fairFar);", "float close1 = 0.0;")])
// The Mordava in low sun: short chop that lies down with distance, wind lanes across it, and the sun's own path laid in
// glints from the west. It stands on the stage's water, whose swell and mirror it keeps.
const river = (way: string, gold = 1): Edit => [GLOW, /* glsl */ `#include <emissivemap_fragment>
#define CHOP(q) (sNoise((q) * vec2(.34, .52) + vec2(uTime * .02, -uTime * .05)).r * .9 + sNoise((q) * vec2(1.25, 1.9) + vec2(-uTime * .05, -uTime * .11)).r * .30 * small)
{ vec2 p = vNWorld.xz; vec3 ray = vNWorld - cameraPosition; float away = length(ray); ray /= away;
 float e = .04 + away * .0025, calm = 1.0 - .85 * smoothstep(18.0, 110.0, away), small = 1.0 - smoothstep(14.0, 40.0, away), lane = sNoise(p * vec2(.021, .009)).r;
 float h0 = CHOP(p); vec2 g = vec2(CHOP(p + vec2(e, 0.0)) - h0, CHOP(p + vec2(0.0, e)) - h0) / e * .042 * calm * mix(.35, 1.3, lane);
 vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz); up = normalize(vec3(up.x * .4 - g.x, 1.0, up.z * .4 - g.y));
 normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
 diffuseColor.rgb *= mix(.55, 1.4, lane);
 // The sun's path: bars of gold where a ripple tilts far enough, in one narrow way up the river.
 vec3 back = reflect(ray, up); vec2 flat2 = normalize(back.xz), way = normalize(vec2(${way}));
 float side = flat2.x * way.y - flat2.y * way.x, rise = back.y - .24;
 // Ripples of three sizes, each set a little across the last, or they would lie in even bars.
 vec2 bent = p + 1.4 * (sNoise(p * .045).rg - .5);
 float mess = sNoise(bent * vec2(.17, .62) + vec2(0.0, -uTime * .07)).r * .46 + sNoise(vec2(bent.x + bent.y * .35, bent.y - bent.x * .22) * vec2(.41, 1.5) + vec2(uTime * .03, -uTime * .12)).g * .34 + sNoise(vec2(bent.x - bent.y * .5, bent.y + bent.x * .3) * vec2(1.1, 3.1)).r * .20;
 float bar = smoothstep(.50, .66, mess) * smoothstep(.30, .62, sNoise(p * vec2(.028, .05) + .3).g); bar = mix(bar, .22, smoothstep(40.0, 95.0, away));
 totalEmissiveRadiance += vec3(1.15, .60, .16) * ${gold.toFixed(2)} * step(0.0, dot(flat2, way)) * exp(-side * side * 26.0) * exp(-rise * rise * 10.0) * (.05 + .95 * bar) * smoothstep(3.0, 14.0, away); }`]
// Gold leaf by day. It throws back the low sun and the open sky, and what faces down or into a hollow goes brown.
const leaf = (sun: string): Edit[] => [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [GLOW, /* glsl */ `#include <emissivemap_fragment>
{ vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz), back = reflect(normalize(fairAt - cameraPosition), up);
 float open = smoothstep(-.25, .85, back.y), sun = pow(max(0.0, dot(back, normalize(vec3(${sun})))), 9.0), gold = smoothstep(.12, .42, fluma(diffuseColor.rgb));
 totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vec3(1.0, .82, .55) * gold * (.42 * open + 2.2 * sun);
 diffuseColor.rgb *= mix(.62, 1.0, smoothstep(-.5, .45, up.y + .35)); }`],
]
// ── The lanes ────────────────────────────────────────────────────────────────
const swap = (code: string, pairs: [string, string][]) => pairs.reduce((c, [a, b]) => { if (!c.includes(a)) throw new Error(`Nothing to swap: ${a}`); return c.replace(a, () => b) }, code)
// The square's setts after a night of rain, in greys and slates: no straw and no fields, dark where wet, and standing water
// in the low places, flat and black, that shows the sky and the lamps.
const laneSetts: Edit[] = setts.map(([token, code]): Edit => (token === COMMON ? [token, `${code}\nfloat laneWater = 0.0, laneDamp = 0.0;`] : token === AFTER ? [token, `${code}
// A lamp in a puddle glows. It does not flash. On the wet crowns of the stones it does.
reflectedLight.directSpecular = min(reflectedLight.directSpecular * mix(1.7, 1.0, laneWater), mix(vec3(.95, .66, .36), vec3(.40, .29, .17), laneWater));
#ifdef USE_FOG
{ // Rain on every stone, and the sky lying in it wherever the eye comes in low.
 float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
 reflectedLight.indirectSpecular += fogColor * graze * mix(.30, .92, laneDamp) * mix(1.0, .55, laneWater) * (.55 + .45 * smoothstep(12.0, 3.0, fairFar)); }
#endif`] : token !== MAP ? [token, code] : [token, swap(code, [
  ["stone *= mix(.66, 1.24, k3) * vec3(1.08, 1.14, 1.24);", "stone = mix(vec3(fluma(stone)), stone, .34) * mix(.62, 1.22, k3) * vec3(.98, 1.06, 1.10);"],
  ["float bed = mix(.02 + .10 * drift, .72, soil);", "float bed = .10 * drift * soil;"],
  ["mix(.55, 1.0, drift) * smoothstep(6.0, 13.0, fairFar);", "0.0;"],
  ["* smoothstep(4.0, 9.0, fairFar) * .85;", "* 0.0;"],
  ["float field = smoothstep(68.0, 73.0, fairAt.z - uFairZ);", `float field = 0.0;
 float lie1 = wide.r * .55 + broad.r * .25 + texture2D(tCloth, ground / 3.1).r * .20;
 float pool = smoothstep(.580, .640, lie1 + (.62 - h) * .10), damp = smoothstep(.28, .52, lie1); laneWater = pool; laneDamp = damp;
 col *= mix(.92, .56, damp); col = mix(col, vec3(fluma(col)), .25);`],
  ["fairN = vec3(rel.xy, sqrt(max(.05, 1.0 - dot(rel.xy, rel.xy))));", "rel.xy = mix(rel.xy, (texture2D(tCloth, ground / 1.7).rg - .5) * .05 + (texture2D(tCloth, ground.yx / .9).rg - .5) * .02, pool); col = mix(col, col * .30 + vec3(.004, .006, .006), pool);\n fairN = vec3(rel.xy, sqrt(max(.05, 1.0 - dot(rel.xy, rel.xy))));"],
  ["fairAo = mix(1.0, smoothstep(.05, .62, h), .5);", "fairAo = mix(1.0, smoothstep(.05, .62, h), .5 * (1.0 - pool));"],
  ["fairRough = mix(mix(.62, .82, k1), .97, max(soil, max(a1, a2)));", "fairRough = mix(mix(mix(.62, .80, k1), mix(.30, .46, k1), damp), .9, soil * .7); fairRough = mix(fairRough, .10, pool); fairLit = mix(fairLit, 1.0, pool);"],
])]))
// The same setts with every warm lamp of the street lying in them: a long streak toward the eye, whole in the pools and
// broken over the crowns of the stones.
const lampSetts: Edit[] = laneSetts.map(([token, code]): Edit => (token === MAP ? [token, swap(code, [
  // Its pools are smaller, with the setts standing up through them, and rain still falls in them.
  ["smoothstep(.580, .640, lie1 + (.62 - h) * .10)", "smoothstep(.590, .640, lie1 + (.62 - h) * .16)"],
  ["(texture2D(tCloth, ground / 1.7).rg - .5) * .05", "(texture2D(tCloth, ground / 1.7).rg - .5) * .10 + (texture2D(tCloth, ground * 3.1).rg - .5) * .10"],
])] : token !== AFTER ? [token, code] : [token, `${code}
#if NUM_POINT_LIGHTS > 0
{ vec3 eye = normalize(vViewPosition), rise = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), at = -vViewPosition;
 vec3 lie = normalize(mix(rise, normal, mix(.62, .9, laneWater))), back = reflect(-eye, lie);
 float skim = .10 + .90 * pow(1.0 - clamp(dot(lie, eye), 0.0, 1.0), 2.2);
 vec3 streak = vec3(0.0);
 for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
  vec3 to = pointLights[i].position - at, c = pointLights[i].color; float far = length(to), top = max(c.r, .0001);
  vec3 off = back - to / far; float up = dot(off, rise), wide = dot(off, off) - up * up;
  streak += c / top * smoothstep(.55, .85, (c.r - c.b) / top) * min(top * .14, 1.0) * smoothstep(26.0, 6.0, far) * exp(-wide * mix(260.0, 620.0, laneWater) - up * up * 6.0);
 }
 reflectedLight.directSpecular += min(streak, vec3(1.3)) * skim * mix(.30 + .5 * laneDamp, 1.9, laneWater) * vec3(1.0, .86, .60); }
#endif`]))
// The setts of a street under a bright mist. The houses stand between the stones and most of that sky, so the wet gives
// back less of it, and the standing water is nearly black but for the lamps.
const shoreSetts: Edit[] = lampSetts.map(([token, code]): Edit => (token !== AFTER ? [token, code] : [token, swap(code, [
  ["reflectedLight.indirectSpecular += fogColor * graze * mix(.30, .92, laneDamp) * mix(1.0, .55, laneWater)", "reflectedLight.indirectSpecular *= mix(.8, .26, laneWater); reflectedLight.indirectSpecular += fogColor * graze * mix(.16, .48, laneDamp) * mix(1.0, .3, laneWater)"],
  // A red lamp lies in the wet close by it, and does not run the length of the street.
  ["streak += c / top *", "streak += mix(.22, 1.0, smoothstep(.08, .22, c.g / top)) * c / top *"],
])]))
// A window with a lamp behind it: old uneven panes, brighter low down where the candle stands, a few gone dim.
const litGlass: Edit[] = glass.map(([token, code]): Edit => (token !== GLOW ? [token, code] : [token, /* glsl */ `#include <emissivemap_fragment>
{ vec2 m = vMapUv, cell = floor(vec2(m.x / .115 + m.y / .165, m.x / .115 - m.y / .165)); float a = fhash(cell + vColor.rg * 91.0), b = fhash(vColor.rg * 17.0 + .3);
 float low = exp(-max(m.y - .15, 0.0) * 1.1), flick = .9 + .1 * texture2D(tCloth, m * .7 + vColor.gb).g;
 vec3 warm = mix(vec3(1.0, .40, .10), vec3(1.0, .62, .26), low);
 totalEmissiveRadiance += warm * (1.0 - fairLead) * (.30 + 1.10 * low) * mix(.25, 1.20, a * a) * mix(.35, 1.15, b) * mix(.22, 1.0, smoothstep(.34, .58, texture2D(tCloth, m * vec2(.42, .23) + vColor.rg * 3.0).r)) * flick * .72; }`]))
// The same lights over the black market, where most are shuttered inside and a few have a lamp close behind the glass.
const dimGlass: Edit[] = litGlass.map(([token, code]): Edit => (token !== GLOW ? [token, code] : [token, /* glsl */ `#include <emissivemap_fragment>
{ vec2 m = vMapUv, cell = floor(vec2(m.x / .115 + m.y / .165, m.x / .115 - m.y / .165)); float a = fhash(cell + vColor.rg * 91.0), b = fhash(vColor.rg * 17.0 + .3);
 vec2 lamp = vec2(.25 + b * .9, .35 + fhash(vColor.gb * 23.0) * .5); float close = exp(-dot(m - lamp, m - lamp) * 4.5), haze = exp(-max(m.y - .1, 0.0) * 1.6);
 totalEmissiveRadiance += mix(vec3(1.0, .33, .055), vec3(1.0, .60, .20), close) * (1.0 - fairLead) * (close * 1.1 * step(.42, b) + haze * mix(.03, .26, b * b)) * mix(.35, 1.15, a * a); }`]))
// Old street stone in the wet: the scan's own yellow taken down to grey, one block nearer the next in tone, and then what
// years do to a wall, which is dark runs under every ledge, soot in broad patches and moss at the foot.
const weathered = (flat: boolean, lime = false): Edit[] => [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ float l = fluma(diffuseColor.rgb); vec3 c = mix(l * vec3(.94, 1.0, 1.02), diffuseColor.rgb, .24) * pow(max(l, .004) / .16, -.34);
 vec2 q = ${flat ? "fairAt.xz" : "vec2(fairAt.x + fairAt.z * .83, fairAt.y)"};
 float run = texture2D(tCloth, q * ${flat ? "vec2(.23, .19)" : "vec2(.31, .034)"}).r * .6 + texture2D(tCloth, q * ${flat ? "vec2(.71, .83)" : "vec2(1.27, .10)"} + .4).r * .4;
 float soot = texture2D(tCloth, q.yx * .083 + .2).r, worn = texture2D(tStain, q * .53).r;
 float dark = smoothstep(.60, .36, run * .55 + soot * .45);
 c *= mix(1.14, .40, dark) * mix(.72, 1.16, smoothstep(.62, .92, worn));
 ${flat ? "" : "float moss = smoothstep(2.0, .1, fairAt.y) * smoothstep(.47, .62, texture2D(tCloth, q * .37).r); c = mix(c, vec3(.040, .056, .022) * (.5 + l * 3.0), moss * .6);"}
 ${lime ? `// Render clings to it in places, stained brown, and has let go of the rest.
 float skin = smoothstep(.485, .515, texture2D(tCloth, q * .17 + .2).r * .55 + texture2D(tCloth, q * .61).g * .20 + texture2D(tCloth, q * 1.9).r * .30 - .015), old = texture2D(tStain, q * .29 + .4).g;
 vec3 coat = mix(vec3(.060, .056, .050), vec3(.215, .205, .185), smoothstep(.52, .90, old)) * mix(1.0, .45, dark);
 c = mix(c * .82, coat, skin * .85) * mix(1.0, .55, skin * (1.0 - skin) * 4.0);` : ""}
 diffuseColor.rgb = c; roughnessFactor = mix(roughnessFactor, ${flat ? ".26" : ".44"}, dark * .7); }`],
]
// The same wall by the water: its render has come away in hard edged plates and the stone under it is black with damp.
const shoreWall: Edit[] = weathered(false, true).map(([token, code]): Edit => (token !== ROUGH ? [token, code] : [token, swap(code, [
  // A step or the top of a ledge takes its stains from above, or they run into lines.
  ["vec2 q = vec2(fairAt.x + fairAt.z * .83, fairAt.y);", "vec3 lie = normalize(cross(dFdx(fairAt), dFdy(fairAt))); bool level = abs(lie.y) > .8; vec2 q = level ? fairAt.xz : vec2(fairAt.x + fairAt.z * .83, fairAt.y);"],
  ["texture2D(tCloth, q * vec2(.31, .034)).r * .6 + texture2D(tCloth, q * vec2(1.27, .10) + .4).r * .4;", "texture2D(tCloth, q * (level ? vec2(.23, .19) : vec2(.31, .034))).r * .6 + texture2D(tCloth, q * (level ? vec2(.71, .83) : vec2(1.27, .10)) + .4).r * .4;"],
  ["c = mix(c * .82, coat, skin * .85) * mix(1.0, .55, skin * (1.0 - skin) * 4.0);", "c = mix(c * .82, coat * vec3(1.32, 1.36, 1.30) * mix(.78, 1.16, smoothstep(.40, .60, texture2D(tCloth, q * .47 + .3).g)), skin * (level ? .30 : mix(.92, .30, smoothstep(3.2, 4.2, fairAt.y)))) * mix(1.0, .22, skin * (1.0 - skin) * 4.0);"],
])]))
// The auction hall's stone: the same wall, with every torch and lamp in it lighting the courses about it. There are more of
// them than a room may have lights. Water comes off each ledge in runs, some of lime and some black, no two as long, and the
// hall goes dark above its lamps.
const hallStone: Edit[] = [
  ...weathered(false).map(([token, code]): Edit => (token === ROUGH ? [token, code + /* glsl */ `
{ float y = fairAt.y, l = fluma(diffuseColor.rgb); vec3 c = diffuseColor.rgb * 1.22; float lime = 0.0, black = 0.0;
 if (y < 9.35) {
  float al = fairAt.z > 0.0 && length(fairAt.xz) > 5.0 ? atan(fairAt.z, fairAt.x) * 10.0 : fairAt.z < -5.0 ? fairAt.x : fairAt.z;
  lime = max(hallRun(al, y, 5.24, 1.3), hallRun(al, y, 8.45, 3.6)); black = max(hallRun(al + 23.7, y, 5.24, 1.5), hallRun(al + 23.7, y, 8.45, 4.2));
  c = mix(c, l * vec3(1.12, .84, .60), smoothstep(3.95, 3.5, y) * .7);
  hallBase = c;
  c *= fairAt.z < -5.0 ? mix(1.0, .45, smoothstep(6.6, 9.0, y)) : y < 3.9 ? .30 : mix(1.05, mix(.56, .17, smoothstep(5.6, 8.4, y)), smoothstep(5.30, 5.45, y));
  // Damp has got into it in broad patches.
  c *= mix(.62, 1.08, smoothstep(.40, .58, texture2D(tCloth, vec2(al * .13, y * .17)).r));
 } else {
  // The dome sweats in patches, from its joints down.
  float al = atan(fairAt.z - 1.0, fairAt.x) * 3.8, broad = texture2D(tCloth, vec2(al * .11, y * .10)).r * .6 + texture2D(tCloth, vec2(al * .39, y * .21 + .4)).r * .4, drip = texture2D(tCloth, vec2(al * .83, y * .13)).r;
  black = smoothstep(.49, .37, broad) * .8; lime = smoothstep(.52, .66, broad * .6 + drip * .4) * .55; hallBase = c;
  c *= mix(.66, 1.2, smoothstep(9.7, 12.9, y));
 }
 // None of it runs in under an arch, where no wet comes.
 float deepIn = y < 9.35 && fairAt.z > -5.0 ? 10.0 - (fairAt.z > 0.0 ? length(fairAt.xz) : abs(fairAt.x)) : 1.0, dry = smoothstep(-.10, .02, deepIn); lime *= dry; black *= dry;
 // The gallery's front takes the worst of it: white where lime has set, in broken runs, and black under the rail and off the lip.
 float front = smoothstep(1.35, 1.5, deepIn) * (1.0 - smoothstep(2.4, 2.6, deepIn)) * step(3.8, y) * step(y, 5.32);
 if (front > 0.0) { float al = fairAt.z > 0.0 ? atan(fairAt.z, fairAt.x) * 10.0 : fairAt.z;
  c *= mix(1.0, .74, front);
  float set = hallRun(al + 51.0, y, 5.30, 1.9), worn = texture2D(tCloth, vec2(al * .43, y * .21)).r;
  c = mix(c, vec3(.33, .45, .40) * mix(.55, 1.2, worn), set * smoothstep(.40, .56, worn) * front * .8);
  black = max(black, front * max(smoothstep(4.96, 5.10, y) * step(y, 5.13) * smoothstep(.36, .56, worn) * .85, hallRun(al + 77.0, y, 4.24, .75))); }
 c = mix(c, (fluma(c) * 1.05 + .040) * vec3(.98, 1.40, 1.26), lime * .72);
 c = mix(c, c * vec3(.17, .22, .19), black * .9);
 diffuseColor.rgb = c; roughnessFactor = mix(roughnessFactor, .34, lime * .6); }`] : token !== COMMON ? [token, code] : [token, code + /* glsl */ `
vec3 hallBase = vec3(0.0);
// How wet the wall is under a ledge: each hand's breadth of it runs its own way down, thins, breaks, and stops.
float hallRun(float al, float y, float ledge, float most){
 float d = ledge - y; if (d < 0.0 || d > most) return 0.0;
 // Straight down, but for a hand's width of wander. Wide where it comes over the ledge, and fingers by the time it stops.
 float x = al + (texture2D(tCloth, vec2(al * .19, y * .19)).r - .5) * .16;
 float col = texture2D(tCloth, vec2(x * .17, .31)).r * .55 + texture2D(tCloth, vec2(x * .71, .77)).r * .45, fine = texture2D(tCloth, vec2(x * 1.3, y * .23)).r * .6 + texture2D(tCloth, vec2(x * .37, y * .41 + .2)).r * .4;
 float len = most * smoothstep(.40, .60, col), thin = .10 * d / most;
 return smoothstep(len, len * .3, d + (fine - .47) * 1.4) * smoothstep(.41 + thin, .54 + thin, col) * mix(.2, 1.0, smoothstep(.36, .60, fine)); }
float hallFire(vec3 at, vec3 n, vec3 fire, float k){ vec3 d = fire - at; float l = dot(d, d); return k * max(dot(n, d * inversesqrt(l)) * .96 + .04, 0.0) / (.16 + l) * smoothstep(7.2, 1.1, l); }
`])),
  [GLOW, /* glsl */ `#include <emissivemap_fragment>
{ vec3 n = normalize(normal * mat3(viewMatrix)); float got = 0.0, hid = 0.0;
 // A lamp behind the wall lights what is behind the wall, and spills on the edge of its own arch.
 float back = smoothstep(.09, -.05, fairAt.z > 0.0 ? 10.0 - length(fairAt.xz) : 10.0 - abs(fairAt.x));
 // The gallery's floor is between the lamps under it and those over it.
 if (fairAt.y < 3.9) {
${HALL_FIRES.filter((f) => f[1] < 3.9).map(([x, y, z, k]) => ` ${Math.hypot(x, z) > 10.1 ? "hid" : "got"} += hallFire(fairAt, n, vec3(${[x, y, z].map((v) => v.toFixed(3)).join(", ")}), ${k.toFixed(2)});`).join("\n")}
 } else {
${HALL_FIRES.filter((f) => f[1] >= 3.9).map(([x, y, z, k]) => ` ${Math.hypot(x, z) > 10.1 ? "hid" : "got"} += hallFire(fairAt, n, vec3(${[x, y, z].map((v) => v.toFixed(3)).join(", ")}), ${k.toFixed(2)});`).join("\n")}
 }
 got += hid * back; got *= smoothstep(9.5, 8.7, fairAt.y);
 // Close to the fire it is amber, and it goes to red as it dies.
 totalEmissiveRadiance += hallBase * mix(vec3(1.0, .29, .035), vec3(1.0, .50, .11), smoothstep(.12, 1.5, got)) * got * 5.0; }`],
]
// Its floor: flags worn level, wet in broad sheets that show the cold light and the smoke, and never glitter.
const hallFlags: Edit[] = [...weathered(true).map(([token, code]): Edit => (token === ROUGH ? [token, code + /* glsl */ `
{ float wet = smoothstep(.43, .57, texture2D(tCloth, fairAt.xz * .11 + .3).r * .65 + texture2D(tCloth, fairAt.xz * .47).g * .35); diffuseColor.rgb *= mix(1.0, .5, wet); roughnessFactor = mix(.6, .2, wet); hallWet = wet; }`] : token === COMMON ? [token, code + "\nfloat hallWet = 0.0;\n"] : [token, code])), [AFTER, /* glsl */ `#include <aomap_fragment>
reflectedLight.directSpecular = min(reflectedLight.directSpecular, mix(vec3(.12, .15, .15), vec3(.34, .42, .42), hallWet));
#ifdef USE_FOG
{ float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); reflectedLight.indirectSpecular += fogColor * graze * mix(.7, 3.2, hallWet); }
#endif`]]
// The columns behind the auctioneer, picked out down one side by cold light from somewhere above them.
const hallFar: Edit[] = plainly("", [[GLOW, /* glsl */ `#include <emissivemap_fragment>
{ vec3 n = normalize(normal * mat3(viewMatrix)); float side = pow(max(dot(n, normalize(vec3(.80, .22, .42))), 0.0), 1.7); totalEmissiveRadiance = diffuseColor.rgb * vec3(.68, 1.0, 1.04) * (.012 + .30 * side) * smoothstep(-.5, 3.5, fairAt.y); }`]])
// White marble that has stood in the dark for an age. Broad grey veins go through the small ones, each stretch of it lies its
// own way in the block, damp has run black from the ledges, and the light never flashes off it.
const agedMarble = (is: "wall" | "stone" | "floor"): Edit[] => [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec3 face = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); float lying = step(.62, abs(face.y));
 vec2 q = ${is === "floor" ? "fairAt.xz" : "lying > .5 ? fairAt.xz : vec2(fairAt.x + fairAt.z * .83, fairAt.y)"}; vec3 c = diffuseColor.rgb;
 c *= mix(vec3(.86, .89, .91), vec3(1.10, 1.09, 1.06), smoothstep(.36, .62, texture2D(tCloth, q * .047 + .3).r));
 ${is === "wall" ? `// In walls the veins are faint, so the shape of the stone is seen before its colours.
 c *= pow(max(dot(texture2D(map, vMapUv).rgb, vec3(.333)), .05) / .6, -.45);
 // Water has run down from every ledge, and thins as it goes.
 float last = fairAt.z < -28.9 ? 3.36 : fairAt.y > 1.6 ? 7.36 : 1.56, down = last - fairAt.y;
 float run = texture2D(tCloth, q * vec2(.173, .021) + .2).r * .5 + texture2D(tCloth, vec2(q.x * .71 + .06 * texture2D(tCloth, q * .11).g, q.y * .063 + .4)).r * .3 + texture2D(tCloth, q * vec2(2.3, .12) + .7).r * .2, reach = .8 + 5.0 * texture2D(tCloth, vec2(q.x * .43, .2)).r;
 float dark = (1.0 - lying) * smoothstep(.53, .38, run) * (.10 + .62 * smoothstep(.0, .22, down) * smoothstep(reach, reach * .2, down));
 c *= mix(vec3(1.05), vec3(.46, .54, .57), dark); roughnessFactor = mix(roughnessFactor, .85, dark);` : is === "floor" ? `// Trodden bright down the middle, and grey with dust toward the walls and in the low places.
 float tread = smoothstep(4.2, 1.2, abs(fairAt.x)), dust = smoothstep(.62, .38, texture2D(tCloth, q * .13 + .7).r * .5 + texture2D(tCloth, q * .61).r * .3 + texture2D(tCloth, q * 2.7).r * .2);
 c *= .93 + .14 * smoothstep(.3, .7, texture2D(tCloth, q * 7.3).r); c *= mix(.94, 1.12, tread) * mix(1.0, .74, dust * (1.0 - .55 * tread)); roughnessFactor = mix(mix(.52, .22 + .3 * texture2D(tCloth, q * 1.9 + .2).r, tread), .8, dust * (1.0 - .5 * tread));` : ""}
 diffuseColor.rgb = c; }`],
  [AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.34, .38, .40));"],
]
// Thin stone with the day behind it. It shows its own colours by that light, and next to nothing by the light of the room.
const litPane: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, "#include <roughnessmap_fragment>\ndiffuseColor.rgb *= .35;"],
  [GLOW, "#include <emissivemap_fragment>\ntotalEmissiveRadiance = max(vec3(0.0), mix(vec3(dot(totalEmissiveRadiance, vec3(.33))), totalEmissiveRadiance, 1.2)) * 2.3;\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif"],
]
// Leaf laid thin on plaster, and silver in a cut: where it is worn or in shade its shine goes too.
const templeLeaf: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [GLOW, "#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb * vColor.rgb;\n#endif"],
]
// Signs cut in stone, from a picture of how much of each spot is silver (red), how much is cut at all (green) and how bright the
// cut is there (blue), the last two already weighed by the cut. So each spot far off is the true average of what is in it.
const templeRune: Edit[] = [
  [COMMON, `${PARS}\nfloat cutSilver = 0.0;`],
  [MAP, /* glsl */ `${WORLD}
{ vec3 cut = texture2D(map, vMapUv).rgb; float whole = max(cut.g, .001); cutSilver = min(1.0, cut.r / whole);
 diffuseColor = vec4(mix(vec3(.80, .84, .88), diffuseColor.rgb, cutSilver) * min(1.2, cut.b / whole), min(1.0, cut.g)); }`],
  [GLOW, "totalEmissiveRadiance *= vec3(.84, .93, 1.0) * cutSilver;\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb * vColor.rgb;\n#endif"],
]
// A way out where the mist does not hang, so it stays dark however far off it is.
const darkWay: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  ["#include <dithering_fragment>", "gl_FragColor.rgb *= .4;\n#include <dithering_fragment>"],
]
// The same stone carved into trunks, leaves and plaits, sooty in stretches.
const carvedMarble: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, "#include <roughnessmap_fragment>\n{ float soot = smoothstep(.46, .62, texture2D(tCloth, vec2(fairAt.x + fairAt.z * .83, fairAt.y * .3) * .43).r); diffuseColor.rgb *= mix(vec3(1.06), vec3(.74, .79, .81), soot); }"],
  [AFTER, "#include <aomap_fragment>\n// Full sun on white stone comes up to white and goes no further. Up a trunk of the left row it thins out before it is cut off.\nvec3 lit = reflectedLight.directDiffuse; float most = max(lit.r, max(lit.g, lit.b)), high = smoothstep(.45, 2.5, fairAt.y) * (1.0 - smoothstep(4.3, 5.2, fairAt.y)) * step(fairAt.x, -3.4), low = mix(.16, .032, high), over = max(0.0, most - low);\nreflectedLight.directDiffuse = lit * (min(most, low) + over * (1.0 - high) / (1.0 + .8 * over)) / max(most, .0001); reflectedLight.directSpecular *= 1.0 - .9 * high;\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.22, .25, .26));"],
]
// A harbour by day: blue-green under the sky, with the gilded ship thrown back in it in broken gold bars, wherever the eye
// stands.
const harbour: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [GLOW, /* glsl */ `#include <emissivemap_fragment>
#define CHOP(q) (sNoise((q) * vec2(.42, .55) + vec2(uTime * .02, -uTime * .05)).r * .8 + sNoise((q) * vec2(1.9, 2.3) + vec2(-uTime * .06, -uTime * .12)).r * .34 * small)
float shipGold = 0.0;
{ vec2 p = vNWorld.xz; vec3 ray = vNWorld - cameraPosition; float away = length(ray);
 float e = .03 + away * .0022, calm = 1.0 - .8 * smoothstep(18.0, 110.0, away), small = 1.0 - smoothstep(16.0, 50.0, away), lane = sNoise(p * vec2(.021, .009)).r;
 float h0 = CHOP(p); vec2 g = vec2(CHOP(p + vec2(e, 0.0)) - h0, CHOP(p + vec2(0.0, e)) - h0) / e * .042 * calm * mix(.45, 1.3, lane);
 vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz); up = normalize(vec3(up.x * .4 - g.x, 1.0, up.z * .4 - g.y));
 normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
 diffuseColor.rgb *= mix(.6, 1.25, lane);
 vec2 off = p - cameraPosition.xz, ship = vec2(16.0, -15.6) - cameraPosition.xz; float reach = max(1.0, length(ship)); vec2 way = ship / reach;
 float on = dot(off, way), side = off.x * way.y - off.y * way.x, wide = 2.4 + max(0.0, on) * .055;
 vec2 bent = vec2(side, on) + 1.6 * (sNoise(p * .05).rg - .5);
 // Bars where the chop tilts to the light, broken again by finer ones. They run together with distance.
 float mess = sNoise(bent * vec2(.14, 1.15) + vec2(0.0, -uTime * .06)).r * .46 + sNoise(bent * vec2(.39, 3.1) + vec2(uTime * .03, -uTime * .1)).g * .32 + sNoise(bent * vec2(1.1, 6.6)).r * .22;
 float bar = mix(smoothstep(.43, .58, mess), .40, smoothstep(35.0, 90.0, away));
 shipGold = exp(-side * side / (2.0 * wide * wide)) * (.14 + .86 * bar) * smoothstep(2.0, 9.0, on) * (1.0 - smoothstep(reach - 6.0, reach + 14.0, on));
 totalEmissiveRadiance += vec3(1.28, .64, .15) * shipGold; }`],
  [AFTER, `#include <aomap_fragment>\nreflectedLight.indirectSpecular *= mix(vec3(.34, .52, .58), vec3(.85, .66, .40), shipGold);`],
]
// Carved timber whose leaf is wearing off: gold where hands and weather have spared it, brown wood in the hollows.
const wornLeaf = (glow: number): Edit[] => [
  [COMMON, PARS],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>
float leafed = smoothstep(.07, .20, fluma(diffuseColor.rgb));
{ vec2 q = vec2(fairAt.x * .8 + fairAt.z, fairAt.y);
 float kept = smoothstep(.40, .62, texture2D(tCloth, q * .19).r * .55 + texture2D(tCloth, q.yx * .83).g * .30 + texture2D(tStain, q * .31).r * .15);
 vec3 wood = vec3(.052, .029, .014) * (.6 + .8 * texture2D(tCloth, q * 1.7).r); float l = fluma(diffuseColor.rgb);
 diffuseColor.rgb = mix(wood, l * mix(vec3(.62, .35, .14), vec3(2.35, 1.40, .36), kept), leafed) * ${glow < 1 ? ".42" : "1.0"}; }`],
  [GLOW, /* glsl */ `#include <emissivemap_fragment>
{ vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz), back = reflect(normalize(fairAt - cameraPosition), up);
 float open = smoothstep(-.25, .85, back.y), sun = pow(max(0.0, dot(back, normalize(uFairSun))), 9.0);
 totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vec3(1.0, .86, .42) * leafed * (.62 * open + 1.1 * sun) * ${glow.toFixed(2)};
 diffuseColor.rgb *= mix(.55, 1.0, smoothstep(-.5, .45, up.y + .35)); }`],
  ...(glow < 1 ? [[AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.42, .27, .09));"] as Edit] : []),
]
// Boards washed by the river: water lies on them in pools and along the grain. The low sun runs down the wet in long gold
// streaks, and what is out of the sun is nearly black, with a little of the sky in it.
const dockWet: Edit[] = [
  [COMMON, `${PARS}\nfloat wetted = 0.0, pooled = 0.0, lot = 0.0;`],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>
{ vec2 g = fairAt.xz; float l = fluma(diffuseColor.rgb);
 // Each run of boards has weathered its own way, and rain stands in the low places across them.
 lot = fhash(vec2(floor((g.y - .86) / .305), 3.0));
 wetted = smoothstep(.40, .56, texture2D(tCloth, vec2(g.x * .13 + lot * 7.0, g.y * .9)).r * .6 + texture2D(tCloth, g * vec2(.52, 3.3)).r * .4 + (lot - .5) * .12);
 pooled = .82 * smoothstep(.560, .680, texture2D(tCloth, g * vec2(.075, .62) + .7).r * .58 + texture2D(tCloth, g * vec2(.33, 2.6) + .2).r * .24 + texture2D(tCloth, g * vec2(1.1, 17.0)).r * .18);
 float grain = texture2D(tCloth, g * vec2(1.1, 17.0)).r;
 vec3 dry = l * mix(vec3(1.02, .62, .29), vec3(1.10, .80, .48), lot);
 diffuseColor.rgb = mix(dry, l * vec3(.42, .31, .23), wetted) * (.62 + .78 * grain) * mix(1.0, .38, pooled); }`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.82, .44, wetted), .16, pooled);"],
  [AFTER, /* glsl */ `#include <aomap_fragment>
{ vec2 g = fairAt.xz; vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz); up = normalize(mix(up, vec3(0.0, 1.0, 0.0), max(.25 + .40 * wetted, .92 * pooled)));
 vec3 back = reflect(normalize(fairAt - cameraPosition), up), sun = normalize(uFairSun);
 float open = clamp(fluma(reflectedLight.directDiffuse) / max(fluma(diffuseColor.rgb) * .8, .001), 0.0, 1.0);
 float toward = pow(max(0.0, dot(normalize(back.xz + 1e-4), normalize(sun.xz))), 3.0), low = smoothstep(.85, .06, back.y);
 float run = texture2D(tCloth, g * vec2(.47, 9.7)).r * .42 + texture2D(tCloth, g * vec2(1.3, 27.0) + .4).r * .34 + texture2D(tCloth, vec2(g.x * .19 + lot * 5.0, g.y * 2.3)).r * .24;
 float streak = mix(smoothstep(.43, .66, run) * mix(.30, 1.0, lot), .30, smoothstep(9.0, 26.0, fairFar)); streak = mix(streak, .85, pooled);
 reflectedLight.directSpecular = min(reflectedLight.directSpecular * vec3(1.0, .60, .22), vec3(.30, .16, .05)) + vec3(.74, .315, .040) * open * toward * (.30 + .70 * low) * streak * mix(.40, 1.0, wetted);
 reflectedLight.indirectSpecular += mix(vec3(.034, .056, .078), vec3(.13, .17, .20), pooled) * (1.0 - .9 * open) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * (.3 + .7 * wetted) * (.4 + .6 * run); }`],
]
const dockPaint = (cold: boolean): Edit[] => [
  [COMMON, `${PARS}\nfloat bareWood = 0.0;`],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>
{ vec2 g = fairAt.xz; vec3 m = diffuseColor.rgb; float l = clamp(fluma(m), 0.0, .5);
 float raw = smoothstep(-.012, .045, m.r - m.b);
 float patches = textureLod(tCloth, g * vec2(.13, .31) + .37, 3.0).r * .50 + textureLod(tCloth, g * vec2(.41, 1.35), 2.0).r * .32 + texture2D(tCloth, g * vec2(1.3, 5.1)).r * .18;
 bareWood = max(raw, smoothstep(.505, .565, patches - (l - .15) * .22));
 float scuff = texture2D(tStain, g / .83).g, chalk = smoothstep(.60, .86, scuff + (textureLod(tCloth, g / 2.7, 3.0).g - .43));
 vec3 paint = mix(vec3(.135, .250, .232), vec3(.330, .455, .425), chalk) * (.34 + 4.1 * l);
 vec3 wood = mix(vec3(.400, .168, .052), vec3(.235, .165, .110), smoothstep(.45, .62, texture2D(tCloth, g * vec2(.6, 2.9) + .2).r)) * (.30 + 4.3 * l);
 vec3 col = mix(paint, wood, bareWood);
 // Paint lifts at the edge of a worn place, and dirt lies under the lip.
 float lip = bareWood * (1.0 - bareWood) * 4.0; col *= 1.0 - .42 * lip * (1.0 - raw);
 diffuseColor.rgb = col${cold ? " * mix(1.12, .07, smoothstep(1.9, 4.3, distance(g, vec2(18.4, -6.7)))) * mix(.12, 1.0, smoothstep(1.37, 1.47, distance(g, vec2(18.5, -7.4)))) * mix(.34, 1.0, smoothstep(1.50, 2.25, distance(g, vec2(18.5, -7.4)) + (texture2D(tCloth, g * 1.3).r - .48) * 1.6))" : " * .62"}; }`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(.42, .78, bareWood);"],
  [GLOW, "#include <emissivemap_fragment>\ndiffuseColor.rgb *= mix(.16, 1.0, smoothstep(.45, .85, abs((vec4(normal, 0.0) * viewMatrix).y)));"],
  ...(cold
    ? [[AFTER, /* glsl */ `#include <aomap_fragment>
{ vec2 g = fairAt.xz; vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz), back = reflect(normalize(fairAt - cameraPosition), up);
 float pool = smoothstep(1.38, 1.6, distance(g, vec2(18.5, -7.4))) * (1.0 - smoothstep(1.2, 4.8, distance(g, vec2(18.7, -6.4)))), cloud = .82 + .36 * textureLod(tCloth, g / 3.7 + .3, 3.0).r;
 reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.95, 1.42, 1.38) * pool * cloud;
 float gleam = pow(max(0.0, dot(back, normalize(vec3(.12, .74, .60)))), 9.0);
 reflectedLight.directDiffuse *= .30; reflectedLight.directSpecular *= .4;
 reflectedLight.indirectSpecular += vec3(.70, 1.02, 1.0) * gleam * pool * (1.0 - .75 * bareWood) * smoothstep(.30, .62, texture2D(tCloth, g * vec2(.5, 2.1)).r); }`] as Edit]
    : []),
]
// Plate iron painted once, long ago: grey-green, pitted black, and rusting through in scabs.
// Flags on a working quay: worn pale where they are walked, dark and shining where the river and the buckets have wet them.
const dockFlags: Edit[] = [
  [COMMON, `${PARS}\nfloat damp = 0.0;`],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>
{ vec2 q = fairAt.xz; float worn = texture2D(tStain, q * .43).r, soil = texture2D(tCloth, q * .11 + .3).r;
 damp = smoothstep(.505, .60, texture2D(tCloth, q * .23).r * .6 + texture2D(tCloth, q.yx * .87 + .3).r * .4);
 diffuseColor.rgb *= mix(.84, 1.16, smoothstep(.62, .92, worn)) * mix(1.10, .86, smoothstep(.40, .62, soil)) * mix(vec3(1.0), vec3(.60, .59, .60), damp); }`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .24, damp * .85);"],
]
const dockPlate: Edit[] = [
  [COMMON, `${PARS}\nfloat rusted = 0.0;`],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>
{ vec2 q = fairAt.xz + fairAt.y * vec2(.73, .41); float a = texture2D(tStain, q / .71).g, b = texture2D(tStain, q.yx / .23 + .3).b, c = textureLod(tCloth, q / 1.3, 3.0).r, d = texture2D(tCloth, q / .12).r;
 float worked = max(smoothstep(.07, .15, fairAt.y), smoothstep(.0, -.10, fairAt.y));
 rusted = smoothstep(.02, .15, (.72 - a) * .8 + (.61 - b) * .7 + (c - .48) * .75 - .27 + .17 * worked);
 float pit = smoothstep(.66, .80, d) * .8, scrape = smoothstep(.76, .84, texture2D(tCloth, q * vec2(1.9, 9.0)).r) * (1.0 - rusted);
 vec3 old = mix(vec3(.190, .290, .275), vec3(.460, .600, .565), smoothstep(.45, .75, b)), rust = mix(vec3(.105, .040, .016), vec3(.250, .098, .032), smoothstep(.50, .80, b));
 diffuseColor.rgb = mix(old, rust, rusted) * (1.0 - .8 * pit) + vec3(.16, .18, .175) * scrape; }`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(.40, .88, rusted);"],
]
// The same stone in a square the sun gets into: warm and pale, stained under its ledges, never wet.
// `hued` gives each stone of a paving its own cast, told from the colours it was laid in: rose, tan or grey.
const sunned = (flat: boolean, hued = false): Edit[] => [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ float l = fluma(diffuseColor.rgb); vec3 c = mix(l * vec3(1.07, .99, .86), diffuseColor.rgb, ${flat ? ".60" : ".42"}) * pow(max(l, .004) / .30, ${flat ? "-.18" : "-.30"}) * ${flat ? "1.10" : "1.10"};
 vec2 q = ${flat ? "fairAt.xz" : "vec2(fairAt.x + fairAt.z * .83, fairAt.y)"};
 float run = texture2D(tCloth, q * ${flat ? "vec2(.23, .19)" : "vec2(.31, .034)"}).r * .6 + texture2D(tCloth, q * ${flat ? "vec2(.71, .83)" : "vec2(1.27, .10)"} + .4).r * .4;
 float soot = texture2D(tCloth, q.yx * .083 + .2).r, worn = texture2D(tStain, q * .53).r;
 c *= mix(1.10, .66, smoothstep(.58, .34, run * .55 + soot * .45)) * mix(.80, 1.10, smoothstep(.62, .92, worn));
 ${hued ? `float hueId = fhash(vec2(floor(vColor.r / max(vColor.b, .001) * 60.0 + .5), 3.7));
 c = mix(c, fluma(c) * vec3(1.24, 1.02, .76), .55) * (hueId < .22 ? vec3(1.10, .93, .86) : hueId < .42 ? vec3(1.06, .99, .83) : hueId < .66 ? vec3(.95, .985, 1.05) : vec3(1.04, 1.02, .95)) * mix(.80, 1.12, fhash(vec2(hueId, 9.0)));
 // Its face has come away in flakes.
 float flake = texture2D(tCloth, q * 1.07 + hueId * 5.0, 1.0).g; c *= mix(.86, 1.05, smoothstep(.44, .50, flake));
 // Fine cracks, each running where the frost took it.
 float split = abs(texture2D(tCloth, q * .61 + .13, 1.6).g - .47) / max(fwidth(texture2D(tCloth, q * .61 + .13, 1.6).g), .0022);
 c *= 1.0 - .26 * smoothstep(1.5, .3, split) * smoothstep(.46, .56, texture2D(tCloth, q * .37 + .5).b) * (1.0 - smoothstep(5.0, 13.0, fairFar));` : ""}
 diffuseColor.rgb = min(c, vec3(.86)); }`],
]
// Roughens a surface by a height in metres, for one with no relief map of its own.
const DENTED = /* glsl */ `
vec3 dented(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b)); }
`
// Stone that has stood out in every weather: grey under the brown, pitted, cracked, and dirty wherever rain cannot reach.
// `carved` is worked fine, so it only streaks and browns.
const oldStone = (carved = false, hue = "vec3(.98, .82, .635)", streak = ".70"): Edit[] => [
  [COMMON, `${PARS}${DENTED}\nfloat stoneH = 0.0;`],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec3 lie = abs(normalize(cross(dFdx(fairAt), dFdy(fairAt)))); vec2 q = lie.y > .62 ? fairAt.xz : lie.x > lie.z ? fairAt.zy : fairAt.xy;
${carved ? ` float l = fluma(diffuseColor.rgb); vec3 c = mix(l * ${hue}, diffuseColor.rgb * .84, .2) * pow(max(l, .004) / .2, -.06);
 float run = texture2D(tCloth, q * vec2(2.3, .41)).r * .6 + texture2D(tCloth, q.yx * vec2(3.1, .53) + .3).r * .4, grain = texture2D(tStain, q * 1.3).g;
 c *= mix(${streak}, 1.10, smoothstep(.34, .60, run)) * mix(.90, 1.06, grain) * mix(.93, 1.07, texture2D(tCloth, q * 7.3).b);
 stoneH = .0016 * run;
 diffuseColor.rgb = min(c, vec3(.60)); }` : ` float l = fluma(diffuseColor.rgb); vec3 c = mix(l * vec3(1.06, .98, .84), diffuseColor.rgb, .30) * pow(max(l, .004) / .26, .16);
 float soil = texture2D(tCloth, q * .61).r * .65 + texture2D(tCloth, q.yx * 2.1 + .3).r * .35, pit = texture2D(tStain, q * 1.7).g, grit = texture2D(tCloth, q * 6.1).b;
 c *= mix(vec3(1.0), vec3(.62, .54, .43), smoothstep(.45, .60, soil) * .75);
 c *= mix(.86, 1.06, smoothstep(.26, .62, pit)) * mix(.88, 1.10, grit);
 float crack = smoothstep(.012, .0, abs(texture2D(tCloth, q * .43 + .2, 2.5).g - .47)) * smoothstep(.44, .56, texture2D(tCloth, q * .81).b);
 c *= 1.0 - .38 * crack;
 stoneH = .005 * texture2D(tCloth, q * 3.1, 1.0).r + .0010 * pit + .0004 * grit - .002 * crack;
 diffuseColor.rgb = min(c, vec3(.60)); }`}`],
  [NORMAL, "#include <normal_fragment_maps>\nnormal = dented(normal, stoneH * (1.0 - smoothstep(9.0, 17.0, fairFar)));"],
]
// Black wool with a band of gold work above its hem: two cords, and between them a stem that waves along with a scroll in
// every bend of it. Its map is laid in metres, along the hem and up from it.
const pallWool: Edit[] = [
  [COMMON, /* glsl */ `${PARS}${DENTED}
uniform sampler2D tLinen; float woolH = 0.0, goldOn = 0.0;
float petal(vec2 p, vec2 at, float turn, vec2 k){ p -= at; p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p; return (length(p / k) - 1.0) * k.y; }
float goldwork(vec2 p){
 const float P = .096; float s = mod(floor(p.x / P), 2.0) * 2.0 - 1.0; float y = p.y - .080; vec2 q = vec2((fract(p.x / P) - .5) * P, y * s);
 float d = min(abs(abs(y) - .0520) - .0044, abs(abs(y) - .0425) - .0011);
 vec2 c = q - vec2(.0, -.004); float R = length(c), a = atan(c.y, c.x);
 float turn = abs(fract(R / .0132 - a / 6.28318) - .5) * .0132 - .0023 - .02 * R;
 d = min(d, max(turn, R - .0255));
 float bend = cos(3.14159 * q.x / P); d = min(d, abs(q.y - .0345 * bend) * .72 - .0027);
 for (float e = -1.0; e < 2.0; e += 2.0) {
  d = min(d, petal(q, vec2(e * .0325, -.0225), e * .75, vec2(.0135, .0058)));
  d = min(d, petal(q, vec2(e * .0375, -.0065), e * -.25, vec2(.0105, .0048)));
  d = min(d, petal(q, vec2(e * .0165, -.0325), e * .25, vec2(.0090, .0042)));
 }
 return min(d, length(q - vec2(.0, -.0355)) - .0032);
}`],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `{
 vec2 m = vMapUv; vec3 thread = texture2D(tLinen, m / .30).rgb, slub = texture2D(tLinen, m.yx / .83 + .37).rgb, big = texture2D(tCrumple, m / 1.25).rgb, less = texture2D(tCrumple, m.yx / .52 + .37).rgb;
 float close1 = 1.0 - smoothstep(7.0, 18.0, fairFar);
 float crest = pow(max(vColor.r, .01), 1.5); vec3 c = vec3(.0186, .0178, .0172) * crest * (.40 + 1.20 * mix(.5, thread.b * .5 + slub.b * .5, max(close1, .3)));
 // Lint and dust on the crowns of the folds.
 c += vec3(.0050, .0044, .0038) * smoothstep(.48, .66, texture2D(tCloth, m * 1.3).r) * .45 * crest; c *= .93 + .14 * big.b;
 woolH = .004 * big.b + .002 * less.b + .0016 * thread.b * close1;
 // The gold is laid a little under the size it is drawn, so it reads as needlework.
 m *= 1.34;
 if (m.y < .16) {
  float aa = max(fwidth(m.x), fwidth(m.y)), d = goldwork(m);
  float on = mix(smoothstep(aa * .75, -aa * .75, d), .62 * step(abs(m.y - .08), .058), smoothstep(.0045, .0100, aa));
  float shade1 = smoothstep(.006, .0, d) * (1.0 - on), twill = .5 + .5 * sin((m.x + m.y * 1.7) * 1900.0) * (1.0 - smoothstep(.0012, .003, aa));
  float worn = smoothstep(.34, .52, texture2D(tCloth, m * 2.3 + .4).r * .6 + texture2D(tCloth, m.yx * 9.0).g * .4);
  vec3 gold = mix(vec3(.066, .038, .010), vec3(.43, .285, .100), clamp(.22 + .55 * worn + .30 * twill + 60.0 * -d, 0.0, 1.0)) * (.45 + .62 * vColor.r);
  c = mix(mix(c, vec3(.040, .024, .009), step(abs(m.y - .08), .050)) * (1.0 - .5 * shade1), gold, on * .97); goldOn = on; woolH += .0016 * smoothstep(.0012, -.0030, d);
 }
 diffuseColor.rgb = c * uTone; }`],
  [ROUGH, "#include <roughnessmap_fragment>\nroughnessFactor = mix(.96, .60, goldOn);"],
  // Wool drinks the light that would shine off a harder thing.
  [AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular *= mix(.22, 1.0, goldOn); reflectedLight.indirectSpecular *= mix(.22, 1.0, goldOn);"],
  [NORMAL, "#include <normal_fragment_maps>\nnormal = dented(normal, woolH * (1.0 - smoothstep(12.0, 26.0, fairFar)));"],
]
// Brass worked into a cord of beads, its map in metres along it.
const beaded: Edit[] = [
  [COMMON, `${PARS}${DENTED}\nfloat beadH = 0.0;`],
  [MAP, WORLD],
  [COLOUR, /* glsl */ `{ float aa = fwidth(vMapUv.y), b = mix(abs(sin((vMapUv.y / .0165 + vMapUv.x / .055) * 3.14159)), .62, smoothstep(.005, .012, aa)); float worn = texture2D(tCloth, fairAt.xz * 3.1 + fairAt.y * 2.3).r;
 diffuseColor.rgb = mix(vec3(.030, .017, .006), mix(vec3(.30, .185, .060), vec3(.56, .39, .150), smoothstep(.40, .62, worn)), smoothstep(.10, .85, b)) * vColor.rgb; beadH = .0035 * b; }`],
  [NORMAL, "#include <normal_fragment_maps>\nnormal = dented(normal, beadH);"],
]
// Bars a hundred years old: grey brown iron under the hammer marks, and rust only where water sits.
const oldBars: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec3 lie = abs(normalize(cross(dFdx(fairAt), dFdy(fairAt)))); vec2 q = lie.y > .62 ? fairAt.xz : lie.x > lie.z ? fairAt.zy : fairAt.xy;
 float l = fluma(diffuseColor.rgb), wet = texture2D(tCloth, q * 1.7 + .2).r * .6 + texture2D(tCloth, q.yx * 5.3).r * .4, dull = texture2D(tStain, q * 2.3).g;
 float rust = smoothstep(.53, .64, wet);
 diffuseColor.rgb = mix(l * vec3(.80, .83, .90), l * vec3(1.15, .74, .48), rust * .17) * mix(.84, 1.06, dull);
 roughnessFactor = clamp(roughnessFactor * mix(.85, 1.35, dull) + rust * .25, .24, .95); }`],
  // The lamp hangs a foot away, and must not burn a bar white.
  [AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.52, .37, .21)); reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(.46, .32, .18));"],
]
// Old brass: a dull green gold with black in its corners, and none of the copper the lamp finds in it.
const oldGold: Edit[] = [
  [COMMON, PARS],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec3 lie = abs(normalize(cross(dFdx(fairAt), dFdy(fairAt)))); vec2 q = lie.y > .62 ? fairAt.xz : lie.x > lie.z ? fairAt.zy : fairAt.xy;
 float l = fluma(diffuseColor.rgb), dull = texture2D(tStain, q * 3.1).g * .6 + texture2D(tCloth, q * 9.0).r * .4;
 diffuseColor.rgb = l * vec3(.80, .57, .25) * mix(.66, 1.02, smoothstep(.3, .62, dull)); roughnessFactor = clamp(roughnessFactor * mix(1.4, .85, dull), .2, .9); }`],
]
// Wet flags: what shines in them is the lamp, and no edge of one burns white.
const cellFlags: Edit[] = [[COMMON, PARS], [MAP, `${WORLD}\n#include <map_fragment>`], [AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular * vec3(1.0, .92, .84), vec3(.92, .68, .44)); reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(.16, .15, .15));"]]
// Black mud and grit, trodden into the joints and never dry.
const mud: Edit[] = [
  [COMMON, `${PARS}${DENTED}\nfloat mudH = 0.0;`],
  [MAP, `${WORLD}\n#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec2 q = fairAt.xz; float a = texture2D(tCloth, q * 12.3).r, b = texture2D(tStain, q.yx * 27.0).g, d = texture2D(tCloth, q * 37.0 + .4).b;
 float stones = smoothstep(.45, .60, a * .3 + b * .35 + d * .35);
 diffuseColor.rgb *= mix(.55, 1.5, stones); mudH = .008 * stones + .003 * d; roughnessFactor = mix(.8, .4, stones); }`],
  [AFTER, "#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular * vec3(1.0, .82, .60), vec3(.34, .24, .13));"],
  [NORMAL, "#include <normal_fragment_maps>\nnormal = dented(normal, mudH * (1.0 - smoothstep(4.0, 9.0, fairFar)));"],
]
// The city's colours in navy wool, the gold on it worked in thread.
const colours: Edit[] = [
  [COMMON, `${PARS}\nuniform sampler2D tLinen;`],
  [MAP, /* glsl */ `${WORLD}
#include <map_fragment>`],
  [ROUGH, /* glsl */ `#include <roughnessmap_fragment>
{ vec3 c = diffuseColor.rgb; vec2 q = fairAt.xy; float gold = smoothstep(1.3, 2.2, c.r / max(c.b, .001));
 // Plain weave: a thread over, a thread under, and no two spun alike.
 vec2 g = q * 270.0, at = floor(g), f = fract(g); float fine = 1.0 - smoothstep(.45, 1.1, max(fwidth(g.x), fwidth(g.y)));
 float over = mod(at.x + at.y, 2.0), lay = mix(sin(f.x * 3.1416) * (.55 + .45 * sin(f.y * 3.1416)), sin(f.y * 3.1416) * (.55 + .45 * sin(f.x * 3.1416)), over);
 float spun = over > .5 ? fhash(vec2(at.y, 3.1)) * .65 + fhash(vec2(at.y, floor(at.x / 9.0))) * .35 : fhash(vec2(at.x, 7.7)) * .65 + fhash(vec2(at.x, floor(at.y / 9.0))) * .35;
 float slub = texture2D(tLinen, q / .31).b * .6 + texture2D(tLinen, q.yx / .47 + .4).b * .4;
 float weave = mix(.62, lay, fine), thread = mix(.5, spun, fine);
 vec3 wool = (c * vec3(.63, .69, .69) + mix(vec3(.0034, .0056, .0080), vec3(.0105, .0102, .0096), thread * thread)) * (.22 + 1.05 * weave) * (.78 + .22 * thread + .35 * slub);
 // Its gold is a flat plait, each strand over one and under the next, rubbed bright along its back.
 vec2 k = vec2(q.x + q.y, q.x - q.y) * 165.0; float strand = mod(floor(k.x) + floor(k.y), 2.0) > .5 ? sin(fract(k.x) * 3.1416) : sin(fract(k.y) * 3.1416), braid = mix(.55, strand * strand, 1.0 - smoothstep(.5, 1.2, max(fwidth(k.x), fwidth(k.y))));
 vec3 cord = fluma(c) * vec3(.62, .42, .15) * (.16 + 1.25 * braid + .5 * braid * braid) * (.6 + .7 * slub);
 float whole = 1.0;
 #ifdef USE_ALPHAMAP
 // Threads hang loose and pale round every tear, some drawn far and most hardly at all.
 float drawnX = .0003 + .0040 * pow(fhash(vec2(at.y, 5.3)), 5.0) * smoothstep(.4, .6, texture2D(tCloth, q * 3.1).r + .1), drawnY = .0002 + .0030 * pow(fhash(vec2(at.x, 9.1)), 5.0) * smoothstep(.4, .6, texture2D(tCloth, q * 3.7).g + .1);
 whole = min(min(texture2D(alphaMap, vAlphaMapUv + vec2(drawnX, 0.0)).g, texture2D(alphaMap, vAlphaMapUv - vec2(drawnX, 0.0)).g), min(texture2D(alphaMap, vAlphaMapUv + vec2(0.0, drawnY)).g, texture2D(alphaMap, vAlphaMapUv - vec2(0.0, drawnY)).g));
 #endif
 diffuseColor.rgb = mix(mix(wool, cord, gold) * mix(.78, 1.08, texture2D(tCloth, q * 1.3).r + .3), vec3(.060, .050, .040) * (.25 + 1.1 * weave), (1.0 - smoothstep(.35, .75, whole)) * .8); }`],
]
// Flags the rain has just left: each keeps its own grey, and the light behind them runs along their backs.
const wetFlags: Edit[] = [...weathered(true), [AFTER, /* glsl */ `#include <aomap_fragment>
reflectedLight.directSpecular = min(reflectedLight.directSpecular * 1.8, vec3(1.05, .74, .42));
#ifdef USE_FOG
{ float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); reflectedLight.indirectSpecular += fogColor * graze * .55; }
#endif`]]
// Water a finger deep running down a gutter by night: black, but for the lamps it carries.
const stream: Edit[] = [...weathered(true), [AFTER, /* glsl */ `#include <aomap_fragment>
{ vec3 shone = reflectedLight.directSpecular; reflectedLight.directDiffuse *= vec3(.60, .56, .50); reflectedLight.directSpecular = min(shone, vec3(.45)) * .55 + min(vec3(1.0, .56, .22) * max(shone.r - shone.b, 0.0) * 26.0, vec3(1.0, .56, .22)); }
#ifdef USE_FOG
{ float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * .3 + fogColor * graze * .13; }
#endif`]]
const FINISHES: Record<string, { edits: Edit[]; tone?: number; soft?: boolean }> = {
  quayWater: { edits: [[COMMON, PARS], [MAP, `${WORLD}\n#include <map_fragment>`], river("-.40, -.92")] },
  quayLeaf: { edits: leaf("-.80, .38, .28") },
  dockWater: { edits: harbour },
  dockLeaf: { edits: wornLeaf(1) },
  dockLeafDim: { edits: wornLeaf(0.2) },
  dockWet: { edits: dockWet },
  dockPaint: { edits: dockPaint(false) },
  dockPaintCold: { edits: dockPaint(true) },
  dockPlate: { edits: dockPlate },
  dockFlags: { edits: dockFlags },
  dockSail: { edits: canvas({ sewn: true, through: 1.4, crease: 0.5, dirt: 0.3, bold: true }) },
  laneSetts: { edits: laneSetts, tone: 1 },
  laneLampSetts: { edits: lampSetts, tone: 1 },
  laneShoreSetts: { edits: shoreSetts, tone: 1 },
  squareWall: { edits: sunned(false) },
  squareFlags: { edits: sunned(true) },
  squarePaving: { edits: sunned(true, true) },
  squareOld: { edits: oldStone() },
  squareCarved: { edits: oldStone(true) },
  squarePale: { edits: oldStone(true, "vec3(1.10, .97, .79)", ".84") },
  squareWool: { edits: pallWool },
  cellBars: { edits: oldBars },
  cellGold: { edits: oldGold },
  cellMud: { edits: mud },
  cellWet: { edits: cellFlags },
  cellColours: { edits: colours },
  squareBead: { edits: beaded },
  // Beeswax with a flame over it, lit a little from within.
  squareWax: { edits: plainly("", [[GLOW, "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.30, .20, .08);"]]) },
  squareCloth: { edits: canvas({ through: 0.4, crease: 0.35, dirt: 0.1, bold: true }) },
  squareTimber: { edits: wood([1.9, 0.75], 1.05, 0.1), tone: 1 },
  laneLit: { edits: litGlass },
  mktLit: { edits: dimGlass },
  laneWall: { edits: weathered(false) },
  hallStone: { edits: hallStone },
  hallFlags: { edits: hallFlags },
  templeWall: { edits: agedMarble("wall") },
  templeStone: { edits: agedMarble("stone") },
  templeFloor: { edits: agedMarble("floor") },
  templeCarved: { edits: carvedMarble },
  templePane: { edits: litPane },
  templeGilt: { edits: templeLeaf },
  templeRune: { edits: templeRune, soft: true },
  templeDark: { edits: darkWay },
  hallFar: { edits: hallFar },
  laneRender: { edits: weathered(false, true) },
  laneShoreWall: { edits: shoreWall },
  laneFlags: { edits: weathered(true) },
  laneWetFlags: { edits: wetFlags },
  laneStream: { edits: stream },
  ground: { edits: setts, tone: 1.12 },
  stone: { edits: castle("vec3(.400, .316, .222)", 1.02, 0.12) },
  dark: { edits: castle("vec3(.235, .186, .138)", 1.2, 0.1) },
  trim: { edits: castle("vec3(.480, .392, .285)", 0.8, 0.45) },
  trimB: { edits: castle("vec3(.405, .310, .215)", 0.8, 0.4) },
  stoneRed: { edits: towerBrick },
  carve: { edits: castle("vec3(.490, .400, .295)", 6, 0.8) },
  earth: { edits: field },
  field: { edits: field },
  smoothField: { edits: smoothField },
  fairPlaster: { edits: plaster, tone: 1 },
  // The same wall under a century of smoke.
  laneSootPlaster: { edits: plaster, tone: 0.6 },
  fairTimber: { edits: wood([1.9, 0.75], 1.75, 0.5), tone: 1 },
  door: { edits: wood([0.5, 0.36], 1.25, 0.25, GATE_BOARD), tone: 1 },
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
  const { edits, tone = 1, soft } = FINISHES[as]
  if (soft) Object.assign(material, { transparent: true, depthWrite: false })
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
function skyDome(map: THREE.Texture, gain: number, fog: THREE.Color, tint: string, turn: number, pale: number, white: number, calm: number) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
    uniforms: { tSky: { value: map }, uGain: { value: gain }, uHaze: { value: fog }, uTint: { value: new THREE.Color(tint) }, uPale: { value: pale }, uWhite: { value: white }, uCalm: { value: calm }, uTurn: { value: new THREE.Vector2(Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)) } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }",
    fragmentShader: /* glsl */ `
varying vec3 vDir; uniform sampler2D tSky; uniform float uGain; uniform vec3 uHaze; uniform vec3 uTint; uniform float uPale; uniform float uWhite; uniform float uCalm; uniform vec2 uTurn;
void main(){
 vec3 d = normalize(vDir); d.xz = vec2(d.x * uTurn.x - d.z * uTurn.y, d.x * uTurn.y + d.z * uTurn.x);
 float up = degrees(asin(clamp(d.y, -1.0, 1.0)));
 // The picture is drawn closer toward the middle of each half.
 float round1 = atan(d.x, abs(d.z)) / 1.57079633; round1 = sign(round1) * abs(round1) * (1.5 - .5 * abs(round1));
 vec2 uv = vec2(.5 + .5 * round1, clamp(up / ${SKY_TOP.toFixed(1)}, .003, .997) * .5 + (d.z < 0.0 ? .5 : 0.0));
 vec3 c = textureLod(tSky, uv, 0.0).rgb;
 // The clouds thin out below the picture's top edge. Any left at the edge would run up the sky from it as shafts of light.
 vec3 clear = textureLod(tSky, vec2(.97, fract(uv.y * 2.0) * .5 + .5), 0.0).rgb;
 // 'calm' thins them everywhere.
 c = mix(c, clear, max(uCalm, smoothstep(25.0, 42.0, up)));
 c = mix(c, vec3(.045, .115, .36), smoothstep(41.0, 66.0, up));
 float lit = dot(c, vec3(.2126, .7152, .0722));
 c = mix(c, mix(c, vec3(1.0, .985, .95), smoothstep(.12, .72, lit) * .85) , uWhite * (1.0 - smoothstep(.02, .20, c.b - c.r)));
 c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))) * vec3(1.06, 1.12, 1.14) + .05, uPale) * uTint * uGain;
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

// Finishes a built stage. Resolves to what puts it back.
export async function finishFair(stage: Stage, look: FairFinish) {
  if (look.depthFirst) stage.scene.userData.depthFirst = true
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
  // With no gain the stage keeps the sky it has, for places by night.
  const dome = look.sky.gain ? skyDome(maps.sky, look.sky.gain, fog, look.sky.tint ?? "#ffffff", look.sky.turn ?? 0, look.sky.pale ?? 0, look.sky.white ?? 0, look.sky.calm ?? 0) : null
  if (dome) {
    dome.renderOrder = inner.sky.renderOrder
    // The stage reads its own sky's visibility to light the day, so it stays on and draws nothing.
    inner.sky.geometry.setDrawRange(0, 0)
    stage.scene.add(dome)
  }
  return () => {
    over.abort()
    for (const back of undo) back()
    dome?.removeFromParent()
    dome?.geometry.dispose()
    ;(dome?.material as THREE.Material | undefined)?.dispose()
    inner.sky.geometry.setDrawRange(0, Infinity)
    for (const [, t] of entries) t.dispose()
  }
}
