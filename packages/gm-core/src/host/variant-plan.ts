import { z } from "zod"
import type { Llm } from "../ports"
import type { Stock3DFigure } from "./figures"

// Recolour rule vocabulary shared with asset-library/pipeline/variant.ts and apps/desktop/runtime/variant.py.
export const recolorRuleSchema = z.object({
  hue: z.tuple([z.number().min(0).max(360), z.number().min(0).max(360)]).optional(),
  minSat: z.number().min(0).max(1).optional(),
  lightness: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional(),
  shift: z.number().min(-180).max(180).optional(),
  sat: z.number().min(0.1).max(2.5).optional(),
  light: z.number().min(0.3).max(2.0).optional(),
  tint: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  strength: z.number().min(0).max(1).optional(),
  keepSkin: z.boolean().optional(),
  keepMetal: z.boolean().optional(),
  keepFace: z.boolean().optional(),
})

export type VariantRecolorRule = z.infer<typeof recolorRuleSchema>

export const variantPlanSchema = z.object({
  rules: z.array(recolorRuleSchema).min(1).max(4),
  facePrompt: z.string().trim().max(400).optional(),
  height: z.number().min(0.8).max(2.4).optional(),
})

export type VariantPlan = z.infer<typeof variantPlanSchema>

export type VariantHeroInfo = {
  name: string
  race?: string
  gender?: string
  archetype?: string
  appearance?: string
}

const ARCHETYPE_TINT: Record<string, string> = {
  ranger: "#35513b",
  druid: "#3b593c",
  wizard: "#2f3e6b",
  sorcerer: "#6b2a3e",
  warlock: "#442c57",
  cleric: "#6e5c3e",
  paladin: "#364b68",
  fighter: "#5c3430",
  barbarian: "#693828",
  rogue: "#2e323d",
  bard: "#6e2f4b",
  monk: "#6b5035",
}

const RACE_HEIGHT: Record<string, [number, number]> = {
  human: [1.8, 1.7],
  asterian: [1.8, 1.7],
  valkaran: [1.82, 1.72],
  elf: [1.85, 1.76],
  "half-elf": [1.8, 1.72],
  dwarf: [1.4, 1.34],
  halfling: [1.08, 1.04],
  gnome: [1.02, 0.98],
  "half-orc": [1.95, 1.84],
}

const FEMININE = /\b(female|woman|girl|she|her)\b/i

export function defaultHeightForHero(hero: Pick<VariantHeroInfo, "race" | "gender">, fallback = 1.75): number {
  const pair = RACE_HEIGHT[(hero.race ?? "").trim().toLowerCase()]
  if (!pair) return fallback
  return FEMININE.test(hero.gender ?? "") ? pair[1] : pair[0]
}

/** Deterministic zero-LLM fallback plan when the host's model is unavailable or returns an error. */
export function fallbackVariantPlan(hero: VariantHeroInfo, base: Pick<Stock3DFigure, "height">, recolorNote?: string): VariantPlan {
  const tint = ARCHETYPE_TINT[(hero.archetype ?? "").trim().toLowerCase()] ?? "#3b4e5c"
  return {
    rules: [{ tint, strength: 0.55, keepSkin: true, keepMetal: true, keepFace: true }],
    facePrompt: [hero.gender, hero.race, hero.archetype, recolorNote || hero.appearance].filter(Boolean).join(", ").slice(0, 380) || undefined,
    height: defaultHeightForHero(hero, base.height),
  }
}

/** Uses the host's LLM to turn a hero's appearance + optional host color cue into texture recolor rules. */
export async function planVariantFromHero(
  llm: Llm,
  hero: VariantHeroInfo,
  base: Pick<Stock3DFigure, "name" | "role" | "height">,
  recolorNote?: string
): Promise<VariantPlan> {
  const prompt = [
    "You are choosing subtle, grounded fantasy outfit recolor rules for a 3D character variant.",
    `Base 3D body: ${base.name} (${base.role}, ${base.height} m).`,
    `Target hero: ${hero.name}, ${[hero.gender, hero.race, hero.archetype].filter(Boolean).join(" ")}.`,
    hero.appearance ? `Appearance: ${hero.appearance}` : "",
    recolorNote?.trim() ? `Host color preference: ${recolorNote.trim()}` : "",
    "",
    "Return 1 to 3 recolor rules to tint the base outfit's cloth/leather to fit this hero.",
    "- Prefer muted earthy fantasy hex colors (#rrggbb) with `tint` and `strength` between 0.45 and 0.85 so shading and fabric grain stay natural.",
    "- Always set `keepSkin: true`, `keepMetal: true`, and `keepFace: true` so skin, armor metal, and the painted face are protected.",
    "- Optionally narrow a rule with `lightness` (e.g. [0.05, 0.45] for dark cloak/leather, [0.4, 0.85] for tunic/trim) or `hue` bands.",
    "- Provide a concise `facePrompt` describing only the hero's face, hair, expression, and age for a close-up studio portrait.",
    `- Set \`height\` in metres appropriate for a ${hero.race || "Human"} (default ${defaultHeightForHero(hero, base.height)}).`,
  ]
    .filter(Boolean)
    .join("\n")

  try {
    const { object } = await llm.generateObject({
      prompt,
      schema: variantPlanSchema,
    })
    const parsed = variantPlanSchema.safeParse(object)
    if (parsed.success) {
      return {
        ...parsed.data,
        rules: parsed.data.rules.map((r) => ({
          ...r,
          keepSkin: r.keepSkin ?? true,
          keepMetal: r.keepMetal ?? true,
          keepFace: r.keepFace ?? true,
        })),
        height: parsed.data.height ?? defaultHeightForHero(hero, base.height),
      }
    }
  } catch {}
  return fallbackVariantPlan(hero, base, recolorNote)
}
