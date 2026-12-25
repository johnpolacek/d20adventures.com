import type * as THREE from "three"
import type { SharedUniforms } from "./atmosphere"

// A polished floor, with the room standing in it. The stage draws the reflection as it does for still water
// (render/mirror.ts), level with the highest point of whatever wears this. The stone softens it, drawn out toward the eye
// as candles are in marble, and takes more of it at a low angle.
export function polished(m: THREE.Material, shared: SharedUniforms, amount: number) {
  m.userData.mirror = true
  const before = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.uniforms.tPolish = shared.reflectMap
    s.uniforms.uPolishMatrix = shared.reflectMatrix
    s.uniforms.uPolishOn = shared.mirrorOn
    s.uniforms.uPolish = { value: amount }
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D tPolish; uniform mat4 uPolishMatrix; uniform float uPolishOn, uPolish;")
      .replace(
        "#include <opaque_fragment>",
        `if (uPolishOn > .5 && !uBeforeMaterials) {
 vec3 pAt = cameraPosition - vViewPosition * mat3(viewMatrix);
 vec3 pUp = normal * mat3(viewMatrix);
 vec4 pQ = uPolishMatrix * vec4(pAt, 1.0);
 vec2 pUv = pQ.xy / pQ.w + pUp.xz * .02;
 // Softer the further off the thing reflected is, which is roughly how far down the picture it falls.
 float pDust = roughnessFactor;
 // Taps laid in a spiral, as seeds are, so a candle in the floor is one soft streak and never a row of dots.
 vec2 pReach = vec2(.006, .034) * (.5 + 1.6 * pDust);
 vec3 pSeen = vec3(0.0); float pSum = 0.0;
 for (int i = 0; i < 34; i++) {
  float q = sqrt((float(i) + .5) / 34.0), a = float(i) * 2.399963;
  float w = exp(-2.2 * q * q);
  pSeen += min(texture2D(tPolish, clamp(pUv + vec2(cos(a), sin(a)) * q * pReach, .002, .998)).rgb, vec3(1.2, .85, .55)) * w; pSum += w;
 }
 float pLow = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
 float pTake = uPolish * (.16 + .84 * pLow) * smoothstep(.9, .99, pUp.y) * (1.0 - .7 * pDust);
 outgoingLight = mix(outgoingLight, pSeen / pSum, saturate(pTake));
}
#include <opaque_fragment>`
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}|polish`
}
