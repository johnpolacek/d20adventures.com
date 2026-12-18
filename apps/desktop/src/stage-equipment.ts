import { isActive } from "@d20/gm-core/sheet/items"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { equipment } from "@d20/srd/equipment"
import type { HandGear } from "@d20/stage/figures/fight"
import { amulets, cloaks } from "@d20/stage/figures/outfit"

// The creator keeps starting packs by their published names. Inventory changes use SRD ids.
const packs = equipment.filter(item => item.id === "backpack" || (item.kind === "pack" && item.contents.some(c => c.item === "backpack")))
export function stageEquipment(sheet: Sheet, starting: readonly { name: string }[] = []): HandGear {
  const active = (sheet.items ?? []).filter(owned => isActive(sheet, owned))
  const weapons = sheet.weapons ?? []
  const gear: HandGear = { armor: sheet.armor, weapons, shield: sheet.shield }
  const worn = new Set(sheet.pack?.filter(i => i.kind === "equipment").map(i => i.id))
  const pack = packs.some(item => worn.has(item.id) || starting.some(i => i.name === item.name))
  const quiver = worn.has("quiver") || starting.some(i => i.name === "Quiver") || weapons.some(id => id === "shortbow" || id === "longbow")
  gear.back = pack && quiver ? "both" : pack ? "pack" : quiver ? "quiver" : undefined
  for (const { id, base } of active) {
    if (Object.hasOwn(cloaks, id)) gear.cloak = id as keyof typeof cloaks
    if (Object.hasOwn(amulets, id)) gear.amulet = id as keyof typeof amulets
    if (base || id === "staff-of-the-magi") {
      gear.enchanted ??= {}
      gear.enchanted[base ?? "quarterstaff"] = id
    }
    if (base === "shield") gear.shieldStyle = id === "spellguard-shield" ? "kite" : "heater"
  }
  return gear
}
