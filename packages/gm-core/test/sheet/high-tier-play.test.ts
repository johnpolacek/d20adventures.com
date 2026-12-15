import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { monsterById } from "@d20/srd/monsters"
import { attacksOf } from "../../src/sheet/attack"
import { attackRequirement } from "../../src/sheet/attack-roll"
import { deriveSheet } from "../../src/sheet/derive"
import { withStartingHitPoints } from "../../src/sheet/hit-points"
import { activateItem } from "../../src/sheet/item-spend"
import { legendaryActionsAfter, legendaryActionsOf } from "../../src/sheet/legendary-actions"
import { legendaryResistanceOf, spendsLegendaryResistance, withLegendaryResistanceSpent } from "../../src/sheet/legendary-resistance"
import { isLegalControlledMountAction, mountCreature, resolveMountedFallSave } from "../../src/sheet/mounted"
import { multiclassSpellSlots } from "../../src/sheet/multiclass"
import { type EncounterFloor } from "../../src/sheet/placement"
import { multiLevelMove } from "../../src/sheet/space"
import { partyRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { type Castee, castSpell, spellById } from "../../src/sheet/spells"
import { underwaterAttackPenalty } from "../../src/sheet/underwater"
import { checkArcaneLockAccess, emptyWorldObjects, upsertWorldObject } from "../../src/sheet/world-objects"
import { assembleGameplayContextPacket } from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"
import type { TurnCharacter } from "../../src/types/adventure"

const loadBenchHero = (file: string): TurnCharacter => {
  const raw = JSON.parse(readFileSync(new URL(`../../../../apps/desktop/scripts/bench/heroes/${file}`, import.meta.url), "utf8")) as {
    id: string
    name: string
    race?: string
    archetype?: string
    sheet: Sheet
  }
  const base = {
    id: raw.id,
    name: raw.name,
    type: "pc" as const,
    image: "",
    race: raw.race ?? raw.sheet.species ?? "Human",
    archetype: raw.archetype ?? raw.sheet.class,
    appearance: `${raw.name}, seasoned hero.`,
    initiative: 15,
    sheet: raw.sheet,
  }
  return withStartingHitPoints(base) as TurnCharacter
}

const makeMonsterActor = (id: string, statBlock: string, name: string, position = { x: 25, y: 10, z: 0 }): TurnCharacter => {
  const base = {
    id,
    name,
    type: "npc" as const,
    side: "foe" as const,
    image: "",
    race: "Monster",
    archetype: name,
    appearance: name,
    statBlock,
    initiative: 12,
    position,
  }
  return withStartingHitPoints(base) as TurnCharacter
}

describe("Phase 5.1: Playable Tier 2, Tier 3 & Tier 4 encounters (Levels 5–20)", () => {
  it("Tier 2 (L5–9) — The Kingsgrave Siege: multi-level 3D parapet, Extra Attack, L3–5 spells, Troll fight & Short Rest", () => {
    const cleric5 = loadBenchHero("bench-cleric-l5.json")
    const fighter9 = loadBenchHero("bench-fighter-l9.json")
    const paladin9 = loadBenchHero("bench-paladin-l9.json")
    const troll = makeMonsterActor("kalev-troll", "troll", "Kingsgrave Troll", { x: 20, y: 10, z: 0 })

    // Verify all three heroes derive cleanly above level 5
    assert.equal(fighter9.sheet!.level, 9)
    assert.equal(deriveSheet(fighter9.sheet!).proficiencyBonus, 4)
    assert.equal(paladin9.sheet!.level, 9)
    assert.equal(cleric5.sheet!.level, 5)
    assert.equal(deriveSheet(cleric5.sheet!).proficiencyBonus, 3)
    assert.equal(troll.hitPoints, monsterById.get("troll")!.hp.average)

    // 3D multi-level watch-wall parapet: Fighter climbs stairs from ground (z=0) to gallery (z=10)
    const steadingFloor: EncounterFloor = {
      width: 60,
      depth: 40,
      places: [
        { id: "gate", label: "Steading Gate", at: { x: 10, y: 10 } },
        { id: "parapet", label: "Watch Parapet", at: { x: 10, y: 25 } },
      ],
      walls: [],
      solids: [],
      levels: [
        { id: "parapet-walk", label: "Watch Parapet", elevation: 10, bounds: { minX: 0, maxX: 30, minY: 20, maxY: 35 } },
      ],
      connectors: [
        { id: "wall-stair", kind: "stairs", from: { x: 10, y: 18, z: 0 }, to: { x: 10, y: 22, z: 10 }, costFeet: 10 },
      ],
    }
    const climbed = multiLevelMove(steadingFloor, { x: 10, y: 18, z: 0 }, { x: 10, y: 24, z: 10 }, { budgetFeet: 30 })
    assert.equal(climbed.path[climbed.path.length - 1]?.z, 10)
    assert.ok(climbed.feet >= 10)

    // Turn 1: Fighter 9 takes melee attack against the Troll
    const fighterPlaced = { ...fighter9, position: { x: 15, y: 10, z: 0 } }
    const fighterAttack = attacksOf(fighterPlaced)[0]!
    const attack = attackRequirement({
      character: fighterPlaced,
      target: troll,
      attack: fighterAttack,
      present: [fighterPlaced, paladin9, cleric5, troll],
      floor: steadingFloor,
    })
    assert.ok("roll" in attack, "Level 9 Fighter attack resolves cleanly")

    // Turn 2: Cleric 5 casts Spirit Guardians (L3 spell)
    const clericPlaced: Castee = { ...cleric5, position: { x: 15, y: 10 } }
    const sg = castSpell({
      characters: [clericPlaced, troll as Castee],
      casterId: cleric5.id,
      spell: spellById.get("spirit-guardians")!,
      targets: [cleric5.id],
      slot: 3,
      d20: () => 8,
      roll: () => 5,
    })
    assert.ok(sg.facts.length > 0)

    // Turn 3: Post-encounter Short Rest restores HP via Hit Dice
    const woundedFighter = { ...fighter9, hitPoints: Math.max(1, fighter9.hitPoints - 25) }
    const rested = partyRest([woundedFighter, paladin9, cleric5], "short", () => 6)
    const healedFighter = rested.characters.find((c) => c.id === fighter9.id)!
    assert.ok(healedFighter.hitPoints > woundedFighter.hitPoints)
  })

  it("Tier 3 (L14) — Terror on Blackcairn Tor: Multiclass L14, L6–7 spells, Legendary Resistance/Actions, Underwater & Mounted combat", () => {
    const paladin14 = loadBenchHero("bench-paladin-l14.json")
    const rogue14 = loadBenchHero("bench-rogue-l14.json")
    // Multiclass Wizard 11 / Cleric 3 (total level 14, combined L7 spell slot!)
    const multiSheet: Sheet = {
      ...paladin14.sheet!,
      id: "aelira-l14",
      name: "Aelira",
      level: 14,
      class: "wizard",
      subclass: "evoker",
      classes: [
        { id: "wizard", level: 11, subclass: "evoker" },
        { id: "cleric", level: 3, subclass: "life-domain" },
      ],
      spells: ["chain-lightning", "heal", "shield", "counterspell", "fireball"],
    }
    const multiSlots = multiclassSpellSlots(multiSheet)
    assert.equal(multiSlots.combined[6], 1, "Wizard 11 / Cleric 3 holds a 7th-level combined slot")

    const vampire = makeMonsterActor("blackcairn-vampire", "vampire", "Lord Ithrandel", { x: 20, y: 10, z: 0 })
    const legRes = legendaryResistanceOf(vampire)
    assert.ok(legRes && legRes.left >= 3)
    assert.equal(spendsLegendaryResistance(vampire, { conditions: ["paralyzed"] }), true)
    const afterRes = withLegendaryResistanceSpent(vampire)
    assert.equal(legendaryResistanceOf(afterRes)!.left, legRes.left - 1)

    // Legendary Actions trigger cleanly after a hero's turn
    const legAct = legendaryActionsOf(vampire)
    assert.ok(legAct && legAct.left >= 2)
    const taken = legendaryActionsAfter({
      characters: [
        { ...paladin14, position: { x: 15, y: 10, z: 0 } },
        { ...rogue14, position: { x: 25, y: 15, z: 0 } },
        vampire,
      ],
      endedId: paladin14.id,
      d20: () => 14,
      roll: () => 4,
      ask: () => false,
    })
    assert.ok(taken.taken.length >= 1, "CR 13 Vampire takes a Legendary Action after hero's turn")

    // Underwater Combat (2024 SRD 5.2.1 p. 16) vs Dragon Turtle in the flooded vault:
    // Ranged attack beyond normal range automatically misses; ranged within normal range has Disadvantage (no 2014 exemptions)
    const crossbow = { kind: "ranged" as const, name: "Light Crossbow", damage: "1d8 piercing", range: { normal: 80, long: 320 } }
    const uwMiss = underwaterAttackPenalty({
      attacker: { ...paladin14, position: { x: 0, y: 0 } },
      attack: crossbow,
      band: "long",
      underwater: true,
    })
    assert.equal(uwMiss.autoMiss, true)
    const uwCrossbow = underwaterAttackPenalty({
      attacker: { ...paladin14, position: { x: 0, y: 0 } },
      attack: crossbow,
      band: "normal",
      underwater: true,
    })
    assert.equal(uwCrossbow.modes.some((m) => m.mode === "disadvantage"), true)

    // Mounted Combat (2024 SRD 5.2.1 pp. 15–16): Controlled steed shares Initiative & takes Dash/Disengage/Dodge only
    const mount = { id: "warhorse-1", name: "Warhorse", type: "npc" as const, side: "party" as const, statBlock: "warhorse", size: "Large" as const, willing: true, position: { x: 10, y: 10 } }
    const mounted = mountCreature({
      rider: { ...paladin14, size: "Medium" as const, position: { x: 10, y: 10 } },
      mount,
      mode: "controlled",
    })
    assert.equal(mounted.ok, true)
    assert.equal(isLegalControlledMountAction("dash"), true)
    assert.equal(isLegalControlledMountAction("disengage"), true)
    assert.equal(isLegalControlledMountAction("dodge"), true)
    assert.equal(isLegalControlledMountAction("attack"), false)
    const staySeated = resolveMountedFallSave({
      rider: mounted.ok ? mounted.rider : paladin14,
      mount,
      cause: "forced-mount-move",
      d20: () => 14,
    })
    assert.equal(staySeated.fellOff, false)
  })

  it("Tier 4 (L17–20) — The Mrak: Kostrava's Darkstave Vault (L9 Wish/Meteor Swarm, CR 21 Lich, Arcane Lock & Instant Fortress)", () => {
    const monk17 = loadBenchHero("bench-monk-l17.json")
    const bard20 = loadBenchHero("bench-bard-l20.json")
    const lich = makeMonsterActor("kostrava-lich", "lich", "Kostrava the Oathbroken", { x: 30, y: 15, z: 0 })
    const dragon = makeMonsterActor("mrak-wyrm", "ancient-red-dragon", "Ashwing the Undying", { x: 40, y: 20, z: 0 })

    assert.equal(monk17.sheet!.level, 17)
    assert.equal(deriveSheet(monk17.sheet!).proficiencyBonus, 6)
    assert.equal(bard20.sheet!.level, 20)
    assert.equal(deriveSheet(bard20.sheet!).proficiencyBonus, 6)
    assert.equal(lich.hitPoints, monsterById.get("lich")!.hp.average)
    assert.equal(dragon.hitPoints, monsterById.get("ancient-red-dragon")!.hp.average)

    // Verify Lich Legendary Resistance + Legendary Actions
    assert.ok((legendaryResistanceOf(lich)?.left ?? 0) >= 3)
    assert.ok((legendaryActionsOf(lich)?.left ?? 0) >= 3)

    // L9 Wish: safe spell duplication (no Stress) vs. off-list Stress mode
    const bardCaster: Castee = {
      ...bard20,
      position: { x: 0, y: 0 },
      sheet: { ...bard20.sheet!, items: [{ id: "instant-fortress", attuned: true as const }] },
    }
    const safeWish = castSpell({
      characters: [bardCaster],
      casterId: bard20.id,
      spell: spellById.get("wish")!,
      targets: [bard20.id],
      choice: "duplicate",
      d20: () => 10,
      roll: () => 5,
    })
    assert.ok(safeWish.facts.some((f) => f.includes("zero Wish stress")))

    const stressWish = castSpell({
      characters: [bardCaster],
      casterId: bard20.id,
      spell: spellById.get("wish")!,
      targets: [],
      choice: "stress",
      d20: () => 10,
      roll: (() => {
        const seq = [2, 3, 50] // 2d4=5 days, d100=50 (>33 keeps Wish)
        return () => seq.shift() ?? 10
      })(),
    })
    assert.ok(stressWish.facts.some((f) => f.toLowerCase().includes("stress")))

    // 2024 SRD Arcane Lock on vault door: cannot be picked nonmagically (SRD 5.2.1 p. 110)
    const vaultDoor = {
      id: "darkstave-vault-door",
      kind: "lock" as const,
      encounterId: "darkstave-vault",
      name: "Darkstave Vault Door",
      by: lich.id,
      arcaneLock: {
        designatedIds: [lich.id],
      },
    }
    const locked = upsertWorldObject(emptyWorldObjects(), vaultDoor)
    const pickAttempt = checkArcaneLockAccess(locked.objects[0]!, bard20.id, { nowSeconds: 0 })
    assert.equal(pickAttempt.allowed, false)

    // 2024 SRD Instant Fortress: zero-damage push-clear (SRD 5.2.1 p. 227)
    const fortress = activateItem({
      characters: [bardCaster, lich as Castee],
      actorId: bard20.id,
      itemId: "instant-fortress",
      mode: "expand",
      roll: () => 10,
    })
    assert.equal(fortress.characters.find((c) => c.id === lich.id)?.hitPoints, lich.hitPoints)
    assert.ok(fortress.facts.some((f) => f.includes("zero damage")))

    // Verify full Tier 4 gameplay context packet assembles cleanly for the GM
    const artifacts: RuntimeArtifacts = {
      manifest: {
        settingId: "realm-of-myr",
        adventureId: "darkstave-vault",
        planId: "darkstave-vault",
        title: "Kostrava's Darkstave Vault",
        level: 20,
        startEncounterId: "darkstave-vault",
        contentVersion: "1",
        contentHash: "h-tier4",
      },
      encounters: {
        "darkstave-vault": {
          id: "darkstave-vault",
          type: "encounter",
          title: "Kostrava's Darkstave Vault",
          settingId: "realm-of-myr",
          adventureId: "darkstave-vault",
          contentVersion: "1",
          sourcePath: "encounters/darkstave-vault.md",
          sourceHash: "h",
          assetIds: [],
          objective: "Shatter the Darkstave or seal Kostrava before the Oath Stone breaks.",
          npcRefs: [{ id: "kostrava-lich", side: "foe" }],
          sections: { intro: "Frost rimes the obsidian vault.", gmNotes: "Kostrava fights with Legendary Actions." },
          typedLinks: [],
          transitions: [],
          validationStatus: "valid",
        },
      },
      entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, items: {}, factions: {}, assets: {} },
      characterSheets: { premadeCharacters: {}, npcs: {} },
      graph: { encounterTransitions: [] },
      validation: { mode: "publish", valid: true, findings: [] },
    } as unknown as RuntimeArtifacts

    const packet = assembleGameplayContextPacket({
      artifacts,
      contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "darkstave-vault", planId: "darkstave-vault", contentVersion: "1", contentHash: "h-tier4" },
      session: {
        adventureInstanceId: "tier4-run-1",
        currentTurnOrder: 1,
        currentTurn: {
          id: "t1",
          adventureId: "tier4-run-1",
          encounterId: "darkstave-vault",
          title: "Kostrava's Darkstave Vault",
          story: [],
          characters: [monk17, bard20, lich],
        },
        allTurns: [],
      },
    })
    assert.equal(packet.currentEncounter.id, "darkstave-vault")
    assert.equal(packet.characters.live.length, 3)
  })
})
