import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { type HazardCharacter, evaluateHazardAction, hazardsWords } from "../../src/sheet/hazards"
import {
  type EncounterHazards,
  emptyHazardState,
  hazardKey,
  lockStatusOf,
  propStateOf,
  revealedHotspotIds,
} from "../../src/sheet/hazards-state"
import { evaluatePropAction, resolvePropAttempt } from "../../src/sheet/props"
import type { Sheet } from "../../src/sheet/sheet"

const by = { step: "reply" as const, character: "hero-1" }

function makeHero(overrides?: { id?: string; name?: string; hp?: number; pack?: Sheet["pack"]; items?: Sheet["items"] }): HazardCharacter {
  const sheet: Sheet = {
    class: "fighter",
    level: 1,
    species: "human",
    background: "soldier",
    abilityScores: { str: 14, dex: 12, con: 14, int: 12, wis: 12, cha: 10 },
    classSkills: ["athletics", "perception"],
    weapons: ["longsword"],
    weaponMasteries: ["longsword"],
    ...(overrides?.pack ? { pack: overrides.pack } : {}),
    ...(overrides?.items ? { items: overrides.items } : {}),
  }
  return {
    id: overrides?.id ?? "hero-1",
    name: overrides?.name ?? "Lyra",
    type: "pc",
    sheet,
    hitPoints: overrides?.hp ?? 12,
    healthPercent: 100,
  }
}

const encId = "mansion-vault"

const vaultEncounter: EncounterHazards = {
  traps: [
    {
      id: "chest-needle",
      label: "Poison Needle Trap",
      hidden: true,
      detectDc: 14,
      detectSkills: ["perception", "investigation"],
      disarmDc: 14,
      trigger: "open",
      effect: {
        save: "con",
        dc: 14,
        damage: { dice: "1d6", type: "poison" },
        condition: { id: "poisoned", span: "minute" },
      },
    },
  ],
  locks: [
    {
      id: "iron-door-lock",
      label: "Iron Door Lock",
      dc: 15,
      keyItemId: "iron-key",
      unlocksFlag: "vault.doorUnlocked",
    },
    {
      id: "chest-lock",
      label: "Strongbox Lock",
      dc: 14,
      keyItemId: "brass-key",
    },
  ],
  props: [
    {
      id: "iron-door",
      label: "Iron Vault Door",
      kind: "door",
      lockId: "iron-door-lock",
      keyItemId: "iron-key",
      setsFlag: "vault.doorOpened",
    },
    {
      id: "strongbox",
      label: "Blackthorn Strongbox",
      kind: "chest",
      lockId: "chest-lock",
      keyItemId: "brass-key",
      trapId: "chest-needle",
      loot: [
        { id: "gold-coin", copper: 2000 },
        { id: "signet", pack: { id: "blackthorn-signet", kind: "custom", name: "Blackthorn Signet" } },
      ],
    },
    {
      id: "wall-lever",
      label: "Hidden Wall Lever",
      kind: "lever",
      activatesPropId: "iron-door",
      revealsHotspotId: "secret-stair",
      setsFlag: "vault.leverPulled",
    },
    {
      id: "toggle-switch",
      label: "Portcullis Winch",
      kind: "lever",
      toggleable: true,
    },
    {
      id: "archive-ledger",
      label: "Drakovan Ledger",
      kind: "book",
      readText: "Records of illicit smuggling contracts signed by Lord Drakovan.",
      setsFlag: "vault.readLedger",
      loot: [{ id: "pressed-key", pack: { id: "brass-key", kind: "custom", name: "Brass Key" } }],
    },
  ],
}

