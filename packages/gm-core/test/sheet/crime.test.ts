import assert from "node:assert/strict"
import { test } from "node:test"
import {
  type CrimeCharacter,
  evaluatePickpocket,
  MAJOR_FINE_CP,
  PETTY_FINE_CP,
  recordWitnessedCrime,
  resolveCrimeResponse,
  resolvePickpocketAfterRoll,
} from "../../src/sheet/crime"
import { evaluateHazardAction, type HazardCharacter } from "../../src/sheet/hazards"
import type { EncounterHazards } from "../../src/sheet/hazards-state"
import { isPocketStolen } from "../../src/sheet/hazards-state"
import type { Sheet } from "../../src/sheet/sheet"

const rogueSheet = (copper = 3000): Sheet => ({
  class: "rogue",
  level: 1,
  species: "halfling",
  background: "criminal",
  abilityScores: { str: 10, dex: 16, con: 14, int: 12, wis: 10, cha: 14 },
  classSkills: ["acrobatics", "deception", "perception", "persuasion"],
  expertise: ["stealth", "sleight-of-hand"],
  armor: "leather-armor",
  weapons: ["dagger"],
  weaponMasteries: ["dagger"],
  copper,
  pack: [{ id: "thieves-tools", kind: "equipment" }],
})

const poppen = (opts?: { hidden?: boolean; pos?: { x: number; y: number }; copper?: number }): CrimeCharacter => ({
  id: "poppen",
  name: "Poppen Quickfoot",
  type: "pc",
  sheet: rogueSheet(opts?.copper),
  ...(opts?.hidden ? { conditions: [{ id: "invisible" }] } : {}),
  ...(opts?.pos ? { position: opts.pos } : {}),
})

const silas = (pos?: { x: number; y: number }): CrimeCharacter => ({
  id: "silas",
  name: "Silas",
  type: "npc",
  side: "none",
  statBlock: "spy", // PP 16
  ...(pos ? { position: pos } : {}),
})

const guard = (id = "sentry", statBlock = "guard"): CrimeCharacter => ({
  id,
  name: "Watch Guard",
  type: "npc",
  side: "none",
  statBlock, // guard PP 12
})

const pierEncounter: EncounterHazards = {
  pockets: [
    {
      id: "silas-scrollcase",
      npcId: "silas",
      name: "Blackthorn Sealed Scrollcase",
      kind: "pack",
      packEntry: { id: "blackthorn-scrollcase", kind: "custom", name: "Blackthorn Sealed Scrollcase", description: "Sealed in black wax." },
      dc: 14,
      stolenFlag: "cargo.stoleScrollcase",
      severity: "major",
    },
    {
      id: "guard-cell-key",
      npcId: "sentry",
      name: "Watchhouse Cell Key",
      kind: "key",
      keyForLockId: "cell-door-lock",
      dc: 12,
      severity: "petty",
    },
  ],
  locks: [
    {
      id: "cell-door-lock",
      label: "Watchhouse Cell Door",
      dc: 15,
    },
  ],
}

