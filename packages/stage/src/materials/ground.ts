import * as THREE from "three"
import { GROUND_REACH, type GroundEdges } from "../ground-edges"
import type { GroundSpec } from "../spec/set"
import { NOISE_TEX } from "./noise"

// Loose earth over whatever a set paves its ground with. On the ground itself: mud that fills the joints and banks
// against walls, damp and worn patches, and shade where things stand. On what stands there: the splash and shade at its
// foot. It is laid after a material's own relief and wetness, so any material can carry it (stageMaterial applies it
// where `userData.ground` says "floor" or "foot"). Materials (M) takes it away.

export type GroundUniforms = ReturnType<typeof groundUniforms>

export function groundUniforms(spec: GroundSpec, edges: GroundEdges) {
  const map = new THREE.DataTexture(edges.data, edges.width, edges.height, THREE.RGFormat, THREE.UnsignedByteType)
  map.unpackAlignment = 1
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  const [x0, z0, x1, z1] = spec.box
  return {
    tGroundEdge: { value: map },
    uGroundBox: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) },
    // Ground height, mud, damp and contact shade.
    uGround: { value: new THREE.Vector4(spec.level, spec.mud, spec.damp, spec.contact) },
    // How far mud banks out from a wall and how high it splashes up one, in metres.
    uGroundSoil: { value: new THREE.Vector2(spec.reach, spec.splash) },
    uMudDark: { value: new THREE.Color(spec.colors[0]) },
    uMudPale: { value: new THREE.Color(spec.colors[1]) },
    // 1 draws the grit within a mud bank, which the mobile tier leaves out.
    uGroundFine: { value: 1 },
  }
}

const PARS = /* glsl */ `
uniform sampler2D tGroundEdge;
uniform vec4 uGroundBox, uGround;
uniform vec2 uGroundSoil;
uniform vec3 uMudDark, uMudPale;
uniform float uGroundFine;
vec2 groundEdge(vec2 p){ return texture(tGroundEdge, (p - uGroundBox.xy) * uGroundBox.zw).rg * ${GROUND_REACH.toFixed(2)}; }
`

// World place and the true face, whatever relief the material has cut into its normal.
const PLACE = /* glsl */ `
 vec3 gW = cameraPosition + vFogView * mat3(viewMatrix);
 #ifdef FLAT_SHADED
 vec3 gFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
 #else
 vec3 gFace = normalize(vNormal) * faceDirection;
 #endif
 float gUp = (gFace * mat3(viewMatrix)).y;
 float gOver = gW.y - uGround.x;`

