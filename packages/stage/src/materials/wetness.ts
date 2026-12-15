import type * as THREE from "three"
import type { SharedUniforms } from "./atmosphere"

export interface WetSurface {
  wetness?: number
  rain?: number
}

export function wetKey(o: WetSurface) {
  return o.wetness ? (o.rain ? "-wet-rain" : "-wet") : ""
}

// Apply after relief and before the lighting model. Only level faces can hold standing water.
// Use the original geometric normal for slope, so even a deeply cut joint can fill to the rim.
export function wetSurface(s: THREE.WebGLProgramParametersWithUniforms, shared: SharedUniforms, o: WetSurface, world: string, up: string, height: string) {
  if (!o.wetness) return
  s.uniforms.uWetness = { value: o.wetness }
  if (o.rain) {
    s.uniforms.wRain = { value: o.rain }
    s.uniforms.uTime = shared.time
  }
  s.fragmentShader = s.fragmentShader
    .replace("void main() {", `uniform float uWetness;
${o.rain ? "uniform float wRain, uTime;\n" + RAIN_SLOPE : ""}
void main() {`)
    .replace("#include <lights_physical_fragment>", `
if (!uBeforeMaterials && !uBeforeVfx) {
 vec2 wetP = ${world}.xz + ${world}.y * vec2(.34, .73);
 vec2 macro = sNoiseDual(wetP * .088).rg;
 float basin = macro.r + .28 * (macro.g - .5);
 float hollow = 1.0 - smoothstep(.12, .96, ${height});
 float damp = uWetness * (.55 + .45 * hollow);
 float pool = smoothstep(.72, .8, basin + .28 * hollow + .50 * (uWetness - .7))
            * smoothstep(.90, .995, ${up}) * smoothstep(.32, .8, uWetness);
 diffuseColor.rgb *= 1.0 - .49 * damp - .12 * pool;
 roughnessFactor = mix(roughnessFactor * (1.0 - .62 * damp), .058, pool);
 vec2 slope = vec2(0.0);
 ${o.rain ? "float foot = max(length(dFdx(wetP)), length(dFdy(wetP))); if (pool > .01) slope = wRainSlope(wetP * 1.15, foot);" : ""}
 vec3 level = mat3(viewMatrix) * normalize(vec3(-slope.x, 1.0, -slope.y));
 normal = normalize(mix(normal, level, pool));
}
#include <lights_physical_fragment>`)
}

export const RAIN_SLOPE = /* glsl */ `
vec2 wRainSlope(vec2 p, float foot){
 float fade = exp(-foot * foot * 900.0);
 if (fade < .01) return vec2(0.0);
 vec2 sl = vec2(0.0);
 for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
  vec2 id = floor(p) + vec2(float(i), float(j));
  float tick = .42 * uTime + mhash(id + 9.7);
  vec2 ev = id + floor(tick) * 13.37;
  float t = fract(tick);
  vec2 d = p - id - .15 - .7 * vec2(mhash(ev + 1.1), mhash(ev + 7.8));
  float r = length(d), wave = r - 1.1 * t;
  float u = (wave + .07) / (.075 + .06 * t);
  float env = exp(-u * u);
  float life = smoothstep(0.0, .09, t) * (1.0 - smoothstep(.5, .96, t));
  sl += d / max(r, .002) * (.14 * life * env * cos((46.0 + 10.0 * mhash(ev)) * wave + 18.0 * wave * wave));
 }
 return sl * wRain * fade;
}`
