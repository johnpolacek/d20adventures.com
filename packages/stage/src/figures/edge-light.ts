import * as THREE from "three"

// The light that lifts a figure off a dark place (`rim` in a figure's spec, `figrim` in a look). It falls from the sky,
// more from the side the sun or moon is on, and shows in the figure's own colours: pale linen takes most of it and
// black wool a trace. One colour laid along every edge instead draws round a figure like a pen, and lights the inside
// of a coat.

type Shader = { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }

const EDGE_LIGHT = /* glsl */ `{
  float eFacing = dot(normal, geometryViewDir);
  float eEdge = 1.0 - saturate(eFacing);
  eEdge *= eEdge * eEdge;
  // The last sliver of a surface before it turns from sight is a pixel or less across, and leans away from the eye. Lit
  // in full, it is a row of bright dots down every outline.
  eEdge *= smoothstep(-0.2, 0.15, eFacing) * (1.0 - smoothstep(0.12, 0.45, fwidth(eFacing)));
  vec3 eNormal = normal * mat3(viewMatrix);
  // Little of the sky reaches what faces the ground: under a bag, a belt or a hem.
  float eSky = smoothstep(-0.35, 0.95, eNormal.y);
  float eSide = 0.5 + 0.5 * dot(eNormal, uRimFrom);
  // A little on all that faces up, most at the edge, and there a trace of the light's own colour over the cloth's.
  outgoingLight += uRim * eSky * mix(0.5, 1.0, eSide * eSide) * (diffuseColor.rgb * (1.1 + 6.0 * eEdge) + 0.6 * eEdge);
}
#include <opaque_fragment>`

// `from` is the way to the sun or moon.
export function patchEdgeLight(s: Shader, light: THREE.Color, from: { value: THREE.Vector3 }) {
  s.uniforms.uRim = { value: light }
  s.uniforms.uRimFrom = from
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uRim, uRimFrom;").replace("#include <opaque_fragment>", EDGE_LIGHT)
}
