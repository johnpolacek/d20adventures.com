// The clothes of a passer-by take a dye, the same way on their 3D figure and on their flat picture, so the two match.
// `band` is where their clothes run, from the hem to the collar, as shares of their height. Skin inside it is left alone,
// and so is pale linen: an apron, a shirt's collar.
export type DyeBand = [number, number]
export const DYE_BAND: DyeBand = [0.2, 0.8]
export const DYE_GLSL = /* glsl */ `
vec3 crowdDye(vec3 c, vec3 dye, float h, vec2 band){
 float cloth = smoothstep(band.x - .012, band.x + .012, h) * (1. - smoothstep(band.y - .012, band.y + .012, h));
 float gr = c.g / max(c.r, 1e-4), bg = c.b / max(c.g, 1e-4);
 float bare = smoothstep(.36, .42, gr) * (1. - smoothstep(.9, 1., gr)) * smoothstep(.42, .52, bg) * (1. - smoothstep(.95, 1.05, bg)) * smoothstep(.12, .26, c.r);
 const vec3 LUMA = vec3(.213, .715, .072);
 return mix(c, dye * (dot(c, LUMA) / dot(dye, LUMA)), .73 * cloth * (1. - bare));
}
`
