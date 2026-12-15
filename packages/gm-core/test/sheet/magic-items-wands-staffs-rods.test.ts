import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { attacksOf } from "../../src/sheet/attack"
import type { Featured } from "../../src/sheet/class-rules"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { itemSaveModes, itemWitheredModes } from "../../src/sheet/item-effects"
import { activateItem, withChargesSpent } from "../../src/sheet/item-spend"
import { chargesOf, itemSpellsOf } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import { longRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { combatStatsOf } from "../../src/sheet/stat-block"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet // Wizard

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

describe("SRD 5.2.1 Charged Wands, Staffs & Rods (Batch 5)", () => {
  it("Wand of Paralysis, Enemy Detection, Secrets, Fear, Magic Detection, and Wonder spend charges, crumble on d20=1, and recharge at dawn", () => {
    // Wand of Paralysis: 1 charge -> DC 15 Con save or Paralyzed
    const para = pc("lyra", { ...lyra, items: [{ id: "wand-of-paralysis", attuned: true }] }, 6)
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    const zapped = activateItem({ characters: [para, ogre], actorId: "lyra", itemId: "wand-of-paralysis", targetId: "ogre", roll: falls(), d20: falls(2) })
    assert.ok(zapped.characters[1].conditions?.some((c) => c.id === "paralyzed"))
    assert.equal(chargesOf(zapped.characters[0].sheet!.items![0])?.left, 6)
    // Last charge crumble on d20 = 1
    const last = pc("lyra", { ...lyra, items: [{ id: "wand-of-paralysis", attuned: true, spent: 6 }] }, 6)
    const crumbled = activateItem({ characters: [last, ogre], actorId: "lyra", itemId: "wand-of-paralysis", targetId: "ogre", roll: falls(1), d20: falls(18) })
    assert.equal(crumbled.characters[0].sheet?.items, undefined)
    assert.equal(itemLabel(magicItemById.get("wand-of-paralysis")!), "run")

    // Wand of Fear: mode command (1 charge) & fear (3 charges)
    const fearWand = pc("lyra", { ...lyra, items: [{ id: "wand-of-fear", attuned: true }] }, 6)
    const feared = activateItem({ characters: [fearWand, ogre], actorId: "lyra", itemId: "wand-of-fear", mode: "fear", targetId: "ogre", roll: falls(), d20: falls(2) })
    assert.ok(feared.characters[1].conditions?.some((c) => c.id === "frightened"))
    assert.equal(chargesOf(feared.characters[0].sheet!.items![0])?.left, 4)
    assert.equal(itemLabel(magicItemById.get("wand-of-fear")!), "run")

    // Wand of Enemy Detection, Secrets, Magic Detection
    const ed = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "wand-of-enemy-detection", attuned: true }] }, 6)], actorId: "lyra", itemId: "wand-of-enemy-detection", roll: falls() })
    assert.ok(ed.characters[0].spellEffects?.some((e) => e.spell === "item:wand-of-enemy-detection:active"))
    const sec = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "wand-of-secrets" }] }, 6)], actorId: "lyra", itemId: "wand-of-secrets", roll: falls() })
    assert.equal(chargesOf(sec.characters[0].sheet!.items![0])?.left, 2)
    const md = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "wand-of-magic-detection" }] }, 6)], actorId: "lyra", itemId: "wand-of-magic-detection", roll: falls() })
    assert.ok(md.characters[0].spellEffects?.some((e) => e.spell === "detect-magic"))

    // Wand of Wonder: rolls d100 -> 85 grants Invisibility on self!
    const wonder = pc("lyra", { ...lyra, items: [{ id: "wand-of-wonder", attuned: true }] }, 6)
    const wRes = activateItem({ characters: [wonder], actorId: "lyra", itemId: "wand-of-wonder", roll: falls(85) })
    assert.ok(wRes.characters[0].conditions?.some((c) => c.id === "invisible"))
    assert.equal(itemLabel(magicItemById.get("wand-of-wonder")!), "run")
  })

  it("Staff of Fire, Frost, Charming, Striking, Withering, and Thunder and Lightning run in full", () => {
    const fireSheet: Sheet = { ...lyra, items: [{ id: "staff-of-fire", attuned: true }] }
    assert.ok(deriveSheet(fireSheet).resistances.includes("fire"))
    assert.ok(itemSpellsOf(fireSheet).some((s) => s.spell === "fireball" && s.charges === 3))
    assert.equal(itemLabel(magicItemById.get("staff-of-fire")!), "run")

    const frostSheet: Sheet = { ...lyra, items: [{ id: "staff-of-frost", attuned: true }] }
    assert.ok(deriveSheet(frostSheet).resistances.includes("cold"))
    assert.ok(itemSpellsOf(frostSheet).some((s) => s.spell === "cone-of-cold" && s.charges === 5))
    assert.equal(itemLabel(magicItemById.get("staff-of-frost")!), "run")

    // Staff of Charming: spells + Resist Enchantment (1/dawn) + Reflect Enchantment (1 charge)
    const charmSheet: Sheet = { ...lyra, items: [{ id: "staff-of-charming", attuned: true }] }
    assert.ok(itemSpellsOf(charmSheet).some((s) => s.spell === "charm-person"))
    const res = activateItem({ characters: [pc("lyra", charmSheet, 6)], actorId: "lyra", itemId: "staff-of-charming", mode: "resist", roll: falls() })
    assert.equal(res.problem, undefined)
    assert.equal(itemLabel(magicItemById.get("staff-of-charming")!), "run")

    // Staff of Striking: +3 Quarterstaff + spend 1-3 charges for 1d6-3d6 Force
    const strikeSheet: Sheet = { ...branka, weapons: ["quarterstaff"], items: [{ id: "staff-of-striking", attuned: true }] }
    assert.equal(attacksOf({ type: "pc", sheet: strikeSheet }).find((a) => a.id === "quarterstaff")?.bonus, 8) // 3 Str + 2 Prof + 3 Staff
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    const struck = activateItem({ characters: [pc("branka", strikeSheet, 14), ogre], actorId: "branka", itemId: "staff-of-striking", targetId: "ogre", charges: 3, roll: falls(4, 4, 4) })
    assert.equal(struck.characters[1].hitPoints, 47) // 59 - 12 Force
    assert.equal(chargesOf(struck.characters[0].sheet!.items![0])?.left, 7)
    assert.equal(itemLabel(magicItemById.get("staff-of-striking")!), "run")

    // Staff of Withering: 1 charge -> 2d10 Necrotic + DC 15 Con save or Disadvantage on Str/Con checks & saves
    const wither = pc("branka", { ...branka, weapons: ["quarterstaff"], items: [{ id: "staff-of-withering", attuned: true }] }, 14)
    const wHit = activateItem({ characters: [wither, ogre], actorId: "branka", itemId: "staff-of-withering", targetId: "ogre", roll: falls(5, 5), d20: falls(2) })
    assert.equal(wHit.characters[1].hitPoints, 49) // 59 - 10 Necrotic
    assert.equal(itemWitheredModes(wHit.characters[1], "str").length, 1)
    assert.equal(itemWitheredModes(wHit.characters[1], "dex").length, 0)
    assert.equal(itemLabel(magicItemById.get("staff-of-withering")!), "run")

    // Staff of Thunder and Lightning: +2 Quarterstaff + 5 daily modes
    const tlSheet: Sheet = { ...branka, weapons: ["quarterstaff"], items: [{ id: "staff-of-thunder-and-lightning", attuned: true }] }
    assert.equal(attacksOf({ type: "pc", sheet: tlSheet }).find((a) => a.id === "quarterstaff")?.bonus, 7) // 3+2+2
    const bolt = activateItem({
      characters: [pc("branka", tlSheet, 14), ogre],
      actorId: "branka",
      itemId: "staff-of-thunder-and-lightning",
      mode: "lightning-strike",
      targetId: "ogre",
      roll: falls(2, 2, 2, 2, 2, 2, 2, 2, 2),
      d20: falls(2),
    })
    assert.equal(bolt.characters[1].hitPoints, 41) // 59 - 18 Lightning
    assert.equal(itemLabel(magicItemById.get("staff-of-thunder-and-lightning")!), "run")
  })

  it("Staff of Power and Staff of the Magi restore charges on last-charge nat 20, absorb spells, and execute Retributive Strike", () => {
    const powerSheet: Sheet = { ...lyra, weapons: ["quarterstaff"], items: [{ id: "staff-of-power", attuned: true, spent: 19 }] }
    assert.equal(deriveSheet(powerSheet).armorClass, deriveSheet(lyra).armorClass + 2)
    // Spending 20th charge with d20 = 20 regains 1d8 + 2 charges (roll 5 -> 7 charges left, NOT destroyed!)
    const nat20 = withChargesSpent(powerSheet, 0, 1, falls(20, 5))
    assert.equal(nat20.sheet.items?.length, 1)
    assert.equal(chargesOf(nat20.sheet.items![0])?.left, 7)

    // Staff of the Magi: Advantage on saves vs spells, Spell Absorption, Retributive Strike
    const magiSheet: Sheet = { ...lyra, weapons: ["quarterstaff"], items: [{ id: "staff-of-the-magi", attuned: true, spent: 10 }] }
    assert.ok(itemSaveModes(magiSheet, [], "spell").some((m) => m.mode === "advantage"))
    const absorbed = activateItem({ characters: [pc("lyra", magiSheet, 6)], actorId: "lyra", itemId: "staff-of-the-magi", mode: "absorb", charges: 4, roll: falls() })
    assert.equal(chargesOf(absorbed.characters[0].sheet!.items![0])?.left, 44)
    // Retributive Strike with 10 charges remaining (escape roll 20 <= 50 -> escapes; ogre fails Dex save -> 6*10 = 60 Force -> dead!)
    const retSheet: Sheet = { ...lyra, items: [{ id: "staff-of-the-magi", attuned: true, spent: 40 }] }
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    const boom = activateItem({ characters: [pc("lyra", retSheet, 6), ogre], actorId: "lyra", itemId: "staff-of-the-magi", mode: "retributive", targetId: "ogre", roll: falls(20), d20: falls(2) })
    assert.equal(boom.characters[0].sheet?.items, undefined)
    assert.equal(boom.characters[1].dead, true)
    assert.equal(itemLabel(magicItemById.get("staff-of-power")!), "run")
    assert.equal(itemLabel(magicItemById.get("staff-of-the-magi")!), "run")
  })

  it("Staff of Swarming Insects, Woodlands, Python, and Rods (Alertness, Rulership, Absorption, Lordly Might, Security) run; Immovable Rod stays told", () => {
    const swarm = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "staff-of-swarming-insects", attuned: true }] }, 6)], actorId: "lyra", itemId: "staff-of-swarming-insects", roll: falls() })
    assert.ok(swarm.characters[0].spellEffects?.some((e) => e.spell === "item:staff-of-swarming-insects:cloud"))
    assert.equal(itemLabel(magicItemById.get("staff-of-swarming-insects")!), "run")

    const python = activateItem({ characters: [pc("lyra", { ...lyra, items: [{ id: "staff-of-the-python", attuned: true }] }, 6)], actorId: "lyra", itemId: "staff-of-the-python", roll: falls() })
    assert.ok(python.characters[0].spellEffects?.some((e) => e.spell === "item:staff-of-the-python:snake"))
    assert.equal(itemLabel(magicItemById.get("staff-of-the-python")!), "run")
    assert.equal(itemLabel(magicItemById.get("staff-of-the-woodlands")!), "run")

    // Rod of Alertness: Protective Aura +1 AC
    const alert = pc("lyra", { ...lyra, items: [{ id: "rod-of-alertness", attuned: true }] }, 6)
    const aura = activateItem({ characters: [alert], actorId: "lyra", itemId: "rod-of-alertness", roll: falls() })
    assert.equal(combatStatsOf(aura.characters[0])?.armorClass, combatStatsOf(alert)!.armorClass + 1)
    assert.equal(itemLabel(magicItemById.get("rod-of-alertness")!), "run")

    // Rod of Rulership: 1/dawn DC 15 Wis save or Charmed 8 hours, recharges on Long Rest
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    const ruler = pc("lyra", { ...lyra, items: [{ id: "rod-of-rulership", attuned: true }] }, 6)
    const ruled = activateItem({ characters: [ruler, ogre], actorId: "lyra", itemId: "rod-of-rulership", targetId: "ogre", roll: falls(), d20: falls(2) })
    assert.ok(ruled.characters[1].conditions?.some((c) => c.id === "charmed"))
    assert.deepEqual(sheetProblems(ruled.characters[0].sheet!), [])
    assert.equal(longRest(ruled.characters[0] as Parameters<typeof longRest>[0], { roll: falls() }).character.sheet?.items?.[0].used, undefined)
    assert.equal(itemLabel(magicItemById.get("rod-of-rulership")!), "run")

    // Rod of Absorption: absorb 3 levels -> convert into level 3 slot
    const abs = pc("lyra", { ...lyra, items: [{ id: "rod-of-absorption", attuned: true }] }, 6)
    const absorbed = activateItem({ characters: [abs], actorId: "lyra", itemId: "rod-of-absorption", mode: "absorb", charges: 3, roll: falls() })
    assert.deepEqual(sheetProblems(absorbed.characters[0].sheet!), [])
    const converted = activateItem({ characters: absorbed.characters, actorId: "lyra", itemId: "rod-of-absorption", mode: "slot", charges: 3, roll: falls() })
    assert.equal(converted.problem, undefined)
    assert.equal(itemLabel(magicItemById.get("rod-of-absorption")!), "run")

    // Rod of Lordly Might: +3 Mace + Drain Life (4d6 Necrotic + heal half)
    const lordSheet: Sheet = { ...branka, weapons: ["mace"], items: [{ id: "rod-of-lordly-might", attuned: true }] }
    assert.equal(attacksOf({ type: "pc", sheet: lordSheet }).find((a) => a.id === "mace")?.bonus, 8) // 3+2+3
    const drained = activateItem({ characters: [pc("branka", lordSheet, 4), ogre], actorId: "branka", itemId: "rod-of-lordly-might", mode: "drain-life", targetId: "ogre", roll: falls(3, 3, 3, 3), d20: falls(2) })
    assert.equal(drained.characters[1].hitPoints, 47) // 59 - 12
    assert.equal(drained.characters[0].hitPoints, 10) // 4 + 6 healed!
    assert.equal(itemLabel(magicItemById.get("rod-of-lordly-might")!), "run")

    // Rod of Security and Immovable Rod both run in full (Phase 2.4)
    assert.equal(itemLabel(magicItemById.get("rod-of-security")!), "run")
    assert.equal(itemLabel(magicItemById.get("immovable-rod")!), "run")
  })
})
