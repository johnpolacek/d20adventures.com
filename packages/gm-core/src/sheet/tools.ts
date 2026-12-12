import type { AbilityId, SkillId } from "@d20/srd"
import { backgroundById } from "./house-backgrounds"
import { classLevels, totalLevel } from "./multiclass"
import { classById } from "@d20/srd/classes"
import { equipment, equipmentById } from "@d20/srd/equipment"
import type { Equipment } from "@d20/srd/schema/equipment"
import { skillById } from "@d20/srd/skills"
import type { Sheet } from "./sheet"

export type Tool = Extract<Equipment, { kind: "tool" }>

/**
 * Tool proficiencies and SRD 5.2.1 Tool checks (p. 93–94).
 *
 * Pure module with zero imports from `derive.ts` or `check.ts` so both can consume it cleanly without circularity.
 *
 * SRD 5.2.1 Tool Proficiency rule:
 * - Add Proficiency Bonus to any ability check you make that uses a tool you are proficient with.
 * - If you also have proficiency in a skill used with that check, you gain Advantage on the check too
 *   (Proficiency Bonus is never added twice unless Expertise applies to the skill).
 */

/** Every concrete SRD tool entry (excludes abstract parent groups like "gaming-set" and "musical-instrument"). */
export const allTools: readonly Tool[] = equipment.filter((entry): entry is Tool => entry.kind === "tool" && !entry.variants?.length)

/** Concrete tool lookup by SRD equipment id. */
export const toolById: ReadonlyMap<string, Tool> = new Map(allTools.map((tool) => [tool.id, tool]))

/** True when `id` is a concrete SRD tool equipment id (e.g. "thieves-tools", "lute", "dice-set"). */
export const isToolId = (id: string): boolean => toolById.has(id)

/** Resolve a tool kind id ("artisans-tools", "gaming-set", "musical-instrument", or a concrete tool id) to concrete tools. */
export function toolsOfKind(kindId: string): Tool[] {
  if (kindId === "artisans-tools") return allTools.filter((tool) => tool.group === "artisan")
  const entry = equipmentById.get(kindId)
  if (!entry || entry.kind !== "tool") return []
  if (entry.variants?.length) {
    return entry.variants.map((variantId) => toolById.get(variantId)).filter((t): t is Tool => !!t)
  }
  return [entry]
}

/**
 * All concrete tool proficiencies derived from a hero's sheet:
 * - Fixed background tool proficiency (e.g. Criminal → Thieves' Tools, Acolyte/Sage → Calligrapher's Supplies)
 * - Fixed class tool proficiencies (e.g. Rogue → Thieves' Tools, Druid → Herbalism Kit)
 * - Chosen or extra tool proficiencies on `sheet.toolProficiencies` (Soldier's Gaming Set, Bard's instruments, Monk's tool)
 * - Tool proficiencies taken via `sheet.advancements[].tools` (e.g. Skilled feat)
 */
export function toolProficienciesOf(sheet: Sheet): string[] {
  const found = new Set<string>()
  const bg = backgroundById.get(sheet.background)
  if (bg?.toolProficiency && "tool" in bg.toolProficiency && isToolId(bg.toolProficiency.tool)) {
    found.add(bg.toolProficiency.tool)
  }
  const entries = classLevels(sheet)
  for (const [index, entry] of entries.entries()) {
    const cls = classById.get(entry.id)
    // Starting class gives all fixed class tools; added classes give only their SRD multiclass fixed tools (e.g. Rogue's Thieves' Tools).
    const grants = index === 0 ? cls?.tools : cls?.multiclass.tools
    for (const grant of grants ?? []) {
      if ("tool" in grant && isToolId(grant.tool)) found.add(grant.tool)
    }
  }
  for (const id of sheet.toolProficiencies ?? []) {
    if (isToolId(id)) found.add(id)
  }
  const maxLevel = totalLevel(sheet)
  for (const adv of sheet.advancements ?? []) {
    if (adv.level > maxLevel) continue
    for (const id of adv.tools ?? []) {
      if (isToolId(id)) found.add(id)
    }
  }
  return [...found]
}

/** Whether a character physically carries a given SRD tool (`sheet.pack` for heroes). */
export function carriesTool(character: { sheet?: Sheet }, toolId: string): boolean {
  const pack = character.sheet?.pack
  if (!pack?.length) return false
  return pack.some((entry) => entry.kind === "equipment" && entry.id === toolId && (entry.count ?? 1) > 0)
}

/** All concrete SRD tools currently carried in a hero's `sheet.pack`. */
export function carriedToolsOf(sheet: Sheet | undefined): Tool[] {
  if (!sheet?.pack?.length) return []
  const seen = new Set<string>()
  const out: Tool[] = []
  for (const entry of sheet.pack) {
    if (entry.kind !== "equipment" || (entry.count ?? 1) <= 0 || seen.has(entry.id)) continue
    const tool = toolById.get(entry.id)
    if (!tool) continue
    seen.add(tool.id)
    out.push(tool)
  }
  return out
}

/** Default ability for a tool check: the tool's SRD ability (Dexterity for Thieves' Tools), or Dexterity as fallback. */
export const toolAbility = (toolId: string, override?: AbilityId): AbilityId => override ?? toolById.get(toolId)?.ability ?? "dex"

/** Display label for a tool check: "Thieves’ Tools" or "Thieves’ Tools (Sleight of Hand)" when paired with a skill. */
export function toolCheckName(toolId: string, skill?: SkillId): string {
  const toolName = toolById.get(toolId)?.name ?? toolId
  if (!skill) return toolName
  const skillName = skillById.get(skill)?.name ?? skill
  return `${toolName} (${skillName})`
}

/**
 * SRD 5.2.1 Skill + Tool Advantage synergy:
 * When proficient in BOTH the tool and the paired skill, the check gains Advantage.
 */
export function toolSynergyModes(
  toolProficiencies: readonly string[],
  skillProficient: boolean,
  toolId: string,
  skill?: SkillId
): { mode: "advantage"; from: string }[] {
  if (!skill || !skillProficient || !toolProficiencies.includes(toolId)) return []
  const toolName = toolById.get(toolId)?.name ?? toolId
  const skillName = skillById.get(skill)?.name ?? skill
  return [{ mode: "advantage", from: `${toolName} + ${skillName}` }]
}

/** Summary of a hero's proficient and carried tools for GM prompts (`Their Tools:`). */
export function toolPromptLines(sheet: Sheet | undefined): string[] {
  if (!sheet) return []
  const prof = new Set(toolProficienciesOf(sheet))
  const carried = new Set(carriedToolsOf(sheet).map((t) => t.id))
  const ids = [...new Set([...prof, ...carried])]
  if (!ids.length) return []
  return ids.map((id) => {
    const tool = toolById.get(id)
    const name = tool?.name ?? id
    const tags: string[] = []
    if (prof.has(id)) tags.push("proficient")
    tags.push(carried.has(id) ? "carried" : "not carried")
    const uses = tool?.utilize?.map((u) => `${u.action} (DC ${u.dc})`).join("; ")
    return `- ${id}: ${name} (${tags.join(", ")})${uses ? ` — ${uses}` : ""}`
  })
}
