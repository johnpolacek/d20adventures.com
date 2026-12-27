// Who fights in a staged battle, and with what: read from its scene and encounter, and from the characters' own sheets.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { type Attack, attacksOf } from "@d20/gm-core/sheet/attack"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { Side } from "@d20/gm-core/sheet/sides"
import { spellcastingOf } from "@d20/gm-core/sheet/spells"
import { combatStatsOf } from "@d20/gm-core/sheet/stat-block"
import { spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import { spellById } from "@d20/srd/spells"
import { attackWeapon, type WeaponId } from "@d20/stage/figures/armory"
import type { HandGear } from "@d20/stage/figures/fight"
import { SCENE_FILES, STAGINGS } from "@d20/stage/sets"
import { parse } from "yaml"
import { blockEquipment, stageEquipment } from "@/apps/desktop/src/stage-equipment"

export interface Blow {
  name: string
  bonus: number
}
export interface FighterKit {
  side: "party" | "foe"
  armorClass: number
  gear?: HandGear
  /** The weapon in hand as the fight begins. */
  ready?: WeaponId
  melee?: Blow
  ranged?: Blow
  /** A spell cast at someone, by its id. */
  spell?: Blow & { id: string }
}

interface Character {
  type?: string
  sheet?: Sheet
  statBlock?: string
}

/** The fighters by cast id. Null for a staging with no foes, where there is no fight. */
export async function fightOf(name: string): Promise<Record<string, FighterKit> | null> {
  const [adventure, staging] = name.split("/")
  const scenes = (await SCENE_FILES[adventure]?.()) as Record<string, { staging: string; party: string[] }> | undefined
  const [encounter, scene] = Object.entries(scenes ?? {}).find(([, s]) => s.staging === staging) ?? []
  if (!encounter || !scene) return null
  const staged = (await STAGINGS[name]()) as { set: string; cast: { id: string }[] }
  const setting = join(process.cwd(), "content/settings", staged.set.split("/")[0])
  const own = join(setting, "adventures", adventure)

  // The encounter marks an NPC who is with the heroes or in no one's fight. One it does not mark is a foe.
  const page = join(own, "encounters", `${encounter}.md`)
  if (!existsSync(page)) return null
  const npcs = (parse(readFileSync(page, "utf8").split(/^---$/m)[1]).npcs ?? []) as { id: string; side?: Side }[]
  const sideOf = (id: string) => {
    if (scene.party.includes(id)) return "party"
    const npc = npcs.find((n) => n.id === id)
    return npc && (npc.side ?? "foe")
  }
  // Heroes who play in several adventures keep their sheets in Welcome to Kordavos.
  const folders = [join(own, "characters"), join(own, "npcs"), join(setting, "npcs"), join(setting, "adventures/welcome-to-kordavos/characters")]
  const kits: Record<string, FighterKit> = {}
  for (const { id } of staged.cast) {
    const side = sideOf(id)
    const file = folders.map((f) => join(f, `${id}.json`)).find(existsSync)
    if (!file || (side !== "party" && side !== "foe")) continue
    kits[id] = kitOf(JSON.parse(readFileSync(file, "utf8")), side)
  }
  return Object.values(kits).some((k) => k.side === "foe") ? kits : null
}

function kitOf(character: Character, side: FighterKit["side"]): FighterKit {
  const attacks = attacksOf(character)
  const blow = (a: Attack | undefined) => a && { name: a.name, bonus: a.bonus }
  const melee = attacks.find((a) => a.kind !== "ranged")
  // One the armory has no model for is left out.
  const ranged = attacks.find((a) => a.kind === "ranged" && attackWeapon(a.name))
  const known = [...(character.sheet?.cantrips ?? []), ...(character.sheet?.spells ?? [])]
  const thrown = known.find((id) => ["bolt", "beam"].includes(spellVisualEffect(id)?.kind ?? ""))
  return {
    side,
    armorClass: combatStatsOf(character)?.armorClass ?? 10,
    gear: character.sheet ? stageEquipment(character.sheet) : blockEquipment(character.statBlock),
    ready: attackWeapon(attacks[0]?.name),
    melee: blow(melee),
    ranged: blow(ranged),
    spell: thrown ? { id: thrown, name: spellById.get(thrown)?.name ?? thrown, bonus: spellcastingOf(character)?.attackBonus ?? 0 } : undefined,
  }
}
