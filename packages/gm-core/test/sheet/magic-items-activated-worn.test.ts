import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import type { Featured } from "../../src/sheet/class-rules"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { itemActiveFlySpeed, itemActiveSpeedMultiplier, itemAttackDefenseModes, itemSaveModes } from "../../src/sheet/item-effects"
import { activateItem } from "../../src/sheet/item-spend"
import { chargesOf, itemSpellsOf } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import { longRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet

const falls =
  (...dice: number[]) =>
  () => {
    if (!dice.length) throw new Error("No die left to roll.")
    return dice.shift() as number
  }

const pc = (id: string, sheet: Sheet, hitPoints: number): Featured & { hitPoints: number } => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  type: "pc",
  sheet,
  hitPoints,
})

describe("SRD 5.2.1 Activated Worn & Mobility Items (Batch 6A)", () => {
  it("Boots of Speed, Winged Boots, Wings of Flying, Broom of Flying, and Carpet of Flying grant speed & flying", () => {
    // Boots of Speed: 2x speed, toggle off, 10 min/Long Rest
    const boots = pc("lyra", { ...lyra, items: [{ id: "boots-of-speed", attuned: true }] }, 6)
    const fast = activateItem({ characters: [boots], actorId: "lyra", itemId: "boots-of-speed", roll: falls() })
    assert.equal(itemActiveSpeedMultiplier(fast.characters[0]), 2)
    const off = activateItem({ characters: fast.characters, actorId: "lyra", itemId: "boots-of-speed", roll: falls() })
    assert.equal(itemActiveSpeedMultiplier(off.characters[0]), 1)
    assert.equal(itemLabel(magicItemById.get("boots-of-speed")!), "run")

    // Winged Boots: 4 charges, 1 charge -> 30 ft Fly Speed, regains 1d4 at dawn
    const wb = pc("lyra", { ...lyra, items: [{ id: "winged-boots", attuned: true }] }, 6)
    const wbFly = activateItem({ characters: [wb], actorId: "lyra", itemId: "winged-boots", roll: falls() })
    assert.equal(itemActiveFlySpeed(wbFly.characters[0]), 30)
    assert.equal(chargesOf(wbFly.characters[0].sheet!.items![0])?.left, 3)
    assert.equal(itemLabel(magicItemById.get("winged-boots")!), "run")

    // Wings of Flying (60 ft), Broom of Flying (50 ft / 30 ft heavy), Carpet of Flying (80/60/40/30 ft)
    const wof = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "wings-of-flying", attuned: true }] }, 6)], actorId: "lyra", itemId: "wings-of-flying", roll: falls() })
    assert.equal(itemActiveFlySpeed(wof.characters[0]), 60)
    const broom = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "broom-of-flying", attuned: true }] }, 6)], actorId: "lyra", itemId: "broom-of-flying", roll: falls() })
    assert.equal(itemActiveFlySpeed(broom.characters[0]), 50)
    const carpet = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "carpet-of-flying" }] }, 6)], actorId: "lyra", itemId: "carpet-of-flying", mode: "3x5", roll: falls() })
    assert.equal(itemActiveFlySpeed(carpet.characters[0]), 80)
  })

  it("Cloak of Arachnida, Cloak of Invisibility, Cloak of the Bat, and Gloves of Missile Snaring run in full", () => {
    const arach: Sheet = { ...lyra, items: [{ id: "cloak-of-arachnida", attuned: true }] }
    assert.ok(deriveSheet(arach).resistances.includes("poison"))
    assert.equal(deriveSheet(arach).speeds.climb, 30)
    assert.ok(itemSpellsOf(arach).some((s) => s.spell === "web" && s.saveDc === 13))
    const webUse = activateItem({ characters: [pc("lyra", arach, 6)], actorId: "lyra", itemId: "cloak-of-arachnida", roll: falls() })
    assert.equal(webUse.problem, undefined)
    assert.equal(itemLabel(magicItemById.get("cloak-of-arachnida")!), "run")

    const ci = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "cloak-of-invisibility", attuned: true }] }, 6)], actorId: "lyra", itemId: "cloak-of-invisibility", roll: falls() })
    assert.ok(ci.characters[0].conditions?.some((c) => c.id === "invisible"))
    assert.equal(chargesOf(ci.characters[0].sheet!.items![0])?.left, 2)

    const bat = pc("lyra", { ...lyra, items: [{ id: "cloak-of-the-bat", attuned: true }] }, 6)
    const batFly = activateItem({ characters: [bat], actorId: "lyra", itemId: "cloak-of-the-bat", mode: "fly", roll: falls() })
    assert.equal(itemActiveFlySpeed(batFly.characters[0]), 40)
    const batForm = activateItem({ characters: [bat], actorId: "lyra", itemId: "cloak-of-the-bat", mode: "polymorph", roll: falls() })
    assert.equal((batForm.characters[0] as { shape?: { form: string } }).shape?.form, "bat")

    const gloves = activateItem({ characters: [pc("lyra", { ...lyra, abilityScores: { ...lyra.abilityScores, dex: 14 }, items: [{ id: "gloves-of-missile-snaring", attuned: true }] }, 6)], actorId: "lyra", itemId: "gloves-of-missile-snaring", roll: falls(7) })
    assert.ok(gloves.facts[0].includes("9")) // 7 + 2 Dex
    assert.equal(itemLabel(magicItemById.get("gloves-of-missile-snaring")!), "run")
  })

  it("Ring of Evasion, Invisibility, Spell Turning, the Ram, X-ray Vision, and Shooting Stars run in full", () => {
    const eva = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "ring-of-evasion", attuned: true }] }, 6)], actorId: "lyra", itemId: "ring-of-evasion", roll: falls() })
    assert.equal(chargesOf(eva.characters[0].sheet!.items![0])?.left, 2)

    const rInv = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "ring-of-invisibility", attuned: true }] }, 6)], actorId: "lyra", itemId: "ring-of-invisibility", roll: falls() })
    assert.ok(rInv.characters[0].conditions?.some((c) => c.id === "invisible"))
    const rVis = activateItem({ characters: rInv.characters, actorId: "lyra", itemId: "ring-of-invisibility", roll: falls() })
    assert.equal(rVis.characters[0].conditions, undefined)

    const rst: Sheet = { ...lyra, items: [{ id: "ring-of-spell-turning", attuned: true }] }
    assert.ok(itemSaveModes(rst, [], "spell").some((m) => m.mode === "advantage"))

    // Ring of the Ram: 2 charges -> +7 attack (roll 10 + 7 = 17 vs Ogre AC 11), 4d10 Force (4*5 = 20 damage!)
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    const ram = pc("lyra", { ...lyra, items: [{ id: "ring-of-the-ram", attuned: true }] }, 6)
    const ramHit = activateItem({ characters: [ram, ogre], actorId: "lyra", itemId: "ring-of-the-ram", targetId: "ogre", charges: 2, d20: falls(10), roll: falls(5, 5, 5, 5) })
    assert.equal(ramHit.characters[1].hitPoints, 39)
    assert.equal(chargesOf(ramHit.characters[0].sheet!.items![0])?.left, 1)

    // Ring of X-ray Vision: first use free, second use before Long Rest forces DC 15 Con save or 1 Exhaustion
    const xray = pc("lyra", { ...lyra, items: [{ id: "ring-of-x-ray-vision", attuned: true }] }, 6)
    const x1 = activateItem({ characters: [xray], actorId: "lyra", itemId: "ring-of-x-ray-vision", roll: falls() })
    assert.equal(x1.characters[0].conditions, undefined)
    const x2 = activateItem({ characters: x1.characters, actorId: "lyra", itemId: "ring-of-x-ray-vision", roll: falls(), d20: falls(2) })
    assert.ok(x2.characters[0].conditions?.some((c) => c.id === "exhaustion"))
    assert.deepEqual(sheetProblems(x2.characters[0].sheet!), [])

    // Ring of Shooting Stars: 1 charge -> 5d4 Radiant DC 15 Dex half
    const stars = pc("lyra", { ...lyra, items: [{ id: "ring-of-shooting-stars", attuned: true }] }, 6)
    const ss = activateItem({ characters: [stars, ogre], actorId: "lyra", itemId: "ring-of-shooting-stars", targetId: "ogre", charges: 1, roll: falls(2, 2, 2, 2, 2), d20: falls(2) })
    assert.equal(ss.characters[1].hitPoints, 49) // 59 - 10 Radiant
    assert.equal(itemLabel(magicItemById.get("ring-of-shooting-stars")!), "run")
  })

  it("Robe of Scintillating Colors, Robe of Stars, and Scarab of Protection run in full", () => {
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    // Robe of Scintillating Colors: 1 charge -> Disadvantage on attacks against wearer + DC 15 Wis or Stunned
    const rsc = pc("lyra", { ...lyra, items: [{ id: "robe-of-scintillating-colors", attuned: true }] }, 6)
    const dazzle = activateItem({ characters: [rsc, ogre], actorId: "lyra", itemId: "robe-of-scintillating-colors", targetId: "ogre", roll: falls(), d20: falls(2) })
    assert.ok(itemAttackDefenseModes(dazzle.characters[0]).some((m) => m.from === "Robe of Scintillating Colors"))
    assert.ok(dazzle.characters[1].conditions?.some((c) => c.id === "stunned"))
    assert.equal(itemLabel(magicItemById.get("robe-of-scintillating-colors")!), "run")

    // Robe of Stars: +1 saves, pluck star for level 5 Magic Missile (7d4+7 Force), Astral Plane toggle
    const rosSheet: Sheet = { ...lyra, items: [{ id: "robe-of-stars", attuned: true }] }
    assert.equal(deriveSheet(rosSheet).savingThrows.dex.bonus, deriveSheet(lyra).savingThrows.dex.bonus + 1)
    const mm = activateItem({ characters: [pc("lyra", rosSheet, 6), ogre], actorId: "lyra", itemId: "robe-of-stars", mode: "star", targetId: "ogre", roll: falls(2, 2, 2, 2, 2, 2, 2) })
    assert.equal(mm.characters[1].hitPoints, 38) // 59 - (14 + 7 = 21)
    assert.deepEqual(sheetProblems(mm.characters[0].sheet!), [])
    const rested = longRest(mm.characters[0] as Parameters<typeof longRest>[0], { roll: falls() })
    assert.equal(rested.character.sheet?.items?.[0].used, undefined)
    assert.equal(itemLabel(magicItemById.get("robe-of-stars")!), "run")

    // Scarab of Protection: +1 AC, Advantage vs spells, 12 charges (crumbles on last charge!)
    const scarabSheet: Sheet = { ...branka, items: [{ id: "scarab-of-protection", attuned: true, spent: 11 }] }
    assert.equal(deriveSheet(scarabSheet).armorClass, deriveSheet(branka).armorClass + 1)
    assert.ok(itemSaveModes(scarabSheet, [], "spell").some((m) => m.mode === "advantage"))
    const last = activateItem({ characters: [pc("branka", scarabSheet, 14)], actorId: "branka", itemId: "scarab-of-protection", roll: falls() })
    assert.equal(last.characters[0].sheet?.items, undefined)
    assert.equal(itemLabel(magicItemById.get("scarab-of-protection")!), "run")
  })
})
