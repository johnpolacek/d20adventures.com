import { isActive } from "@d20/gm-core/sheet/items"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { HandGear } from "@d20/stage/figures/fight"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { attackWeapon, isWeapon, type WeaponId } from "@d20/stage/figures/armory"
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

// The weapon a hero's reply is about to attack with, and whose it is: that of the first attack they roll for it, or of
// the roll it still waits on. The reply is told before its roll, so by the roll alone a sling's shot was told with a
// dagger in hand.
export function weaponOfReply(story: readonly StoryBeat[], beat: StoryBeat, waiting: (character: string) => string | undefined): { character: string; weapon: WeaponId } | null {
  if (beat.kind !== "action" || beat.by.step !== "reply" || beat.by.character !== beat.actor) return null
  const character = beat.actor
  const at = story.indexOf(beat)
  if (at < 0) return null
  for (const b of story.slice(at + 1)) {
    if (b.kind === "reply" && b.character === character) return null
    if (b.kind !== "roll" || b.character !== character || b.by.step !== "roll") continue
    const weapon = b.attack && !b.spell ? attackWeapon(b.check) : undefined
    return weapon ? { character, weapon } : null
  }
  const weapon = attackWeapon(waiting(character))
  return weapon ? { character, weapon } : null
}
