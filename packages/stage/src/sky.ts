import * as THREE from "three"
import { CLOUD_DRIFT, NOISE, type SharedUniforms } from "./materials/atmosphere"

// Opaque queue only. The dome and backdrop are transparent and still follow it.
export const skyRenderOrder = (optimized = true) => optimized ? 10000 : -1

export interface SkyColors {
  horizon: THREE.Color
  mid: THREE.Color
  zenith: THREE.Color
}

// A painted sky: deep cerulean overhead, pale haze at the horizon, and heaped cumulus lit from the sun's side with cool
// shadowed undersides. The horizon colour is also the fog colour, so the land dissolves seamlessly into the sky.
export function skyMaterial(
  shared: SharedUniforms,
  colors: SkyColors,
  { gain = 1, clouds = 1, stars = 0, moon = 0, glow = new THREE.Color(1, 0.78, 0.5), fogColor, fogDensity = 0 }: { gain?: number; clouds?: number; stars?: number; moon?: number; glow?: THREE.Color; fogColor?: THREE.Color; fogDensity?: number } = {}
) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthFunc: THREE.LessEqualDepth,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: shared.time,
      uSun: shared.sun,
      uSunTint: shared.sunTint,
      uGroundMist: shared.groundMist,
      uGroundMistColor: shared.groundMistColor,
      uFogColor: { value: fogColor ?? colors.horizon.clone().multiplyScalar(gain) },
      uFogDensity: { value: fogDensity },
      uHorizon: { value: colors.horizon },
      uZenith: { value: colors.zenith },
      uMid: { value: colors.mid },
      uGain: { value: gain },
      uClouds: { value: clouds },
      uStars: { value: stars },
      uMoon: { value: (moon * Math.PI) / 180 },
      uGlow: { value: glow },
    },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vDir; uniform float uTime, uGain, uClouds, uStars, uMoon, uFogDensity; uniform vec3 uHorizon, uZenith, uMid, uSun, uSunTint, uGlow, uFogColor, uGroundMistColor; uniform vec4 uGroundMist;
${NOISE}
float cfbm(vec2 p){ float s = 0.0, a = .5; const mat2 rot = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++){ s += a * mnoise(p); p = rot * p + vec2(4.1, 1.3); a *= .5; } return s; }
// Heaped cumulus: broad low-frequency masses with billowed, eroded edges.
float clouds(vec2 p){
 vec2 q = vec2(cfbm(p * .35), cfbm(p * .35 + 5.2));
 float d = cfbm(p * 1.1 + q * .8);
 float puff = 1.0 - abs(mnoise(p * 2.2) * 2.0 - 1.0);
 d += (puff - .5) * .12 - mnoise(p * 6.0) * .05;
 float band = smoothstep(-1.5, 1.5, p.x) * .1 - smoothstep(0.5, -2.0, p.x) * .02;
 return smoothstep(.44, .6, d + band);
}
void main(){
 vec3 d = normalize(vDir); vec3 sun = normalize(uSun);
 float y = max(d.y, 0.0);
 vec3 c = mix(uHorizon, uMid, smoothstep(0.0, .28, y));
 c = mix(c, uZenith, smoothstep(.22, .95, y));
 float s = max(dot(d, sun), 0.0);
 c += uGlow * pow(s, 7.0) * .32;
 if (uMoon > 0.0){
  // A full moon: a crisp disc with darker seas, limb-darkened, in a tight halo.
  vec3 ta = normalize(cross(sun, vec3(0.0, 1.0, 0.0))), tb = cross(ta, sun);
  vec2 md = vec2(dot(d, ta), dot(d, tb)) / uMoon;
  float r = dot(d, sun) > 0.0 ? length(md) : 9.0;
  float seas = smoothstep(.48, .66, mfbm(md * 1.8 + 4.0));
  vec3 face = vec3(.8, .9, 1.0) * (1.0 - seas * .3) * (1.0 - .22 * r * r) * 1.7;
  c += uGlow * (pow(s, 90.0) * .9 + pow(s, 900.0) * .6);
  c = mix(c, face / max(uGain, .05), 1.0 - smoothstep(.92, 1.0, r));
 } else c += uGlow * pow(s, 400.0) * 6.0;
 if (d.y > -.02){
  vec2 uv = d.xz / (d.y + .16) * 1.25 + uTime * ${CLOUD_DRIFT};
  float cov = clouds(uv);
  vec2 sd = normalize(sun.xz) * .09;
  float lit = clamp(.5 + (cov - clouds(uv + sd)) * 3.0, 0.0, 1.0);
  float body = clamp(cfbm(uv * 1.6) * 1.5 - .3, 0.0, 1.0);
  vec3 shade = mix(vec3(.5, .56, .66), vec3(.76, .77, .8), body) * mix(.85, 1.0, smoothstep(.02, .3, y));
  vec3 cc = mix(shade, vec3(1.12, 1.05, .95), lit);
  cc = mix(cc, uHorizon * 1.05, smoothstep(.2, .0, y) * .7);
  c = mix(c, cc, cov * smoothstep(.0, .12, y) * .96 * uClouds);
 }
 if (uStars > 0.0 && d.y > 0.0){
  vec3 cell = floor(d * 320.0);
  float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  c += vec3(.8, .86, 1.0) * step(.9982, h) * (.4 + .6 * fract(h * 37.0)) * smoothstep(.04, .25, y) * uStars / max(uGain, .05);
 }
 c = mix(c, uHorizon * .92, smoothstep(0.0, -.08, d.y));
 vec3 outC = c * uGain;
 if (uGroundMist.x > 0.0) {
  // Match the river/land horizon haze so distant water dissolves seamlessly into the mist with no hard horizon line.
  float skyD = 420.0;
  float gmH = max(uGroundMist.z, 0.25);
  float ya = max((cameraPosition.y - uGroundMist.y) * 0.35, 0.0);
  float dy = y * skyD / gmH;
  float gOpt = uGroundMist.x * skyD * exp(-ya / gmH) * (dy > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0);
  float k = 0.0085;
  float ry = y * skyD * k;
  float bOpt = uFogDensity * exp(-k * max(cameraPosition.y, 0.0)) * skyD * (ry > 1e-4 ? (1.0 - exp(-ry)) / ry : 1.0);
  vec3 baseHaze = mix(uFogColor, uFogColor * uSunTint, pow(s, 5.0) * .75);
  vec3 mistCol = mix(uGroundMistColor, uGroundMistColor * uSunTint, pow(s, 4.0) * .55);
  vec3 horizonHaze = mix(baseHaze, mistCol, gOpt / max(bOpt + gOpt, 1e-5));
  float mistBand = (1.0 - exp(-gOpt)) * smoothstep(0.24, 0.0, y);
  outC = mix(outC, horizonHaze, mistBand);
 }
 gl_FragColor = vec4(outC, 1.0);
}`,
  })
}