test("evaluatePickpocket uses max(pocket.dc, target Passive Perception), Dim Light -5, Hidden Advantage, and refuses unauthored/distant targets", () => {
  // Silas (spy, PP 16 in bright light) -> DC 16 (> pocket.dc 14); Poppen Hidden -> Advantage
  const hiddenEval = evaluatePickpocket({
    encounterId: "the-shipment",
    encounter: pierEncounter,
    actor: poppen({ hidden: true, pos: { x: 0, y: 0 } }),
    targetId: "silas",
    pocketId: "silas-scrollcase",
    present: [poppen({ hidden: true, pos: { x: 0, y: 0 } }), silas({ x: 4, y: 0 })],
    lighting: "bright",
  })
  assert.equal(hiddenEval.kind, "roll")
  assert.equal(hiddenEval.dc, 16)
  assert.equal(hiddenEval.reasons[0]?.from, "Hidden")

  // In Dim Light, Silas (human spy, no darkvision) drops to PP 11 -> floor pocket.dc 14 applies!
  const dimEval = evaluatePickpocket({
    encounterId: "the-shipment",
    encounter: pierEncounter,
    actor: poppen(),
    targetId: "silas",
    pocketId: "silas-scrollcase",
    present: [poppen(), silas()],
    lighting: "dim",
  })
  assert.equal(dimEval.kind, "roll")
  assert.equal(dimEval.dc, 14)

  // Out of reach on floor plan -> refused
  const farEval = evaluatePickpocket({
    encounterId: "the-shipment",
    encounter: pierEncounter,
    actor: poppen({ pos: { x: 0, y: 0 } }),
    targetId: "silas",
    pocketId: "silas-scrollcase",
    present: [poppen({ pos: { x: 0, y: 0 } }), silas({ x: 30, y: 0 })],
  })
  assert.equal(farEval.kind, "ruling")
  assert.equal(farEval.ruling.name, "Out of Reach")

  // Unauthored target -> Nothing to Steal
  const emptyEval = evaluatePickpocket({
    encounterId: "the-shipment",
    encounter: pierEncounter,
    actor: poppen(),
    targetId: "someone-else",
    present: [poppen(), silas()],
  })
  assert.equal(emptyEval.kind, "ruling")
  assert.equal(emptyEval.ruling.name, "Nothing to Steal")
})

test("successful pickpocket transfers item/key, prevents double-steal, and stolen key unlocks linked lock with no roll", () => {
  const actor = poppen()
  const sentry = guard()
  const res = resolvePickpocketAfterRoll({
    encounterId: "kordavos-watchhouse-cell",
    encounter: pierEncounter,
    pocketId: "guard-cell-key",
    actorId: actor.id,
    characters: [actor, sentry],
    result: { total: 18, success: true }, // beats guard PP 12 -> no witness!
    lighting: "bright",
  })
  assert.equal(isPocketStolen(res.hazards, "kordavos-watchhouse-cell", "guard-cell-key"), true)
  assert.equal(res.incident, undefined)
  assert.ok(res.updatedHeroSheet?.pack?.some((e) => e.id === "guard-cell-key"))

  // Cannot steal the same pocket twice
  const again = evaluatePickpocket({
    encounterId: "kordavos-watchhouse-cell",
    encounter: pierEncounter,
    state: res.hazards,
    actor: res.characters[0],
    targetId: sentry.id,
    pocketId: "guard-cell-key",
    present: res.characters,
  })
  assert.equal(again.kind, "ruling")
  assert.equal(again.ruling.name, "Nothing to Steal")

  // Stolen key auto-unlocks cell-door-lock with zero roll!
  const unlock = evaluateHazardAction({
    encounterId: "kordavos-watchhouse-cell",
    encounter: pierEncounter,
    state: res.hazards,
    character: res.characters[0] as unknown as HazardCharacter,
    hazardId: "cell-door-lock",
    action: "pick",
  })
  assert.equal(unlock?.kind, "auto-unlock")
})

