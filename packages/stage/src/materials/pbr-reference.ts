// Source-backed Three.js / glTF metallic-roughness PBR contract and starting priors.
// Adapted from img2threejs (docs/materials/material-reference.json, Apache-2.0).
//
// Each entry's numbers are bounded starting priors, not rigid presets: use `auditMaterial` to verify
// Three.js colorSpace contracts, legal parameter bounds, and whether a surface drifted outside its
// physical family (for example, dielectric wood with metalness > 0 or glossy matte fabric).

import * as THREE from "three"

export type Range = readonly [min: number, max: number]

export interface PriorProp {
  readonly default: number
  readonly range: Range
}

export type PbrProperty =
  | "metalness"
  | "roughness"
  | "clearcoat"
  | "clearcoatRoughness"
  | "sheen"
  | "sheenRoughness"
  | "transmission"
  | "ior"
  | "anisotropy"
  | "iridescence"
  | "dispersion"

export interface MaterialPrior {
  readonly id: PbrMaterialId
  readonly family: string
  readonly finish: string
  readonly props: Partial<Record<PbrProperty, PriorProp>>
  readonly note?: string
}

// Color maps carry sRGB reflectance/emission; mathematical data maps stay linear (`NoColorSpace`).
export const PBR_TEXTURE_CONTRACT = {
  colorMaps: ["map", "emissiveMap", "sheenColorMap", "specularColorMap"] as const,
  dataMaps: [
    "alphaMap",
    "roughnessMap",
    "metalnessMap",
    "normalMap",
    "aoMap",
    "bumpMap",
    "displacementMap",
    "clearcoatMap",
    "clearcoatRoughnessMap",
    "clearcoatNormalMap",
    "sheenRoughnessMap",
    "transmissionMap",
    "thicknessMap",
    "anisotropyMap",
    "iridescenceMap",
    "iridescenceThicknessMap",
  ] as const,
  channelPacking: {
    roughnessMap: "green",
    metalnessMap: "blue",
    aoMap: "red (UV1)",
    clearcoatMap: "red",
    clearcoatRoughnessMap: "green",
    transmissionMap: "red",
    thicknessMap: "green",
    sheenRoughnessMap: "alpha",
    anisotropyMap: "rg direction, b strength",
  },
} as const

export const PBR_LEGAL_RANGES: Record<PbrProperty, Range> = {
  metalness: [0, 1],
  roughness: [0, 1],
  clearcoat: [0, 1],
  clearcoatRoughness: [0, 1],
  sheen: [0, 1],
  sheenRoughness: [0, 1],
  transmission: [0, 1],
  ior: [1, 2.333],
  anisotropy: [0, 1],
  iridescence: [0, 1],
  dispersion: [0, 1],
}

const p = (def: number, min: number, max: number): PriorProp => ({ default: def, range: [min, max] })

