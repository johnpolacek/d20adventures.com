import { blockOf, DEFAULT_STAT_BLOCK } from "@d20/gm-core/sheet/blocks"
import { isActive } from "@d20/gm-core/sheet/items"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { HandGear } from "@d20/stage/figures/fight"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { attackWeapon, isWeapon, rangedWeapon, throwable, type WeaponId } from "@d20/stage/figures/armory"
import { kitOf } from "@d20/stage/figures/kits"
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

// What an NPC with no sheet fights with, from its stat block: the weapons its attacks are named for, the one it closes
// with first and those it throws or shoots after, and a shield. Undefined for a beast, or anyone who has neither. A
// Commoner, which a guest or a servant is by default, takes up a club only to strike with it. `own` is what the figure
// itself is armed with (@d20/stage/figures/kits), and wins: a Tough whose story gives them a dagger draws the dagger.
export function blockEquipment(statBlock: string | undefined, own?: readonly WeaponId[]): HandGear | undefined {
  const block = statBlock && statBlock !== DEFAULT_STAT_BLOCK ? blockOf({ type: "npc", statBlock }) : undefined
  if (!block) return own?.length ? { weapons: [...own], shield: false, fromBlock: true } : undefined
  const named = (block.actions ?? []).flatMap((a) => (a.attack && attackWeapon(a.name)) || [])
  const last = (id: WeaponId) => (rangedWeapon(id) ? 2 : throwable(id) ? 1 : 0)
  const weapons = own?.length ? [...own] : [...new Set(named)].sort((a, b) => last(a) - last(b))
  const shield = !!block.gear?.some((g) => g.id === "shield")
  return weapons.length || shield ? { ...(weapons.length ? { weapons } : {}), shield, fromBlock: true } : undefined
}

// What a cast member's figure is armed with of its own, when its story says otherwise than its block does.
export const ownWeapons = (cast: readonly { id: string; figure?: { model: string } }[], id: string) => kitOf(cast.find((c) => c.id === id)?.figure?.model, id)?.weapons

type Fighter = Sided & Parameters<typeof isDown>[0] & { id: string; sheet?: Sheet; statBlock?: string; armedWeapon?: string }

// Who stands ready while a fight is on, by cast id, each with their currently armed weapon or the first weapon on
// their sheet, their figure or their stat block, or null for one with none. Bystanders, the fallen and those who cannot act do not.
export function fighters(characters: readonly Fighter[], castOf: (id: string) => string | undefined, ownOf: (cast: string) => readonly WeaponId[] | undefined = () => undefined): Map<string, WeaponId | null> {
  const out = new Map<string, WeaponId | null>()
  for (const c of characters) {
    const id = castOf(c.id)
    if (!id || sideOf(c) === "none" || hasFled(c) || isDown(c) || isIncapacitated(c)) continue
    const carried = c.sheet ? c.sheet.weapons : blockEquipment(c.statBlock, ownOf(id))?.weapons
    const armed = c.armedWeapon && isWeapon(c.armedWeapon) && (!carried?.length || carried.includes(c.armedWeapon)) ? c.armedWeapon : undefined
    out.set(id, armed ?? carried?.find(isWeapon) ?? null)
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