const floor = (relief: string) => /* glsl */ `
#ifdef USE_FOG
if (!uBeforeMaterials) {${PLACE}
 float gLevel = (1.0 - smoothstep(.06, .2, abs(gOver))) * smoothstep(.6, .9, gUp);
 if (gLevel > 0.0) {
  vec2 gP = gW.xz;
  float gFoot = max(length(dFdx(gP)), length(dFdy(gP)));
  vec2 gEdge = groundEdge(gP);
  // Broad drifts a few strides across, patches a hand across, and grit.
  vec4 gBig = sNoiseDual(gP * .043);
  vec4 gMid = sNoise(gP * .37 + gBig.rg * .4);
  float gNear = uGroundFine * (1.0 - smoothstep(.008, .04, gFoot));
  float gGrit = gNear > 0.0 ? mix(.5, sNoise(gP * 2.7).r, gNear) : .5;
  // Feet and rain wear the paving pale in one place and leave it dark in another.
  float gWorn = (gBig.r - .5) * 1.15 + (gMid.r - .5) * .55;
  diffuseColor.rgb *= 1.0 + .62 * gWorn * uGround.y;
  roughnessFactor = clamp(roughnessFactor * (1.0 + .5 * (gMid.g - .5)) - .42 * uGround.z * smoothstep(.5, .72, gBig.g), .06, 1.0);
  #ifdef USE_ROUGHNESSMAP
  float gCrown = .55 + 5.0 * (textureLod(roughnessMap, vRoughnessMapUv, 12.0).g - texelRoughness.g);
  #else
  float gCrown = .5;
  #endif
  // Mud lies deepest against a wall, along a ragged line, and in low drifts across the open. It fills the joints
  // first and buries the crown of a stone last.
  float gReach = uGroundSoil.x * mix(.25, 1.45, smoothstep(.3, .7, gBig.r * .55 + gMid.r * .45));
  float gBank = 1.0 - smoothstep(0.0, max(gReach, .02), gEdge.y);
  float gDrift = smoothstep(.52, .76, gBig.b * .3 + gBig.r * .5 + gMid.g * .25);
  float gDeep = uGround.y * (1.35 * gBank + .8 * gDrift + .34) + (gMid.r - .5) * .4 + (gGrit - .5) * .16;
  float gMud = smoothstep(.0, .3, gDeep - .78 * clamp(${relief}, 0.0, 1.0) - .1) * gLevel;
  if (gMud > 0.0) {
   float gWet = uGround.z * smoothstep(.42, .66, gBig.g * .6 + gMid.b * .4);
   vec3 gSoil = mix(uMudDark, uMudPale, clamp(gMid.r * .9 + (gGrit - .5) * .9, 0.0, 1.0)) * (1.0 - .45 * gWet);
   diffuseColor.rgb = mix(diffuseColor.rgb, gSoil, gMud * .93);
   roughnessFactor = mix(roughnessFactor, mix(.96, .34, gWet), gMud);
   // Lumps the size of a boot print, lit from the pale side.
   float gLump = gMid.r * .05 + gGrit * .012;
   vec3 gX = dFdx(-vViewPosition), gY = dFdy(-vViewPosition);
   vec3 gR1 = cross(gY, gFace), gR2 = cross(gFace, gX);
   float gDet = dot(gX, gR1);
   vec3 gSoft = normalize(abs(gDet) * gFace - sign(gDet) * (dFdx(gLump) * gR1 + dFdy(gLump) * gR2) * (1.0 - smoothstep(.03, .15, gFoot)));
   normal = normalize(mix(normal, gSoft, gMud * .9));
   cavityAO = mix(cavityAO, 1.0, gMud);
  }
  // A thing shades the ground it stands on. The light finds less of the last hand's breadth against a wall.
  float gShade = .62 * exp(-gEdge.x / .055) + .34 * exp(-gEdge.y / .3);
  diffuseColor.rgb *= 1.0 - uGround.w * min(gShade, .85) * gLevel;
 }
}
#endif`

const FOOT = /* glsl */ `
#ifdef USE_FOG
if (!uBeforeMaterials) {${PLACE}
 if (gOver > -.05 && gOver < 1.0 && gUp < .7) {
  vec2 gP = vec2(gW.x + gW.z, gW.y);
  float gRag = sNoise(gP * vec2(.21, .1)).r * .6 + sNoise(gP * vec2(1.1, .5)).g * .4;
  float gHigh = uGroundSoil.y * mix(.15, 1.7, smoothstep(.3, .72, gRag));
  float gSoak = 1.0 - smoothstep(gHigh * .3, gHigh + .01, gOver);
  vec3 gSoil = mix(uMudDark, uMudPale, gRag);
  diffuseColor.rgb = mix(diffuseColor.rgb, gSoil, gSoak * .72 * min(1.0, uGround.y * 1.5));
  roughnessFactor = mix(roughnessFactor, .95 - .45 * uGround.z, gSoak * .7);
  diffuseColor.rgb *= 1.0 - uGround.w * .6 * exp(-max(gOver, 0.0) / .07);
 }
}
#endif`

export function patchGround(s: THREE.WebGLProgramParametersWithUniforms, uniforms: GroundUniforms, part: "floor" | "foot") {
  Object.assign(s.uniforms, uniforms)
  const src = s.fragmentShader
  // The material's own height, 1 on the crown of a stone or board and 0 in the joint. A photograph's joints are the
  // rougher parts of its roughness map, measured against the whole map's mean.
  const relief = src.includes("float mH =") ? "mH" : src.includes("float wH =") ? "wH" : "gCrown"
  s.fragmentShader = src
    .replace("#include <common>", `#include <common>\n${src.includes("#define STAGE_NOISE") ? "" : NOISE_TEX}${PARS}`)
    .replace("#include <lights_physical_fragment>", `${part === "floor" ? floor(relief) : FOOT}
#include <lights_physical_fragment>`)
}