describe("engine-tracked doors, chests, levers, and books", () => {
  it("lets only the bearer use Ilmarin to open and reseal an arcane lock without spending the Key", () => {
    const character = makeHero({ pack: [{ id: "key-of-ilmarin", kind: "custom", name: "Key of Ilmarin" }] })
    const encounter = { ...vaultEncounter, locks: [{ ...vaultEncounter.locks![0], arcaneLock: true }] }
    const args = { character, encounter, encounterId: encId, hazardId: "iron-door-lock" }
    assert.notEqual(evaluateHazardAction({ ...args, character: makeHero(), action: "unlock" })?.kind, "auto-unlock")
    assert.notEqual(evaluateHazardAction({ ...args, action: "detect" })?.kind, "auto-unlock")
    const unlocked = evaluateHazardAction({ ...args, action: "unlock" })
    assert(unlocked?.kind === "auto-unlock")
    const sealed = evaluateHazardAction({ ...args, state: unlocked.state, action: "lock" })
    assert(sealed?.kind === "auto-lock")
    assert.equal(lockStatusOf(sealed.state, encId, args.hazardId), "locked")
    assert.equal(sealed.worldEffects, undefined)
    const door = evaluatePropAction({ ...args, state: sealed.state, propId: "iron-door", action: "open" })
    assert(door?.kind === "prop-attempt")
    const opened = resolvePropAttempt({ ...args, state: sealed.state, attempt: door.attempt, actorId: character.id, characters: [character], d20: () => 10, roll: () => 3, by })
    assert.equal(propStateOf(opened.state, encId, encounter.props![0]).open, true)
    assert.equal(opened.characters[0].sheet?.pack?.[0].id, "key-of-ilmarin")
  })

  it("refuses opening a locked door without its key, then unlocks, opens, closes, and re-locks with key", () => {
    const noKeyHero = makeHero()
    const blocked = evaluatePropAction({
      encounterId: encId,
      encounter: vaultEncounter,
      character: noKeyHero,
      propId: "iron-door",
      action: "open",
    })
    assert.equal(blocked?.kind, "ruling")
    if (blocked?.kind === "ruling") assert.equal(blocked.ruling.name, "Locked")

    const keyedHero = makeHero({ pack: [{ id: "iron-key", kind: "custom", name: "Iron Key" }] })
    const openEval = evaluatePropAction({
      encounterId: encId,
      encounter: vaultEncounter,
      character: keyedHero,
      propId: "iron-door",
      action: "open",
    })
    assert.equal(openEval?.kind, "prop-attempt")
    assert(openEval && openEval.kind === "prop-attempt")

    const opened = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: openEval.attempt,
      actorId: keyedHero.id,
      characters: [keyedHero],
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(opened.state, encId, vaultEncounter.props![0]).open, true)
    assert.equal(propStateOf(opened.state, encId, vaultEncounter.props![0]).locked, false)
    assert.equal(lockStatusOf(opened.state, encId, "iron-door-lock"), "unlocked")
    assert.deepEqual(opened.worldEffects.setFlags, { "vault.doorUnlocked": true, "vault.doorOpened": true })

    // Closing & re-locking syncs back to lock state
    const closed = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "iron-door", action: "close" },
      actorId: keyedHero.id,
      characters: [keyedHero],
      state: opened.state,
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(closed.state, encId, vaultEncounter.props![0]).open, false)

    const relocked = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "iron-door", action: "lock" },
      actorId: keyedHero.id,
      characters: [keyedHero],
      state: closed.state,
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(relocked.state, encId, vaultEncounter.props![0]).locked, true)
    assert.equal(lockStatusOf(relocked.state, encId, "iron-door-lock"), "locked")

    // Broken lock cannot be re-locked
    const brokenState = emptyHazardState()
    brokenState.locks[hazardKey(encId, "iron-door-lock")] = "broken"
    const lockBroken = evaluatePropAction({
      encounterId: encId,
      encounter: vaultEncounter,
      state: brokenState,
      character: keyedHero,
      propId: "iron-door",
      action: "lock",
    })
    assert.equal(lockBroken?.kind, "ruling")
    if (lockBroken?.kind === "ruling") assert.equal(lockBroken.ruling.name, "Lock Broken")
  })

  it("loots a chest once, springs armed trap on open, awards coin/pack, and blocks double-looting", () => {
    const hero = makeHero({ hp: 12, pack: [{ id: "brass-key", kind: "custom", name: "Brass Key" }] })
    const res = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "strongbox", action: "loot" },
      actorId: hero.id,
      characters: [hero],
      d20: () => 2, // fails DC 14 CON save -> takes 1d6=4 poison damage + poisoned
      roll: () => 4,
      by,
    })
    assert.equal(propStateOf(res.state, encId, vaultEncounter.props![1]).open, true)
    assert.equal(propStateOf(res.state, encId, vaultEncounter.props![1]).looted, true)
    assert.equal(res.characters[0].hitPoints, 8)
    assert.equal(res.updatedHeroSheet?.copper, 2000)
    assert.ok(res.updatedHeroSheet?.pack?.some((e) => e.id === "blackthorn-signet"))

    // Second loot attempt refused cleanly
    const again = evaluatePropAction({
      encounterId: encId,
      encounter: vaultEncounter,
      state: res.state,
      character: res.characters[0],
      propId: "strongbox",
      action: "loot",
    })
    assert.equal(again?.kind, "ruling")
    if (again?.kind === "ruling") assert.equal(again.ruling.name, "Already Looted")
  })

  it("pulls a lever to open/unlock linked door, reveal hotspot, and supports toggleable levers", () => {
    const hero = makeHero()
    const pulled = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "wall-lever", action: "pull" },
      actorId: hero.id,
      characters: [hero],
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(pulled.state, encId, vaultEncounter.props![2]).pulled, true)
    assert.equal(propStateOf(pulled.state, encId, vaultEncounter.props![0]).open, true)
    assert.equal(propStateOf(pulled.state, encId, vaultEncounter.props![0]).locked, false)
    assert.equal(lockStatusOf(pulled.state, encId, "iron-door-lock"), "unlocked")
    assert.equal(revealedHotspotIds(encId, vaultEncounter, pulled.state).has("secret-stair"), true)

    // Non-toggleable lever refuses second pull
    const second = evaluatePropAction({
      encounterId: encId,
      encounter: vaultEncounter,
      state: pulled.state,
      character: hero,
      propId: "wall-lever",
      action: "pull",
    })
    assert.equal(second?.kind, "ruling")
    if (second?.kind === "ruling") assert.equal(second.ruling.name, "Already Pulled")

    // Toggleable lever flips back and forth
    const t1 = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "toggle-switch", action: "pull" },
      actorId: hero.id,
      characters: [hero],
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(t1.state, encId, vaultEncounter.props![3]).pulled, true)
    const t2 = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "toggle-switch", action: "pull" },
      actorId: hero.id,
      characters: [hero],
      state: t1.state,
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(t2.state, encId, vaultEncounter.props![3]).pulled, false)
  })

  it("reads a book, reveals text, sets flag, awards tucked item once, and formats hazardsWords cleanly", () => {
    const hero = makeHero()
    // Before reading, hazardsWords hides book text and chest loot
    const beforeWords = hazardsWords(encId, vaultEncounter)
    assert.match(beforeWords, /Book "archive-ledger" \(Drakovan Ledger\): unread/)
    assert.equal(beforeWords.includes("Lord Drakovan"), false)
    assert.equal(beforeWords.includes("Blackthorn Signet"), false)

    const r1 = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "archive-ledger", action: "read" },
      actorId: hero.id,
      characters: [hero],
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(propStateOf(r1.state, encId, vaultEncounter.props![4]).read, true)
    assert.deepEqual(r1.worldEffects.setFlags, { "vault.readLedger": true })
    assert.ok(r1.updatedHeroSheet?.pack?.some((e) => e.id === "brass-key"))
    assert.match(r1.facts[0], /Lord Drakovan/)

    // After reading, hazardsWords shows the read text; re-reading does not duplicate loot
    const afterWords = hazardsWords(encId, vaultEncounter, r1.state)
    assert.match(afterWords, /Book "archive-ledger" \(Drakovan Ledger\): read — "Records of illicit/)

    const r2 = resolvePropAttempt({
      encounterId: encId,
      encounter: vaultEncounter,
      attempt: { propId: "archive-ledger", action: "read" },
      actorId: hero.id,
      characters: r1.characters,
      state: r1.state,
      d20: () => 10,
      roll: () => 3,
      by,
    })
    assert.equal(r2.loot.length, 0)
    assert.deepEqual(r2.worldEffects, {})
  })
})
