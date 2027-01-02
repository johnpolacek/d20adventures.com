import assert from "node:assert/strict"
import { test } from "node:test"
import { activeHotspots } from "../../src/sheet/encounter-mode"
import {
  awardHazardLoot,
  evaluateHazardAction,
  type HazardCharacter,
  hazardsAfterRoll,
  hazardsAfterSpell,
  hazardsWords,
  passiveScan,
} from "../../src/sheet/hazards"
import {
  type EncounterHazards,
  lockStatusOf,
  revealedHotspotIds,
  secretStatusOf,
  trapStatusOf,
} from "../../src/sheet/hazards-state"
import type { Sheet } from "../../src/sheet/sheet"
import { checkBonus, sheetModes } from "../../src/sheet/check"

const halflingRogue = (overrides: Partial<Sheet> = {}): HazardCharacter => ({
  id: "yeva",
  name: "Yeva Softstep",
  type: "pc",
  hitPoints: 10,
  sheet: {
    class: "rogue",
    level: 1,
    species: "halfling",
    background: "criminal",
    abilityScores: { str: 8, dex: 16, con: 10, int: 12, wis: 16, cha: 14 }, // Wis +3 + Perception PB +2 => PP 15
    classSkills: ["acrobatics", "deception", "insight", "perception"],
    expertise: ["stealth", "sleight-of-hand"],
    armor: "leather-armor",
    weapons: ["dagger"],
    weaponMasteries: ["dagger"],
    pack: [{ id: "thieves-tools", kind: "equipment" }],
    ...overrides,
  },
})

const elfScout = (): HazardCharacter => ({
  id: "wrenna",
  name: "Wrenna",
  type: "pc",
  hitPoints: 12,
  sheet: {
    class: "ranger",
    level: 1,
    species: "elf", // Darkvision 60 ft -> unaffected by Dim Light
    background: "soldier",
    abilityScores: { str: 10, dex: 16, con: 12, int: 10, wis: 16, cha: 10 }, // PP 15
    classSkills: ["perception", "stealth", "survival"],
    armor: "leather-armor",
    weapons: ["longbow"],
    weaponMasteries: ["longbow"],
  },
})

const wineCellarEncounter: EncounterHazards = {
  secrets: [
    {
      id: "hidden-alcove-latch",
      label: "Hidden Bottle-Latch Behind Far Wine Rack",
      hotspotId: "vaultDoor",
      detectDc: 15,
      detectSkills: ["perception", "investigation"],
      revealsLockId: "vault-lock",
      revealsFlag: "cellar.foundAlcove",
      summary: "Scuff marks and a fake wine bottle latch conceal a warded vault door.",
    },
  ],
  traps: [
    {
      id: "vault-lightning-ward",
      label: "Arcane Lightning Ward",
      hotspotId: "vaultDoor",
      hidden: true,
      detectDc: 15,
      detectSkills: ["arcana", "perception"],
      detectMagic: true,
      disarmDc: 15,
      disarmTool: "thieves-tools",
      disarmSpell: "dispel-magic",
      trigger: "tamper",
      springOnFailedDisarm: true,
      effect: {
        save: "dex",
        dc: 15,
        damage: { dice: "1d4", type: "lightning", halfOnSuccess: false },
        alertGuard: true,
      },
    },
  ],
  locks: [
    {
      id: "vault-lock",
      label: "Drakovan Vault Door Lock",
      hotspotId: "vaultDoor",
      dc: 15,
      trapId: "vault-lightning-ward",
      keyItemId: "clive-cellar-key",
      unlocksFlag: "mansion.foundJournal",
      witnessedBy: ["clive-stonebrook"],
    },
  ],
}

