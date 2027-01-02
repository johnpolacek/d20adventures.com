import * as THREE from "three"

// Painted faces came out with eye whites the colour of the skin around them. This makes them white on the paint itself,
// so it shows wherever the figure does, and needs none of the landmarks a face speaks and blinks by (face.ts).

// One eye on its picture, in heights of the picture: its middle, then half its width as a step toward the inner corner.
// The rest is in that half width, x toward the inner corner and y down. Each lid is (1 - x²)(a + bx), upper then lower,
// and the iris is its middle and its radius.
type Eye = [cx: number, cy: number, ax: number, ay: number, upperA: number, upperB: number, lowerA: number, lowerB: number, irisX: number, irisY: number, irisR: number]

export interface PaintedEyes {
  // The material the eyes are painted on, when it is not the face's own.
  material?: string
  // The picture's width over its height.
  aspect: number
  // How light its whites are as painted.
  tone: number
  // How much of the shine is taken off a pale iris, which it washes out, 0 to 1.
  matte?: number
  // Where a lid that shuts takes its skin from, in half heights over the eye's middle (face.ts). Under a deep brow there
  // is only shadow there, and the skin is under the eye: below 0.
  lid?: number
  eyes: [Eye, Eye]
}

// Found on each painted face with MediaPipe's face landmarks. Thalbern's eyes are models of their own, and were
// measured by hand, as were Aelar's irises. A face painted again needs its row measured again.
const PAINTED: Record<string, PaintedEyes> = {
  "branka-hi3d": { aspect: 0.9115, tone: 0.2077, eyes: [
    [0.319, 0.4018, 0.0601, 0.007, -0.4732, 0.1465, 0.2263, -0.1895, -0.1534, -0.1437, 0.419],
    [0.5939, 0.4017, -0.0605, 0.0077, -0.4815, 0.1136, 0.2197, -0.1898, -0.1619, -0.1356, 0.4161],
  ] },
  "milos-hi3d": { aspect: 0.8031, tone: 0.1748, matte: 1, eyes: [
    [0.2826, 0.3774, 0.0529, 0.0034, -0.5221, 0.137, 0.2013, -0.1686, -0.2021, -0.1728, 0.4479],
    [0.5173, 0.3765, -0.0505, 0.0037, -0.508, 0.0971, 0.1752, -0.1631, -0.1865, -0.1692, 0.4599],
  ] },
  "reinhard-jerkin": { aspect: 0.8797, tone: 0.1596, lid: -1.6, eyes: [
    [0.3217, 0.3716, 0.0538, 0.005, -0.3582, 0.0183, 0.2197, -0.1669, -0.1115, -0.1063, 0.4187],
    [0.5596, 0.3715, -0.0526, 0.0046, -0.3862, 0.0072, 0.2142, -0.1688, -0.1074, -0.1193, 0.4276],
  ] },
  "silas": { aspect: 0.8235, tone: 0.0727, lid: -1.6, eyes: [
    [0.2997, 0.375, 0.0551, 0.0064, -0.4894, 0.1071, 0.217, -0.1896, -0.1959, -0.1612, 0.4427],
    [0.5388, 0.3743, -0.0569, 0.0075, -0.4862, 0.11, 0.2134, -0.195, -0.1872, -0.1651, 0.4373],
  ] },
  "aelar": { aspect: 0.7504, tone: 0.1548, matte: 0.8, lid: -1.6, eyes: [
    [0.2695, 0.4168, 0.0454, 0.0024, -0.357, -0.0449, 0.2819, -0.1991, -0.006, -0.18, 0.44],
    [0.4919, 0.4162, -0.0459, 0.0024, -0.3613, -0.0135, 0.275, -0.1691, -0.11, -0.2, 0.455],
  ] },
  "elf-fighter": { aspect: 0.8678, tone: 0.1324, eyes: [
    [0.3105, 0.3919, 0.0538, 0.0073, -0.4247, 0.06, 0.2305, -0.1914, -0.17, -0.1123, 0.4403],
    [0.5514, 0.3902, -0.0545, 0.0082, -0.4101, 0.0438, 0.2225, -0.1985, -0.2279, -0.095, 0.4362],
  ] },
  "borina": { aspect: 0.9556, tone: 0.1473, eyes: [
    [0.3408, 0.3987, 0.0599, 0.0036, -0.4898, 0.1702, 0.1627, -0.1594, -0.146, -0.1945, 0.4199],
    [0.6178, 0.3965, -0.0583, 0.0052, -0.4839, 0.1246, 0.1424, -0.1544, -0.1467, -0.1939, 0.4236],
  ] },
  "dmitri-kaftan": { aspect: 0.9269, tone: 0.219, eyes: [
    [0.3522, 0.3556, 0.0558, 0.0032, -0.4097, 0.0653, 0.2112, -0.1351, -0.2208, -0.1566, 0.4167],
    [0.5885, 0.3613, -0.0538, -0.0001, -0.4115, 0.0514, 0.1839, -0.1373, -0.1486, -0.1714, 0.4303],
  ] },
  "elaraen": { aspect: 0.9202, tone: 0.1542, eyes: [
    [0.3231, 0.4208, 0.0647, 0.0058, -0.4035, 0.0371, 0.2186, -0.1529, -0.1359, -0.1302, 0.4297],
    [0.5975, 0.4178, -0.0654, 0.0069, -0.413, 0.0348, 0.2158, -0.164, -0.1689, -0.1233, 0.4286],
  ] },
  "sister-mira": { aspect: 0.9013, tone: 0.1515, matte: 0.7, eyes: [
    [0.3209, 0.3926, 0.0608, 0.009, -0.4555, 0.1185, 0.2315, -0.192, -0.1072, -0.1615, 0.4154],
    [0.5883, 0.3905, -0.0617, 0.0098, -0.4482, 0.0843, 0.2199, -0.1944, -0.1557, -0.1443, 0.4117],
  ] },
  "garlan-hi3d": { aspect: 0.8303, tone: 0.1271, eyes: [
    [0.3008, 0.3725, 0.0527, 0.0059, -0.4079, 0.0452, 0.1847, -0.1652, -0.1333, -0.1506, 0.4252],
    [0.5265, 0.3707, -0.0518, 0.0065, -0.4125, 0.0459, 0.1923, -0.1793, -0.1714, -0.1351, 0.4359],
  ] },
  "lyra-scholar": { aspect: 0.9083, tone: 0.2106, eyes: [
    [0.3206, 0.3879, 0.0621, 0.0076, -0.4661, 0.1403, 0.2277, -0.1793, -0.1335, -0.1686, 0.4215],
    [0.5892, 0.3836, -0.0623, 0.009, -0.4652, 0.1117, 0.2202, -0.1868, -0.154, -0.1546, 0.4198],
  ] },
  "poppen-hi3d-bright": { aspect: 0.9533, tone: 0.2643, eyes: [
    [0.3249, 0.3998, 0.0681, 0.0013, -0.5428, 0.1381, 0.2943, -0.1211, -0.0546, -0.051, 0.4365],
    [0.6197, 0.3948, -0.0676, 0.0039, -0.5554, 0.1041, 0.3051, -0.1322, -0.0311, -0.0364, 0.4419],
  ] },
  "thalbern-hand-sculpt": { material: "eye", aspect: 2.5992, tone: 0.1700, eyes: [
    [0.6489, 0.5878, 0.2443, 0.0229, -0.3882, -0.0472, 0.27, -0.1785, -0.0949, -0.1786, 0.4434],
    [1.8931, 0.5935, -0.2366, 0.0172, -0.3887, 0.0593, 0.2601, -0.104, -0.0639, -0.2131, 0.4665],
  ] },
  "wollandora-hi3d-polish": { aspect: 0.8781, tone: 0.1723, eyes: [
    [0.3066, 0.4087, 0.0588, 0.0094, -0.4748, 0.1271, 0.2658, -0.2045, -0.1534, -0.1383, 0.434],
    [0.5662, 0.4051, -0.0593, 0.0115, -0.4672, 0.0841, 0.2744, -0.2192, -0.1206, -0.1289, 0.4328],
  ] },
}

