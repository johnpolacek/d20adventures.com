import type { CrowdFigures } from "./figures/crowd-figures"
import type { CrowdMode } from "./figures/crowd"
import type { AAMode } from "./render/pipeline"

// Resolution and AA measurements live in asset-library/scorecards/stage-fps-climb.md.
// `ratio` caps the device pixel ratio; `paint` is the paint filter's fixed internal height in pixels, independent of it.
export interface Tier {
  ratio: number
  paint: number
  shadow: number
  bloom: boolean
  // Depth of field on whoever the camera looks at (render/focus.ts). It costs about 10 fps at high on an M3.
  dof: boolean
  aa: AAMode
  ao: boolean
  // How far off people are still flat pictures of themselves. Past it they are pegs, which cost more to draw.
  cardRadius: number
  // Share of the drawing buffer a planar water reflection renders at (sets with mirrored water only); 0 is off.
  mirror: number
  // Share of a set's ground litter that is drawn: pebbles, tufts and leaves (ground-scatter.ts).
  scatter: number
}
export const TIERS = {
  mobile: { ratio: 1, paint: 480, shadow: 1024, bloom: false, dof: false, aa: "off", ao: false, cardRadius: 200, mirror: 0, scatter: 0.2 },
  balanced: { ratio: 1, paint: 540, shadow: 2048, bloom: false, dof: false, aa: "fxaa", ao: false, cardRadius: 200, mirror: 0.25, scatter: 0.5 },
  high: { ratio: 1.5, paint: 720, shadow: 4096, bloom: true, dof: true, aa: "smaa", ao: true, cardRadius: 200, mirror: 0.4, scatter: 1 },
  ultra: { ratio: 2, paint: 900, shadow: 4096, bloom: true, dof: true, aa: "msaa", ao: true, cardRadius: 200, mirror: 0.6, scatter: 1.5 },
} as const satisfies Record<string, Tier>
export type TierName = keyof typeof TIERS
export const TIER_NAMES = Object.keys(TIERS) as TierName[]

// Switches that override a tier (for A/B review and perf runs).
export interface Flags {
  // Construction-time switches. Rebuild to change batches or replace loaded assets.
  optimized?: boolean
  gpuProfile?: boolean
  roomCulling?: boolean
  crowd: CrowdMode
  crowdFigures?: CrowdFigures
  // How brightly the crowd's figures reflect a plain lit room, as `env` does for the cast's (models.ts). 0, or none: the sky.
  crowdEnv?: number
  paint: "uniform" | "depth"
  aa?: AAMode
  ao?: boolean
  bloom?: boolean
  dof?: boolean
  // How wide the distance blur runs, as a share of the usual 1.
  dofReach?: number
  // Explicit DPR pins the resolution unless dynamic scaling is requested too.
  dpr?: number
  dynamicResolution?: boolean
  cardRadius?: number
  mirror?: number
  brush: number
  // Cast members with a `figure` show as rigged 3D figures in place of their cards. Off by default: an experiment.
  figures: boolean
  // Cache static set shadows across frames and blit depth before drawing moving casters (default true).
  shadowCache?: boolean
  // Analytical soft capsule shadows under skinned 3D figures for point and directional lights (default true).
  capsuleShadows?: boolean
  // Short sun rays in scene depth, independent of GTAO. Always off on mobile.
  contactShadows?: boolean
}
export const DEFAULT_FLAGS: Flags = { optimized: true, roomCulling: true, crowd: "hybrid", paint: "depth", brush: 1, figures: false }

// Software renderers and small touch screens start low; everything else starts at high.
export function autoTier(gl: WebGLRenderingContext | WebGL2RenderingContext): TierName {
  const dbg = gl.getExtension("WEBGL_debug_renderer_info")
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : ""
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return "balanced"
  if (typeof window !== "undefined") {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches
    if (coarse && Math.min(window.innerWidth, window.innerHeight) < 700) return "mobile"
    if (window.innerWidth < 700) return "balanced"
  }
  return "high"
}
