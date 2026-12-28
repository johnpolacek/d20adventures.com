import * as THREE from "three"

// Threads on a figure's cloth. A generated figure's texture has a few pixels to the centimetre, so a coat painted on it
// is smooth as paint up close. This lays a plain weave over the parts painted near one colour: thread by thread, over
// and under, each a little lighter or darker than the next. It is laid on the figure as it was modelled, so it moves
// with the cloth, and it goes once its threads are finer than the pixels.
export interface Weave {
  // The cloth's colour as painted. Only its hue is matched, so folds painted dark in it are cloth too.
  color: string
  // Millimetres from thread to thread.
  thread: number
  // How deep the weave is cut, 0 to 1.
  strength: number
}

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

export function createWeaveUniforms(weave: Weave) {
  const c = new THREE.Color(weave.color)
  return {
    uWeaveHue: { value: new THREE.Vector3(c.r, c.g, c.b).normalize() },
    // Threads to a unit of the model, set by `size` once it is known how big the model was made.
    uWeaveThreads: { value: 0 },
    uWeaveStrength: { value: weave.strength },
  }
}
export type WeaveUniforms = ReturnType<typeof createWeaveUniforms>

// `metres` is how much of the world one unit of the model's own space covers.
export function sizeWeave(uniforms: WeaveUniforms, weave: Weave, metres: number) {
  uniforms.uWeaveThreads.value = (metres * 1000) / weave.thread
}

export function patchWeave(s: Shader, uniforms: WeaveUniforms) {
  Object.assign(s.uniforms, uniforms)
  s.vertexShader = s.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWeaveAt;\nvarying vec3 vWeaveN;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWeaveAt = position;\nvWeaveN = normal;")
  s.fragmentShader = s.fragmentShader
    .replace(
      "#include <common>",
      /* glsl */ `#include <common>
varying vec3 vWeaveAt;
varying vec3 vWeaveN;
uniform vec3 uWeaveHue;
uniform float uWeaveThreads;
uniform float uWeaveStrength;
float weaveHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`
    )
    // After the figure's own relief is in the normal, and before anything is lit by it.
    .replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `{
  // The flat side of the cloth: seen from ahead or from beside, whichever it faces more.
  vec2 wAt = (abs(vWeaveN.x) > abs(vWeaveN.z) ? vWeaveAt.zy : vWeaveAt.xy) * uWeaveThreads;
  vec3 wP = vWeaveAt * uWeaveThreads;
  float wPixel = max(length(dFdx(wP)), length(dFdy(wP)));
  float wCloth = smoothstep(0.93, 0.975, dot(normalize(diffuseColor.rgb + 1e-5), uWeaveHue)) * (1.0 - smoothstep(0.2, 0.5, metalnessFactor)) * uWeaveStrength;
  float wNear = wCloth * (1.0 - smoothstep(0.35, 0.8, wPixel));
  vec2 wCell = floor(wAt);
  vec2 wIn = wAt - wCell - 0.5;
  float wOver = mod(wCell.x + wCell.y, 2.0);
  // Round across a thread, and dipping under the next along it.
  vec2 wSlope = wIn * mix(vec2(0.7, 1.7), vec2(1.7, 0.7), wOver);
  float wHigh = 1.0 - dot(wIn, wSlope);
  float wTone = weaveHash(mix(wCell.y + 311.0, wCell.x, wOver)) - 0.5;
  diffuseColor.rgb *= 1.0 + wNear * ((wHigh - 0.76) * 0.4 + wTone * 0.34);
  // The slope taken from the threads' own directions on screen (as three's bump maps do), which hold still under it.
  vec3 wX = dFdx(vViewPosition), wY = dFdy(vViewPosition);
  vec2 wU = dFdx(wAt), wV = dFdy(wAt);
  vec3 wA = cross(wY, normal), wB = cross(normal, wX);
  vec3 wT = wA * wU.x + wB * wV.x, wS = wA * wU.y + wB * wV.y;
  float wLong = max(dot(wT, wT), dot(wS, wS));
  if (wLong > 0.0 && wNear > 0.0) normal = normalize(normal + (wT * wSlope.x + wS * wSlope.y) * inversesqrt(wLong) * wNear * 0.32);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.7), wCloth);
}
#include <emissivemap_fragment>`
    )
}