/** Where the eyes of a figure are painted, by the folder it is in. */
export const paintedEyes = (name: string): PaintedEyes | undefined => (Object.hasOwn(PAINTED, name) ? PAINTED[name] : undefined)

export interface EyeUniforms {
  // How far the whites are brought to white, 0 to 1.
  uEyeWhites: { value: number }
  uEyeMatte: { value: number }
  uEyePaint: { value: THREE.Vector2 }
  uEyeAxis: { value: THREE.Vector4[] }
  uEyeLids: { value: THREE.Vector4[] }
  uEyeIris: { value: THREE.Vector3[] }
}

export function createEyeUniforms({ aspect, tone, matte = 0, eyes }: PaintedEyes): EyeUniforms {
  return {
    uEyeWhites: { value: 1 },
    uEyeMatte: { value: matte },
    uEyePaint: { value: new THREE.Vector2(aspect, tone) },
    uEyeAxis: { value: eyes.map((e) => new THREE.Vector4(e[0], e[1], e[2], e[3])) },
    uEyeLids: { value: eyes.map((e) => new THREE.Vector4(e[4], e[5], e[6], e[7])) },
    uEyeIris: { value: eyes.map((e) => new THREE.Vector3(e[8], e[9], e[10])) },
  }
}

/**
 * Whitens what lies between the lids, outside the iris and short of the pink inner corner. `paintedAt` is the place on
 * the picture a pixel shows: a face that blinks or looks aside moves it (face.ts), so a closed lid is left as skin.
 */
