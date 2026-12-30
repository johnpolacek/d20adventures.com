import * as THREE from "three"

// Threads on a figure's cloth. A generated figure's texture has a few pixels to the centimetre, so a coat painted on it
// is smooth as paint up close. This lays a wool twill over the parts painted near one colour: fine threads whose floats
// step along by one from row to row, so they read as slanting ribs, with threads here and there spun thicker. It is laid on the figure as it was modelled, so it moves
// with the cloth, and it goes once its threads are finer than the pixels.
export interface Weave {
  // The cloth's colour as painted. Only its hue is matched, so folds painted dark in it are cloth too.
  color: string
  // Millimetres from thread to thread.
  thread: number
  // How deep the weave is cut, 0 to 1.
  strength: number
  // How high the cloth goes, in metres over the model's own middle, where something above it has its hue: a charcoal
  // cloak under grey hair. It fades out over the last 10 cm.
  top?: number
}

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

export function createWeaveUniforms(weave: Weave) {
  const c = new THREE.Color(weave.color)
  return {
    uWeaveHue: { value: new THREE.Vector3(c.r, c.g, c.b).normalize() },
    // Threads to a unit of the model, set by `size` once it is known how big the model was made.
    uWeaveThreads: { value: 0 },
    uWeaveStrength: { value: weave.strength },
    // In the model's own units, set by `size` too.
    uWeaveTop: { value: new THREE.Vector2(1e6, 1) },
  }
}
export type WeaveUniforms = ReturnType<typeof createWeaveUniforms>

// `metres` is how much of the world one unit of the model's own space covers.
export function sizeWeave(uniforms: WeaveUniforms, weave: Weave, metres: number) {
  uniforms.uWeaveThreads.value = (metres * 1000) / weave.thread
  if (weave.top !== undefined) uniforms.uWeaveTop.value.set(weave.top / metres, 0.1 / metres)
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
uniform vec2 uWeaveTop;
float weaveHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// How light one thread is along its length, 0 to 1: it is spun thicker here and thinner there.
float weaveSlub(float thread, float along) {
  float a = along / 14.0 + weaveHash(thread) * 50.0, i = floor(a), f = fract(a);
  return mix(weaveHash(thread * 7.0 + i), weaveHash(thread * 7.0 + i + 1.0), f * f * (3.0 - 2.0 * f));
}`
    )
    // After the figure's own relief is in the normal, and before anything is lit by it.
    .replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `{
  // The flat side of the cloth: seen from ahead or from beside, whichever it faces more.
  vec2 wAt = (abs(vWeaveN.x) > abs(vWeaveN.z) ? vWeaveAt.zy : vWeaveAt.xy) * uWeaveThreads;
  vec3 wP = vWeaveAt * uWeaveThreads;
  float wPixel = max(length(dFdx(wP)), length(dFdy(wP)));
  float wCloth = smoothstep(0.93, 0.975, dot(normalize(diffuseColor.rgb + 1e-5), uWeaveHue)) * (1.0 - smoothstep(0.2, 0.5, metalnessFactor)) * (1.0 - smoothstep(uWeaveTop.x - uWeaveTop.y, uWeaveTop.x, vWeaveAt.y)) * uWeaveStrength;
  float wNear = wCloth * (1.0 - smoothstep(0.35, 0.8, wPixel));
  vec2 wCell = floor(wAt);
  vec2 wIn = wAt - wCell - 0.5;
  // Over two and under two, one thread further along each row.
  float wStep = mod(wCell.x + wCell.y, 4.0);
  float wOver = step(wStep, 1.5);
  // Round across a thread, and dipping under at the ends of the two it lies over.
  float wLie = (mix(wStep - 2.0, wStep, wOver) - 0.5) * 0.5;
  vec2 wSlope = mix(vec2(wIn.x * 0.25 + wLie, wIn.y * 1.7), vec2(wIn.x * 1.7, wIn.y * 0.25 + wLie), wOver);
  float wHigh = 1.0 - 1.7 * mix(wIn.y * wIn.y, wIn.x * wIn.x, wOver) - wLie * wLie;
  float wTone = mix(weaveSlub(wCell.y + 311.0, wAt.x), weaveSlub(wCell.x, wAt.y), wOver) - 0.5;
  // Threads finer than the pixels still leave the cloth uneven: the slubs of several together, crossed.
  vec2 wFar = wAt / 5.0;
  vec2 wF = fract(wFar), wC = floor(wFar);
  float wMottle = mix(weaveSlub(wC.x + 57.0, wFar.y), weaveSlub(wC.x + 58.0, wFar.y), wF.x) + mix(weaveSlub(wC.y + 901.0, wFar.x), weaveSlub(wC.y + 902.0, wFar.x), wF.y) - 1.0;
  float wBroad = wCloth * (1.0 - smoothstep(1.8, 4.0, wPixel));
  diffuseColor.rgb *= 1.0 + wNear * ((wHigh - 0.8) * 0.5 + wTone * 0.3) + wBroad * wMottle * 0.16;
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