test("passiveScan honors Dim Light (-5 PP without Darkvision) and unhides revealed hotspots", () => {
  const yeva = halflingRogue()
  // In Dim Light, Halfling Yeva (no Darkvision) drops from PP 15 -> 10, so she misses DC 15!
  const dimScan = passiveScan({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    characters: [yeva],
    lighting: "dim",
  })
  assert.equal(dimScan.foundSecrets.length, 0)
  assert.equal(dimScan.detectedTraps.length, 0)

  // In Bright Light (or with Elf Darkvision in Dim Light), PP 15 meets DC 15 and reveals secret + trap + hidden hotspot!
  const elfScan = passiveScan({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    characters: [yeva, elfScout()],
    lighting: "dim",
  })
  // Each entry says what was noticed, for the stage to answer without reading its words.
  assert.deepEqual(elfScan.beats.map((beat) => beat.kind === "feature" && beat.sensed), ["secret", "trap"])
  assert.equal(elfScan.foundSecrets.length, 1)
  assert.equal(elfScan.detectedTraps.length, 1)
  assert.equal(secretStatusOf(elfScan.state, "the-wine-cellar", "hidden-alcove-latch"), "found")
  assert.equal(trapStatusOf(elfScan.state, "the-wine-cellar", wineCellarEncounter.traps![0]), "detected")
  assert.equal(elfScan.worldEffects.setFlags?.["cellar.foundAlcove"], true)

  const revealed = revealedHotspotIds("the-wine-cellar", wineCellarEncounter, elfScan.state)
  const spots = activeHotspots(
    [{ id: "vaultDoor", kind: "prop", label: "Vault Door", prompt: "Inspect vault door", hidden: true }],
    undefined,
    undefined,
    revealed
  )
  assert.equal(spots.length, 1)
  assert.equal(spots[0].id, "vaultDoor")
})

test("trap-before-lock deterministically springs armed ward when picking or forcing", () => {
  const yeva = halflingRogue()
  const evalPick = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    character: yeva,
    hazardId: "vault-lock",
    action: "pick",
  })
  assert.equal(evalPick?.kind, "roll")
  assert.equal(evalPick.check.kind, "save")
  assert.equal(evalPick.check.ability, "dex")
  assert.equal(evalPick.dc, 15)
  assert.equal(evalPick.hazard.kind, "trap-spring")
  assert.equal(evalPick.stakes?.[0]?.kind, "damage")
})

test("disarming undetected trap is refused; disarming detected trap without tools is refused; Rogue gets Advantage with Thieves' Tools", () => {
  const yeva = halflingRogue()
  // Trap is still hidden -> refused off-floor
  const hiddenDisarm = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    character: yeva,
    hazardId: "vault-lightning-ward",
    action: "disarm",
  })
  assert.equal(hiddenDisarm?.kind, "ruling")
  assert.equal(hiddenDisarm.ruling.name, "Trap Not Detected")

  const detectedState = { locks: {}, traps: { "the-wine-cellar:vault-lightning-ward": "detected" as const }, secrets: {}, stolen: [] }

  // Elf without Thieves' Tools -> refused off-floor
  const noTools = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    state: detectedState,
    character: elfScout(),
    hazardId: "vault-lightning-ward",
    action: "disarm",
  })
  assert.equal(noTools?.kind, "ruling")
  assert.equal(noTools.ruling.name, "No Thieves' Tools")

  // Yeva with Thieves' Tools -> tool + sleight-of-hand check with Advantage synergy
  const disarmRoll = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    state: detectedState,
    character: yeva,
    hazardId: "vault-lightning-ward",
    action: "disarm",
  })
  assert.equal(disarmRoll?.kind, "roll")
  assert.equal(disarmRoll.check.kind, "tool")
  assert.equal(checkBonus(yeva, disarmRoll.check), 7)
  assert.equal(sheetModes(yeva, disarmRoll.check)[0]?.mode, "advantage")

  // Failed disarm triggers springOnFailedDisarm and deals damage + alertGuard!
  const failed = hazardsAfterRoll({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    hazard: disarmRoll.hazard,
    characters: [yeva],
    rollerId: yeva.id,
    result: { total: 11, success: false },
    state: detectedState,
    d20: () => 2, // fails DC 15 Dex save
    roll: () => 4, // 4 lightning damage
  })
  assert.equal(trapStatusOf(failed.state, "the-wine-cellar", wineCellarEncounter.traps![0]), "sprung")
  assert.equal(failed.alertGuard, true)
  assert.equal(failed.characters[0].hitPoints, 4) // Level 1 Rogue (CON 10, max HP 8) - 4 lightning = 4
})

