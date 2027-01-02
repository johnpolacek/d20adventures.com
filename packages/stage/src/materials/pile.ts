import * as THREE from "three"

// A pile with real depth, for moss: the same surface laid again and again, each a little farther out, and cut away
// wherever the picture's height (its alpha) does not reach that far. What is left stands up in stems, with dark between
// them, and a mound keeps a ragged edge against what is behind it.
//
// A builder lays the layers (builders/riverwood.ts). Which one a corner is on rides in its uv: a whole number of `STACK`
// tiles along u, which the picture, being tiled, never shows. Layer `n` of `n` is the tips. A card of upright stems wears it
// too, all on one layer.
export const STACK = 64

export function piled(m: THREE.Material, n: number) {
  const before = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.uniforms.uPile = { value: n }
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPile;").replace(
      "#include <map_fragment>",
      `#include <map_fragment>
{ float pUp = clamp(floor(vMapUv.x / ${STACK}.0) / uPile, 0.0, 1.0);
  if (pUp > 0.0 && diffuseColor.a < pUp * 0.94) discard;
  // Little light comes down between the stems.
  diffuseColor.rgb *= mix(0.3, 1.2, pow(pUp, 0.85));
  diffuseColor.a = 1.0; }`
    )
    // A card seen from behind is lit as from before, for its light is that of the ground it stands on.
    if (m.side === THREE.DoubleSide) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
  }
  m.customProgramCacheKey = () => `${key.call(m)}|pile`
}
