import { isActive } from "@d20/gm-core/sheet/items"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { HandGear } from "@d20/stage/figures/fight"
import { isWeapon, type WeaponId } from "@d20/stage/figures/armory"
import { type Sided, sideOf } from "@d20/gm-core/sheet/sides"
import { hasFled, isDown, isIncapacitated } from "@d20/gm-core/utils/turn-actors"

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

type Fighter = Sided & Parameters<typeof isDown>[0] & { id: string; sheet?: Sheet }

// Who stands ready while a fight is on, by cast id, each with the first weapon on their sheet, or null for one with
// none. Bystanders, the fallen and those who cannot act do not.
export function fighters(characters: readonly Fighter[], castOf: (id: string) => string | undefined): Map<string, WeaponId | null> {
  const out = new Map<string, WeaponId | null>()
  for (const c of characters) {
    const id = castOf(c.id)
    if (!id || sideOf(c) === "none" || hasFled(c) || isDown(c) || isIncapacitated(c)) continue
    out.set(id, c.sheet?.weapons?.find(isWeapon) ?? null)
  }
  return out
}