test("disarmed trap lets lock be picked cleanly, or opened with no roll using carried key", () => {
  const yeva = halflingRogue()
  const disarmedState = { locks: {}, traps: { "the-wine-cellar:vault-lightning-ward": "disarmed" as const }, secrets: {}, stolen: [] }

  // Force refused when forceDc is absent
  const forced = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    state: disarmedState,
    character: yeva,
    hazardId: "vault-lock",
    action: "force",
  })
  assert.equal(forced?.kind, "ruling")
  assert.equal(forced.ruling.name, "Lock Cannot Be Forced")

  // Pick succeeds -> unlocks lock and sets unlocksFlag
  const pickEval = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    state: disarmedState,
    character: yeva,
    hazardId: "vault-lock",
    action: "pick",
  })
  assert.equal(pickEval?.kind, "roll")
  const unlocked = hazardsAfterRoll({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    hazard: pickEval.hazard,
    characters: [yeva],
    rollerId: yeva.id,
    result: { total: 18, success: true },
    state: disarmedState,
    d20: () => 10,
    roll: () => 1,
  })
  assert.equal(lockStatusOf(unlocked.state, "the-wine-cellar", "vault-lock"), "unlocked")
  assert.equal(unlocked.worldEffects.setFlags?.["mansion.foundJournal"], true)

  // Key auto-unlocks with zero roll!
  const withKey = halflingRogue({
    pack: [
      { id: "thieves-tools", kind: "equipment" },
      { id: "clive-cellar-key", kind: "custom", name: "Clive's Cellar Key" },
    ],
  })
  const auto = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    state: disarmedState,
    character: withKey,
    hazardId: "vault-lock",
    action: "pick",
  })
  assert.equal(auto?.kind, "auto-unlock")
  assert.equal(lockStatusOf(auto.state, "the-wine-cellar", "vault-lock"), "unlocked")
})

test("Detect Magic, Dispel Magic, and Knock interact deterministically with hazards", () => {
  const detected = hazardsAfterSpell({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    spellId: "detect-magic",
    casterName: "Lyra",
  })
  assert.equal(trapStatusOf(detected.state, "the-wine-cellar", wineCellarEncounter.traps![0]), "detected")

  const dispelled = hazardsAfterSpell({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    spellId: "dispel-magic",
    casterName: "Lyra",
    state: detected.state,
  })
  assert.equal(trapStatusOf(dispelled.state, "the-wine-cellar", wineCellarEncounter.traps![0]), "disarmed")

  const knocked = hazardsAfterSpell({
    encounterId: "the-wine-cellar",
    encounter: wineCellarEncounter,
    spellId: "knock",
    casterName: "Lyra",
    state: dispelled.state,
  })
  assert.equal(lockStatusOf(knocked.state, "the-wine-cellar", "vault-lock"), "unlocked")
  assert.equal(knocked.alertGuard, true)
  assert.match(hazardsWords("the-wine-cellar", wineCellarEncounter, knocked.state), /unlocked/)
})