export const PBR_MATERIALS = {
  "skin.human": {
    id: "skin.human",
    family: "skin",
    finish: "natural",
    props: { metalness: p(0, 0, 0), roughness: p(0.52, 0.35, 0.7), clearcoat: p(0.12, 0, 0.25), clearcoatRoughness: p(0.35, 0.2, 0.6), ior: p(1.4, 1.33, 1.5) },
  },
  "hair.human": {
    id: "hair.human",
    family: "hair",
    finish: "strand-directional",
    props: { metalness: p(0, 0, 0), roughness: p(0.45, 0.3, 0.7), anisotropy: p(0.65, 0.4, 1), sheen: p(0.45, 0.2, 0.8), sheenRoughness: p(0.35, 0.2, 0.6), ior: p(1.5, 1.4, 1.6) },
  },
  "fur.stylized": {
    id: "fur.stylized",
    family: "fur",
    finish: "fibre-matte",
    props: { metalness: p(0, 0, 0), roughness: p(0.78, 0.55, 1), sheen: p(0.45, 0.2, 0.8), sheenRoughness: p(0.75, 0.5, 1) },
  },
  "fabric.woven-matte": {
    id: "fabric.woven-matte",
    family: "fabric",
    finish: "matte",
    props: { metalness: p(0, 0, 0), roughness: p(0.85, 0.7, 1), sheen: p(0.65, 0.3, 1), sheenRoughness: p(0.75, 0.5, 1) },
  },
  "fabric.silk-satin": {
    id: "fabric.silk-satin",
    family: "fabric",
    finish: "smooth-directional",
    props: { metalness: p(0, 0, 0), roughness: p(0.32, 0.18, 0.55), sheen: p(0.85, 0.5, 1), sheenRoughness: p(0.4, 0.2, 0.65), anisotropy: p(0.45, 0.2, 0.8) },
  },
  "fabric.velvet": {
    id: "fabric.velvet",
    family: "fabric",
    finish: "pile-sheen",
    props: { metalness: p(0, 0, 0), roughness: p(0.72, 0.55, 0.95), sheen: p(1, 0.75, 1), sheenRoughness: p(0.65, 0.4, 0.9) },
  },
  "leather.matte": {
    id: "leather.matte",
    family: "leather",
    finish: "matte-worn",
    props: { metalness: p(0, 0, 0), roughness: p(0.62, 0.35, 0.85), clearcoat: p(0.08, 0, 0.3), clearcoatRoughness: p(0.45, 0.2, 0.8) },
  },
  "metal.steel-polished": {
    id: "metal.steel-polished",
    family: "metal",
    finish: "polished",
    props: { metalness: p(1, 1, 1), roughness: p(0.12, 0.03, 0.25), anisotropy: p(0, 0, 0.15) },
  },
  "metal.steel-brushed": {
    id: "metal.steel-brushed",
    family: "metal",
    finish: "brushed",
    props: { metalness: p(1, 1, 1), roughness: p(0.35, 0.2, 0.55), anisotropy: p(0.85, 0.5, 1) },
  },
  "metal.aluminum": {
    id: "metal.aluminum",
    family: "metal",
    finish: "satin",
    props: { metalness: p(1, 1, 1), roughness: p(0.3, 0.15, 0.55), anisotropy: p(0.2, 0, 0.8) },
  },
  "metal.copper": {
    id: "metal.copper",
    family: "metal",
    finish: "polished-or-aged",
    props: { metalness: p(1, 1, 1), roughness: p(0.28, 0.08, 0.65) },
  },
  "metal.brass": {
    id: "metal.brass",
    family: "metal",
    finish: "polished-or-aged",
    props: { metalness: p(1, 1, 1), roughness: p(0.3, 0.1, 0.65) },
  },
  "metal.gold": {
    id: "metal.gold",
    family: "metal",
    finish: "polished",
    props: { metalness: p(1, 1, 1), roughness: p(0.22, 0.08, 0.45) },
  },
  "coating.painted-metal": {
    id: "coating.painted-metal",
    family: "coating",
    finish: "gloss-or-satin",
    props: { metalness: p(0, 0, 0.1), roughness: p(0.45, 0.2, 0.7), clearcoat: p(0.75, 0, 1), clearcoatRoughness: p(0.12, 0.02, 0.35), ior: p(1.5, 1.35, 1.65) },
    note: "Intact paint/binder is dielectric; chipped metal needs a metalnessMap mask.",
  },
  "plastic.glossy": {
    id: "plastic.glossy",
    family: "plastic",
    finish: "glossy",
    props: { metalness: p(0, 0, 0), roughness: p(0.28, 0.12, 0.5), clearcoat: p(0.2, 0, 0.6), clearcoatRoughness: p(0.18, 0.05, 0.4), ior: p(1.5, 1.4, 1.65) },
  },
  "plastic.matte": {
    id: "plastic.matte",
    family: "plastic",
    finish: "matte",
    props: { metalness: p(0, 0, 0), roughness: p(0.68, 0.48, 0.88), ior: p(1.5, 1.4, 1.65) },
  },
  "rubber.matte": {
    id: "rubber.matte",
    family: "rubber",
    finish: "matte",
    props: { metalness: p(0, 0, 0), roughness: p(0.88, 0.68, 1), ior: p(1.48, 1.4, 1.55) },
  },
  "wood.unfinished": {
    id: "wood.unfinished",
    family: "wood",
    finish: "unfinished",
    props: { metalness: p(0, 0, 0), roughness: p(0.72, 0.5, 0.95), anisotropy: p(0.12, 0, 0.4) },
  },
  "wood.varnished": {
    id: "wood.varnished",
    family: "wood",
    finish: "varnished",
    props: { metalness: p(0, 0, 0), roughness: p(0.42, 0.25, 0.65), clearcoat: p(0.75, 0.35, 1), clearcoatRoughness: p(0.16, 0.04, 0.35), ior: p(1.5, 1.4, 1.6) },
  },
  "stone.natural": {
    id: "stone.natural",
    family: "stone",
    finish: "rough-or-polished",
    props: { metalness: p(0, 0, 0), roughness: p(0.78, 0.25, 1), clearcoat: p(0, 0, 0.35) },
  },
  "ceramic.glazed": {
    id: "ceramic.glazed",
    family: "ceramic",
    finish: "glossy",
    props: { metalness: p(0, 0, 0), roughness: p(0.26, 0.1, 0.5), clearcoat: p(0.7, 0.4, 1), clearcoatRoughness: p(0.12, 0.02, 0.3), ior: p(1.5, 1.4, 1.65) },
  },
  "glass.clear": {
    id: "glass.clear",
    family: "glass",
    finish: "polished",
    props: { metalness: p(0, 0, 0), roughness: p(0.05, 0, 0.18), transmission: p(1, 0.85, 1), ior: p(1.5, 1.45, 1.55) },
    note: "Use opacity 1 with transmission; derive thickness from geometry scale.",
  },
  "glass.frosted": {
    id: "glass.frosted",
    family: "glass",
    finish: "rough-transmissive",
    props: { metalness: p(0, 0, 0), roughness: p(0.52, 0.3, 0.8), transmission: p(0.85, 0.6, 1), ior: p(1.5, 1.45, 1.55) },
  },
  "gemstone.quartz": {
    id: "gemstone.quartz",
    family: "gemstone",
    finish: "polished",
    props: { metalness: p(0, 0, 0), roughness: p(0.06, 0.01, 0.2), transmission: p(0.9, 0.5, 1), ior: p(1.54, 1.45, 1.7), dispersion: p(0, 0, 0.3) },
  },
} as const satisfies Record<string, Omit<MaterialPrior, "id"> & { id: string }>