export function patchEyeWhites(s: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }, uniforms: EyeUniforms) {
  Object.assign(s.uniforms, uniforms)
  s.fragmentShader = s.fragmentShader
    .replace(
      "#include <common>",
      /* glsl */ `#include <common>
#define EYE_WHITES
uniform float uEyeWhites;
uniform float uEyeMatte;
uniform vec2 uEyePaint;
uniform vec4 uEyeAxis[2];
uniform vec4 uEyeLids[2];
uniform vec3 uEyeIris[2];
vec2 paintedAt;
float eyeIris = 0.0;`
    )
    .replace("#include <map_fragment>", "#ifdef USE_MAP\npaintedAt = vMapUv;\n#endif\n#include <map_fragment>")
    .replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
#ifdef USE_MAP
if (uEyeWhites > 0.0) {
  float eTone = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  // Skin has more red in it, and lash and lid line are darker.
  float ePaint = smoothstep(0.25, 0.45, diffuseColor.b / max(diffuseColor.r, 0.001)) * smoothstep(0.3, 0.7, eTone / uEyePaint.y) * uEyeWhites;
  for (int i = 0; i < 2; i++) {
    vec2 eHalf = uEyeAxis[i].zw;
    vec2 eFrom = vec2(paintedAt.x * uEyePaint.x, paintedAt.y) - uEyeAxis[i].xy;
    vec2 eDown = vec2(-eHalf.y, eHalf.x) * sign(eHalf.x);
    vec2 e = vec2(dot(eFrom, eHalf), dot(eFrom, eDown)) / dot(eHalf, eHalf);
    float eOpen = max(1.0 - e.x * e.x, 0.0);
    float eUpper = eOpen * (uEyeLids[i].x + uEyeLids[i].y * e.x);
    float eLower = eOpen * (uEyeLids[i].z + uEyeLids[i].w * e.x);
    float eWhite = step(abs(e.x), 1.0) * smoothstep(-0.05, 0.05, e.y - eUpper - 0.02) * smoothstep(-0.05, 0.05, eLower - e.y);
    eyeIris += eWhite * (1.0 - smoothstep(uEyeIris[i].z * 0.95, uEyeIris[i].z * 1.12, distance(e, uEyeIris[i].xy)));
    eWhite *= smoothstep(uEyeIris[i].z * 0.95, uEyeIris[i].z * 1.12, distance(e, uEyeIris[i].xy)) * (1.0 - smoothstep(0.6, 0.88, e.x));
    // Less light under the upper lid, which shades them.
    float eLift = 1.5 + 0.5 * smoothstep(0.1, 0.5, (e.y - eUpper) / max(eLower - eUpper, 0.001));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 1.0, 0.99) * min(eTone * eLift, 0.52), eWhite * ePaint);
  }
  // An iris is far darker than skin, so the shine every surface has is as light as its own colour.
  eyeIris *= uEyeMatte * uEyeWhites;
  diffuseColor.rgb *= 1.0 - 0.6 * eyeIris;
}
#endif`
    )
    .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColorBlended *= 1.0 - eyeIris;\nmaterial.specularF90 *= 1.0 - eyeIris;")
}