test("an Arcane Lock opens only to its password, Knock or Dispel Magic", () => {
  const encounter: EncounterHazards = {
    locks: [{ id: "crate", label: "Chained Oak Crate", dc: 15, arcaneLock: true, passwordFlag: "crate.password" }],
  }
  const tried = (action: "pick" | "force" | "unlock" | "open", flags?: Record<string, unknown>) =>
    evaluateHazardAction({ encounterId: "shed", encounter, character: halflingRogue(), hazardId: "crate", action, flags })
  for (const action of ["pick", "force", "unlock", "open"] as const) {
    const refused = tried(action)
    assert.equal(refused?.kind === "ruling" && refused.ruling.name, "Arcane Lock")
  }
  const known = { "crate.password": true }
  for (const action of ["pick", "force"] as const) assert.equal(tried(action, known)?.kind, "ruling")
  const spoken = tried("unlock", known)
  assert.equal(spoken?.kind, "auto-unlock")
  assert.equal(lockStatusOf(spoken.state, "shed", "crate"), "unlocked")
  assert.match(spoken.fact, /speaks the password/)

  assert.match(hazardsWords("shed", encounter), /do not know the password/)
  assert.doesNotMatch(hazardsWords("shed", encounter), /Pick DC|Force DC/)
  assert.match(hazardsWords("shed", encounter, undefined, known), /The heroes know the password/)
  assert.match(hazardsWords("shed", encounter, spoken.state), /Arcane Lock is gone/)

  const cast = (spellId: string, onCreature = false) =>
    lockStatusOf(hazardsAfterSpell({ encounterId: "shed", encounter, spellId, casterName: "Lyra", onCreature }).state, "shed", "crate")
  assert.equal(cast("knock"), "unlocked")
  assert.equal(cast("dispel-magic"), "unlocked")
  assert.equal(cast("dispel-magic", true), "locked")
})

test("awardHazardLoot grants copper, pack entries, and magic items revealed by secrets or locks", () => {
  const hero = halflingRogue({ copper: 500 })
  const crateEncounter: EncounterHazards = {
    secrets: [
      {
        id: "crate-shipping-tally",
        label: "Blackthorn Shipping Tally",
        detectDc: 14,
        detectSkills: ["investigation", "perception"],
        revealsLoot: [{ id: "smuggler-silver-cache", copper: 1000 }],
        summary: "A tucked pouch of 10 gp in Blackthorn silver.",
      },
    ],
  }
  const found = hazardsAfterRoll({
    encounterId: "the-crate",
    encounter: crateEncounter,
    hazard: { kind: "secret", id: "crate-shipping-tally", action: "detect" },
    characters: [hero],
    rollerId: "yeva",
    result: { total: 18, success: true },
    d20: () => 12,
    roll: () => 4,
  })
  assert.equal(found.loot.length, 1)
  const granted = awardHazardLoot({
    loot: found.loot,
    recipientId: "yeva",
    characters: found.characters,
    by: { step: "roll", character: "yeva" },
  })
  assert.equal(granted.updatedHeroSheet?.copper, 1500)
  assert.equal(granted.beats.length, 1)
  assert.equal(granted.beats[0]?.kind, "feature")
  if (granted.beats[0]?.kind === "feature") assert.equal(granted.beats[0].text, "Yeva Softstep pockets 10 gp.")
})

test("passiveScan and evaluateHazardAction do not spot a trap concealed behind an undiscovered secret", () => {
  const gatedEncounter: EncounterHazards = {
    secrets: [
      {
        id: "hidden-alcove-latch",
        label: "Hidden Bottle-Latch Behind Far Wine Rack",
        hotspotId: "farRack",
        detectDc: 15,
        detectSkills: ["perception", "investigation"],
        revealsLockId: "vault-lock",
        revealsTrapId: "vault-lightning-ward",
        summary: "Conceals the warded vault door.",
      },
    ],
    traps: [
      {
        id: "vault-lightning-ward",
        label: "Vault Lock Lightning Ward",
        hotspotId: "farRack",
        hidden: true,
        detectDc: 10,
        detectSkills: ["arcana", "perception"],
        detectMagic: true,
        disarmDc: 15,
        disarmTool: "thieves-tools",
        trigger: "tamper",
        springOnFailedDisarm: true,
        effect: { save: "dex", dc: 15, damage: { dice: "1d4", type: "lightning", halfOnSuccess: false } },
      },
    ],
  }
  const hero = halflingRogue() // PP 15 in bright, PP 10 in dim
  const beforeFound = passiveScan({
    encounterId: "the-wine-cellar",
    encounter: gatedEncounter,
    characters: [hero],
    lighting: "dim",
  })
  assert.equal(beforeFound.foundSecrets.length, 0)
  assert.equal(beforeFound.detectedTraps.length, 0)
  assert.equal(trapStatusOf(beforeFound.state, "the-wine-cellar", gatedEncounter.traps![0]), "hidden")

  const prematureDetect = evaluateHazardAction({
    encounterId: "the-wine-cellar",
    encounter: gatedEncounter,
    state: beforeFound.state,
    character: hero,
    hazardId: "vault-lightning-ward",
    action: "detect",
  })
  assert.equal(prematureDetect.kind, "ruling")
  if (prematureDetect.kind === "ruling") assert.equal(prematureDetect.ruling.name, "Nothing Found Yet")

  const afterSecretFound = passiveScan({
    encounterId: "the-wine-cellar",
    encounter: gatedEncounter,
    state: { secrets: { "the-wine-cellar:hidden-alcove-latch": "found" } },
    characters: [hero],
    lighting: "dim",
  })
  assert.equal(afterSecretFound.detectedTraps.length, 1)
  assert.equal(trapStatusOf(afterSecretFound.state, "the-wine-cellar", gatedEncounter.traps![0]), "detected")
})

