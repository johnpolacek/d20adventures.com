import { raisedTo } from "@d20/gm-core/sheet/milestone"
import { loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { toPCTemplate } from "@/lib/utils/character-mapping"
import type { PCTemplate } from "@/types/character"

export const COMBAT_DEMO_TITLE = "Last Stand in the Forgotten Temple"
export const COMBAT_DEMO_LEVEL = 3
export const COMBAT_DEMO_HERO_IDS = [
  "branka-stoneveil",
  "1749159962941",
  "thalbern",
  "1749307435667",
] as const

export const COMBAT_DEMO_HERO_IMAGE =
  "https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-27-2026/forgotten-temple-default.webp"

/**
 * The four level-3 heroes for the standalone web combat demo (Branka, Lyra, Thalbern and Poppen),
 * raised deterministically from the Kordavos premade sheets so the player commands the whole party.
 */
export function combatDemoParty(): PCTemplate[] {
  const { artifacts } = loadLocalWikiAdventureRuntime("realm-of-myr", "welcome-to-kordavos")
  const premades = artifacts.characterSheets.premadeCharacters
  return COMBAT_DEMO_HERO_IDS.map((id) => {
    const raw = premades[id]?.sheet
    const sheet = toPCTemplate(raw)
    if (!sheet) throw new Error(`Combat demo hero sheet not found: ${id}`)
    const raised = raisedTo({ ...sheet, controlledBy: "ai" as const }, COMBAT_DEMO_LEVEL)
    const { controlledBy: _drop, ...humanControlled } = raised as PCTemplate & { controlledBy?: "ai" }
    return humanControlled
  })
}