test("witnesses spot failed lift or low-margin theft, shift attitudes, and support pay-fine, bribe, talk-down, surrender -> jail, and post-bail", () => {
  const actor = poppen({ copper: 4000 })
  const victim = silas()
  const onlooker = guard("watch-1", "spy") // PP 16

  // Successful pickpocket (roll 14 in dim vs Silas, wait: test bright light roll 15 vs onlooker PP 16 -> onlooker spots it!)
  const spotted = resolvePickpocketAfterRoll({
    encounterId: "the-shipment",
    encounter: pierEncounter,
    pocketId: "silas-scrollcase",
    actorId: actor.id,
    characters: [actor, victim, onlooker],
    result: { total: 15, success: true },
    lighting: "bright",
    round: 1,
    factionId: "city-watch",
  })
  assert.ok(spotted.incident)
  assert.deepEqual(spotted.incident.witnessIds, ["watch-1"])
  assert.equal(spotted.incident.fineCp, MAJOR_FINE_CP)
  assert.equal(spotted.worldState.attitudes["watch-1"], "unfriendly")
  assert.equal(spotted.worldState.factions["city-watch"], -15)

  // Option 1: Pay fine (deducts 2500 cp from 4000 -> 1500 cp)
  const fined = resolveCrimeResponse({
    incidentId: spotted.incident.id,
    action: "pay-fine",
    sheet: spotted.updatedHeroSheet!,
    crime: spotted.crime,
  })
  assert.equal(fined.ok, true)
  assert.equal(fined.sheet.copper, 4000 - MAJOR_FINE_CP)
  assert.equal(fined.crime.incidents[0].status, "fined")

  // Option 2: Bribe with Persuasion discount (half fine = 1250 cp)
  const bribed = resolveCrimeResponse({
    incidentId: spotted.incident.id,
    action: "bribe",
    bribeDiscount: true,
    sheet: spotted.updatedHeroSheet!,
    crime: spotted.crime,
  })
  assert.equal(bribed.ok, true)
  assert.equal(bribed.sheet.copper, 4000 - 1250)
  assert.equal(bribed.crime.incidents[0].status, "bribed")

  // Option 3: Talk down
  const talked = resolveCrimeResponse({
    incidentId: spotted.incident.id,
    action: "talk-down",
    rollSuccess: true,
    sheet: spotted.updatedHeroSheet!,
    crime: spotted.crime,
  })
  assert.equal(talked.ok, true)
  assert.equal(talked.crime.incidents[0].status, "talked-down")

  // Option 4: Surrender -> jailed in kordavos-watchhouse-cell -> post bail -> returns to original encounter!
  const jailed = resolveCrimeResponse({
    incidentId: spotted.incident.id,
    action: "surrender",
    sheet: spotted.updatedHeroSheet!,
    crime: spotted.crime,
    currentEncounterId: "the-harvest-festival",
    jailEncounterId: "kordavos-watchhouse-cell",
  })
  assert.equal(jailed.ok, true)
  assert.equal(jailed.transitionTo, "kordavos-watchhouse-cell")
  assert.equal(jailed.crime.returnEncounterId, "the-harvest-festival")
  assert.equal(jailed.crime.incidents[0].status, "jailed")

  const bailed = resolveCrimeResponse({
    action: "post-bail",
    sheet: jailed.sheet,
    crime: jailed.crime,
  })
  assert.equal(bailed.ok, true)
  assert.equal(bailed.transitionTo, "the-harvest-festival")
  assert.equal(bailed.crime.incidents[0].status, "fined")

  // A crime once settled is never paid for again, and a fine does not open a cell: that is what bail is for.
  for (const settled of [fined, bribed, talked, bailed]) {
    for (const action of ["pay-fine", "post-bail", "bribe", "surrender"] as const) {
      const again = resolveCrimeResponse({ incidentId: spotted.incident.id, action, sheet: settled.sheet, crime: settled.crime })
      assert.equal(again.ok, false, `${action} on a crime ${settled.crime.incidents[0].status}`)
    }
  }
  assert.equal(resolveCrimeResponse({ incidentId: spotted.incident.id, action: "pay-fine", sheet: jailed.sheet, crime: jailed.crime }).ok, false)
  assert.equal(resolveCrimeResponse({ incidentId: spotted.incident.id, action: "post-bail", sheet: spotted.updatedHeroSheet!, crime: spotted.crime }).ok, false)

  // Non-pickpocket witnessed lockpicking records incident cleanly
  const lockCrime = recordWitnessedCrime({
    encounterId: "the-wine-cellar",
    offenderId: actor.id,
    offense: "lockpicking",
    targetId: "vault-lock",
    characters: [actor, guard("clive")],
    witnessedBy: ["clive"],
    lighting: "bright",
  })
  assert.ok(lockCrime.incident)
  assert.equal(lockCrime.incident.fineCp, PETTY_FINE_CP)
})