test("passiveScan spots a secret without auto-pocketing its revealsLoot on entry", () => {
  const hero = halflingRogue({ copper: 0 })
  const secretWithLoot: EncounterHazards = {
    secrets: [
      {
        id: "tapestry-hidden-door",
        label: "Hidden Study Behind the Wall Tapestry",
        detectDc: 13,
        detectSkills: ["perception", "investigation"],
        revealsLoot: [{ id: "thaddeus-study-coin", copper: 2500 }],
        summary: "Concealed drawer with 25 gp inside the hidden study.",
      },
    ],
  }
  const scanned = passiveScan({
    encounterId: "thaddeus-blackthorns-private-chambers",
    encounter: secretWithLoot,
    characters: [hero],
    lighting: "bright",
  })
  assert.equal(scanned.foundSecrets.length, 1)
  assert.equal(scanned.loot.length, 0)
  assert.equal(scanned.lootAwards.length, 0)
})

test("hazardsAfterRoll trap-spring reports that a guarded lock remains locked", () => {
  const hero = halflingRogue()
  const enc: EncounterHazards = {
    traps: [
      {
        id: "desk-lightning-ward",
        label: "Mahogany Desk Lightning Ward",
        detectDc: 10,
        detectSkills: ["arcana", "perception"],
        disarmDc: 15,
        trigger: "tamper",
        effect: { save: "dex", dc: 15, damage: { dice: "1d4", type: "lightning", halfOnSuccess: false }, alertGuard: true },
      },
    ],
    locks: [
      {
        id: "desk-drawer-lock",
        label: "Thaddeus's Warded Desk Drawer",
        dc: 15,
        forceDc: 15,
        trapId: "desk-lightning-ward",
      },
    ],
  }
  const after = hazardsAfterRoll({
    encounterId: "thaddeus-blackthorns-private-chambers",
    encounter: enc,
    hazard: { kind: "trap-spring", id: "desk-lightning-ward", action: "spring" },
    characters: [hero],
    rollerId: hero.id,
    result: { total: 16, success: true },
    d20: () => 12,
    roll: () => 2,
  })
  assert.equal(after.state.traps["thaddeus-blackthorns-private-chambers:desk-lightning-ward"], "sprung")
  assert.match(after.facts[0] ?? "", /remains locked until unlocked with a key, picked, or forced/)
})

