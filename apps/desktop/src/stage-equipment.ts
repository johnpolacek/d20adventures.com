import { isActive } from "@d20/gm-core/sheet/items"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { HandGear } from "@d20/stage/figures/fight"

// The figures already wear their outfits. Keep the experimental body layers in the Asset Library.
export function stageEquipment(sheet: Sheet): HandGear {
  const weapons = sheet.weapons ?? []
  const gear: HandGear = { weapons, shield: sheet.shield }
  for (const owned of sheet.items ?? []) {
    if (!isActive(sheet, owned)) continue
    const { id, base } = owned
    const slot = base ?? (id === "staff-of-the-magi" ? "quarterstaff" : undefined)
    if (!slot || (slot !== "shield" && !weapons.includes(slot))) continue
    gear.enchanted ??= {}
    gear.enchanted[slot] = id
    if (slot === "shield") gear.shieldStyle = id === "spellguard-shield" ? "kite" : "heater"
  }
  return gear
}