export type PbrMaterialId = keyof typeof PBR_MATERIALS

export function pbrPrior(id: PbrMaterialId): MaterialPrior {
  return PBR_MATERIALS[id]
}

export interface MaterialAuditFinding {
  severity: "error" | "warn"
  code: "color-space" | "legal-range" | "transmission-opacity" | "prior-range"
  property: string
  message: string
}

export interface MaterialAuditResult {
  ok: boolean
  name: string
  priorId?: PbrMaterialId
  findings: MaterialAuditFinding[]
}

const isPbrMaterial = (mat: THREE.Material): mat is THREE.MeshStandardMaterial =>
  (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true

// GLTFLoader and Node's checker can load different module builds of Three.
const isTexture = (value: unknown): value is THREE.Texture => (value as THREE.Texture | null)?.isTexture === true

/**
 * Audit a Three.js material against the Three.js/glTF PBR contract and an optional material prior.
 * Errors flag broken renderer contracts (wrong texture colorSpace, out-of-range scalar, opacity < 1
 * on transmissive glass); warnings flag scalar values outside the named material's physical prior.
 */
export function auditMaterial(mat: THREE.Material, priorId?: PbrMaterialId): MaterialAuditResult {
  const findings: MaterialAuditFinding[] = []
  const rec = mat as unknown as Record<string, unknown>

  for (const slot of PBR_TEXTURE_CONTRACT.colorMaps) {
    const tex = rec[slot]
    if (isTexture(tex) && tex.colorSpace !== THREE.SRGBColorSpace) {
      findings.push({
        severity: "error",
        code: "color-space",
        property: slot,
        message: `${slot} uses "${tex.colorSpace || "empty"}" instead of SRGBColorSpace`,
      })
    }
  }

  for (const slot of PBR_TEXTURE_CONTRACT.dataMaps) {
    const tex = rec[slot]
    if (isTexture(tex) && tex.colorSpace !== THREE.NoColorSpace) {
      findings.push({
        severity: "error",
        code: "color-space",
        property: slot,
        message: `${slot} is a mathematical data map and must use NoColorSpace (got "${tex.colorSpace}")`,
      })
    }
  }

  if (isPbrMaterial(mat)) {
    for (const [prop, [min, max]] of Object.entries(PBR_LEGAL_RANGES) as [PbrProperty, Range][]) {
      const value = rec[prop]
      if (typeof value !== "number") continue
      if (!Number.isFinite(value) || value < min || value > max) {
        findings.push({
          severity: "error",
          code: "legal-range",
          property: prop,
          message: `${prop}=${value} is outside legal Three.js range [${min}, ${max}]`,
        })
      }
    }

    if ("transmission" in mat && typeof mat.transmission === "number" && mat.transmission > 0 && mat.opacity < 1) {
      findings.push({
        severity: "error",
        code: "transmission-opacity",
        property: "opacity",
        message: `transmissive material (transmission=${mat.transmission}) should use opacity=1 (got ${mat.opacity})`,
      })
    }

    if (priorId) {
      const prior = PBR_MATERIALS[priorId]
      for (const [prop, spec] of Object.entries(prior.props) as [PbrProperty, PriorProp][]) {
        const value = rec[prop]
        if (typeof value !== "number") continue
        // On MeshStandardMaterial, MeshPhysicalMaterial-only props aren't present; skip untouched defaults on physical.
        const [min, max] = spec.range
        if (value < min || value > max) {
          findings.push({
            severity: "warn",
            code: "prior-range",
            property: prop,
            message: `${prop}=${value} is outside ${priorId} prior range [${min}, ${max}] (default ${spec.default})`,
          })
        }
      }
    }
  }

  return {
    ok: findings.every((f) => f.severity !== "error"),
    name: mat.name || mat.type,
    priorId,
    findings,
  }
}

// A dressed group can instance the same materials hundreds of times. Report each contract once.
export function auditMeshes(root: THREE.Object3D) {
  const seen = new Set<THREE.Material>()
  const findings: string[] = []
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (seen.has(m)) continue
      seen.add(m)
      const report = auditMaterial(m)
      for (const issue of report.findings) findings.push(`${obj.name}/${report.name} [${issue.code}] ${issue.message}`)
    }
  })
  return findings
}