test("a roll that lands after another hero settled the hazard changes nothing and gives nothing twice", () => {
  const yeva = halflingRogue()
  const wrenna = elfScout()
  const encounter: EncounterHazards = {
    locks: [{ id: "chest-lock", label: "Iron Chest", dc: 12, forceDc: 15, unlocksFlag: "chest.open", loot: [{ id: "chest-gold", copper: 500 }], witnessedBy: ["guard"] }],
    traps: [
      {
        id: "dart-trap",
        label: "Dart Trap",
        hidden: true,
        detectDc: 10,
        detectSkills: ["perception"],
        disarmDc: 12,
        trigger: "tamper",
        springOnFailedDisarm: true,
        effect: { save: "dex", dc: 12, damage: { dice: "1d4", type: "piercing", halfOnSuccess: false } },
      },
    ],
    secrets: [{ id: "loose-stone", label: "Loose Stone", detectDc: 10, detectSkills: ["investigation"], revealsFlag: "stone.found", revealsLoot: [{ id: "stone-gold", copper: 300 }], summary: "A purse behind the stone." }],
  }
  type Rolled = Parameters<typeof hazardsAfterRoll>[0]
  const roll = (rollerId: string, hazard: Rolled["hazard"], success: boolean, state?: Rolled["state"]) =>
    hazardsAfterRoll({ encounterId: "vault", encounter, hazard, characters: [yeva, wrenna], rollerId, result: { total: success ? 18 : 3, success }, state, d20: () => 2, roll: () => 4 })
  const nothing = (after: ReturnType<typeof roll>, said: RegExp) => {
    assert.deepEqual(after.loot, [])
    assert.deepEqual(after.worldEffects, {})
    assert.equal(after.alertGuard, false)
    assert.equal(after.witnessedLock, undefined)
    assert.deepEqual(after.characters, [yeva, wrenna])
    assert.match(after.facts.join(" "), said)
  }

  // Both heroes were asked to roll at the chest while it was locked. The first opens it.
  const picked = roll("yeva", { kind: "lock", id: "chest-lock", action: "pick" }, true)
  assert.equal(picked.loot.length, 1)
  for (const success of [true, false]) {
    const second = roll("wrenna", { kind: "lock", id: "chest-lock", action: "force" }, success, picked.state)
    nothing(second, /already unlocked/)
    assert.equal(lockStatusOf(second.state, "vault", "chest-lock"), "unlocked")
  }

  const found = roll("yeva", { kind: "secret", id: "loose-stone", action: "detect" }, true)
  assert.equal(found.loot.length, 1)
  for (const success of [true, false]) nothing(roll("wrenna", { kind: "secret", id: "loose-stone", action: "detect" }, success, found.state), /already been uncovered/)

  // A trap once disarmed is not armed again by a late search, nor sprung by a late slip.
  const detected = roll("yeva", { kind: "trap", id: "dart-trap", action: "detect" }, true)
  const disarmed = roll("yeva", { kind: "trap", id: "dart-trap", action: "disarm" }, true, detected.state)
  for (const [action, success] of [["detect", true], ["detect", false], ["disarm", true], ["disarm", false]] as const) {
    const late = roll("wrenna", { kind: "trap", id: "dart-trap", action }, success, disarmed.state)
    nothing(late, /already disarmed/)
    assert.equal(trapStatusOf(late.state, "vault", encounter.traps![0]), "disarmed")
  }
})

test("a hero who cannot see finds nothing by sight, whatever is there, and still feels their way with a tool", async () => {
  const { createRollRequirementService } = await import("../../src/services/roll-requirement-service")
  const yeva = { ...halflingRogue(), conditions: [{ id: "blinded" }] }
  const ask = (pick: Record<string, unknown>) =>
    createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as never).readAction("Yeva looks the vault door over.", yeva as never, {
      encounterId: "the-wine-cellar",
      encounter: wineCellarEncounter as never,
      present: [yeva] as never,
    })
  const search = { check: "perception", difficulty: "easy", hazardId: "vault-lightning-ward", hazardAction: "detect" }
  const looked = await ask({ ...search, requires: "sight" })
  assert.equal(looked.roll, null)
  assert.equal(looked.ruling?.name, "Blinded")
  // By touch or by ear, the hazard answers for itself.
  assert.notEqual((await ask(search)).ruling?.name, "Blinded")
})
