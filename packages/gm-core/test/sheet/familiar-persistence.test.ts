import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { buildNextTurnFromProgression } from "../../src/services/advance-turn-builder-service"
import { wildCompanion } from "../../src/sheet/classes/druid"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { withHitPoints } from "../../src/sheet/hit-points"
import { type EncounterFloor, placeCharacters } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { castSpell, spellById } from "../../src/sheet/spells"
import {
  carrySummonsAcrossScenes,
  dismissSummon,
  expireSummonsOnLongRest,
  recallSummon,
  shouldCarrySummonAcrossScenes,
  summonMetaOf,
  withSummoned,
} from "../../src/sheet/summoned"
import type { Concentration, SpellEffect, TurnEffect } from "../../src/sheet/turn-effect"
import type { Turn, TurnCharacter } from "../../src/types/adventure"
import type { AdventurePlan } from "../../src/types/adventure-plan"
import type { Master } from "../../src/types/character"
import { hasFled, isDismissed, takesTurn } from "../../src/utils/turn-actors"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"

const spell = (id: string) => spellById.get(id) as NonNullable<ReturnType<typeof spellById.get>>
const readSheet = (path: string) => (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  healthPercent?: number
  initiative?: number
  isComplete?: boolean
  hasReplied?: boolean
  dead?: true
  fled?: true
  master?: Master
  position?: { x: number; y: number }
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
  concentration?: Concentration
  turnEffects?: TurnEffect[]
  featureUses?: Record<string, number>
  spellSlots?: number[]
}

const lyra: Character = {
  id: "lyra",
  name: "Lyra",
  type: "pc",
  sheet: readSheet("covert-cargo/characters/1749159962941.json"),
  hitPoints: 6,
  healthPercent: 100,
  initiative: 12,
  isComplete: true,
  position: { x: 0, y: 0 },
}

const druidPick = { class: "druid", species: "human", background: "sage" } as unknown as CreationPick
const druidBuilt = createSheet(druidPick, autoCreate(druidPick))
if ("problems" in druidBuilt) throw new Error(druidBuilt.problems.join("; "))
const druid: Character = {
  id: "silvan",
  name: "Silvan",
  type: "pc",
  sheet: { ...druidBuilt.sheet, level: 2 },
  hitPoints: 15,
  healthPercent: 100,
  initiative: 11,
  position: { x: 10, y: 0 },
}

const ones = () => 1
const ten = () => 10

const testFloor: EncounterFloor = {
  solids: [],
  doors: [],
  places: [{ id: "hearth", label: "the hearth", at: { x: 20, y: 10 } }],
  cast: [{ id: "guard", at: { x: 30, y: 0 } }],
  party: [
    { id: "p1", at: { x: 10, y: 10 } },
    { id: "p2", at: { x: 15, y: 10 } },
  ],
  spare: [{ x: 20, y: 10 }],
  set: "tavern",
}

test("summoning spells and Druid Wild Companion stamp typed persistence metadata", () => {
  const fam = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "owl-fey", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  assert.deepEqual(summonMetaOf(fam), {
    summonerId: "lyra",
    companionKind: "familiar",
    persistsAcrossScenes: true,
    expiresOnLongRest: false,
    dismissed: false,
  })
  assert.equal(fam.master?.summonerId, "lyra")
  assert.equal(fam.master?.companionKind, "familiar")
  assert.equal(fam.master?.persistsAcrossScenes, true)

  const steed = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-steed"), targets: [], level: 2, choice: "celestial", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  assert.deepEqual(summonMetaOf(steed), {
    summonerId: "lyra",
    companionKind: "steed",
    persistsAcrossScenes: true,
    expiresOnLongRest: false,
    dismissed: false,
  })

  const wild = wildCompanion({ characters: [druid as never], druidId: "silvan", form: "raven", d20: ten }).characters.find((c) => c.master?.summoned)!
  assert.deepEqual(summonMetaOf(wild), {
    summonerId: "silvan",
    companionKind: "familiar",
    persistsAcrossScenes: true,
    expiresOnLongRest: true,
    dismissed: false,
  })

  const dragon = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("summon-dragon"), targets: [], level: 5, choice: "fire", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  assert.deepEqual(summonMetaOf(dragon), {
    summonerId: "lyra",
    companionKind: "summon",
    persistsAcrossScenes: true,
    expiresOnLongRest: false,
    dismissed: false,
  })

  const animated = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("animate-objects"), targets: [], level: 5, d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  assert.deepEqual(summonMetaOf(animated), {
    summonerId: "lyra",
    companionKind: "summon",
    persistsAcrossScenes: false,
    expiresOnLongRest: false,
    dismissed: false,
  })

  const skelly = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("animate-dead"), targets: [], level: 3, choice: "skeleton", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  assert.deepEqual(summonMetaOf(skelly), {
    summonerId: "lyra",
    companionKind: "summon",
    persistsAcrossScenes: true,
    expiresOnLongRest: true,
    dismissed: false,
  })
})

test("persistent familiars and steeds travel across scenes keeping HP, lasting conditions, form, and clean placement beside summoner", () => {
  const castFam = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "hawk-celestial", d20: () => 9, roll: ones })
  const rawFam = castFam.characters.find((c) => c.master?.summoned)!
  // Give the familiar a lasting condition (poisoned) and an encounter-only condition (prone), plus an active turnEffect.
  const damagedFam: Character = {
    ...rawFam,
    conditions: [
      { id: "poisoned", span: "lasting" },
      { id: "prone", span: "turn" },
    ],
    turnEffects: [{ id: "dodging", by: rawFam.id, turns: 2 }],
    position: { x: 99, y: 99 },
  }

  const castSteed = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-steed"), targets: [], level: 2, choice: "fey", d20: ten, roll: ones })
  const rawSteed = castSteed.characters.find((c) => c.master?.summoned)!
  const hurtSteed = withHitPoints(rawSteed, 14)

  const animObjects = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("animate-objects"), targets: [], level: 5, d20: ten, roll: ones }).characters.filter(
    (c) => c.master?.summoned
  )

  const artifacts = {
    characterSheets: {
      premadeCharacters: {
        lyra: { sheet: { ...lyra, image: "", archetype: "Wizard", race: "Elf", appearance: "", attributes: { strength: 8, dexterity: 14, constitution: 12, intelligence: 16, wisdom: 12, charisma: 10 } } },
      },
      npcs: {},
    },
    manifest: { level: 1 },
  }

  const next = buildLocalWikiTurnCharacters({
    artifacts: artifacts as unknown as Parameters<typeof buildLocalWikiTurnCharacters>[0]["artifacts"],
    encounter: { npcRefs: [] } as unknown as Parameters<typeof buildLocalWikiTurnCharacters>[0]["encounter"],
    players: [{ userId: "u1", characterId: "lyra" }],
    existingPlayerCharacters: [{ ...lyra, concentration: { spell: "animate-objects" } }] as unknown as Parameters<typeof buildLocalWikiTurnCharacters>[0]["existingPlayerCharacters"],
    existingNpcs: [damagedFam, hurtSteed, ...animObjects] as unknown as Parameters<typeof buildLocalWikiTurnCharacters>[0]["existingNpcs"],
  })

  const carriedIds = next.filter((c) => c.master?.summoned).map((c) => c.id)
  assert.deepEqual(carriedIds.sort(), [damagedFam.id, hurtSteed.id].sort(), "familiar and steed persist while 1-minute Animate Objects expire")

  const nextHero = next.find((c) => c.id === "lyra")!
  const nextFam = next.find((c) => c.id === damagedFam.id)!
  const nextSteed = next.find((c) => c.id === hurtSteed.id)!

  // Form, HP, lasting conditions, and summoner link are preserved; encounter-only conditions & turnEffects cleared.
  assert.equal(nextFam.statBlock, rawFam.statBlock)
  assert.equal(nextFam.master?.summonerId, "lyra")
  assert.equal(nextFam.master?.companionKind, "familiar")
  assert.deepEqual(
    nextFam.conditions?.map((c) => c.id),
    ["poisoned"]
  )
  assert.equal(nextFam.turnEffects, undefined)
  assert.equal(nextFam.isComplete, false)

  assert.equal(nextSteed.hitPoints, 14)
  assert.equal(nextSteed.initiative, nextHero.initiative, "steed shares its summoner's new initiative")
  assert.equal(nextSteed.master?.companionKind, "steed")

  // Placed cleanly beside Lyra on the new floor (old position 99,99 was discarded on set change).
  const placed = placeCharacters(next, testFloor)
  const heroPos = placed.find((c) => c.id === "lyra")!.position!
  const famPos = placed.find((c) => c.id === damagedFam.id)!.position!
  const steedPos = placed.find((c) => c.id === hurtSteed.id)!.position!
  assert.ok(Math.hypot(famPos.x - heroPos.x, famPos.y - heroPos.y) <= 10, "familiar placed beside summoner")
  assert.ok(Math.hypot(steedPos.x - heroPos.x, steedPos.y - heroPos.y) <= 10, "steed placed beside summoner")
  assert.ok(Math.hypot(famPos.x - steedPos.x, famPos.y - steedPos.y) >= 4, "familiar and steed do not overlap")
})

test("dead summons, dead summoners, and broken-concentration summons do not carry across scenes", () => {
  const dragon = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("summon-dragon"), targets: [], level: 5, choice: "fire", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!
  const fam = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "owl-fey", d20: ten, roll: ones }).characters.find(
    (c) => c.master?.summoned
  )!

  // Summon Dragon stays while Lyra concentrates, drops when Lyra is no longer concentrating.
  assert.equal(shouldCarrySummonAcrossScenes(dragon, [{ ...lyra, concentration: { spell: "summon-dragon" } }]), true)
  assert.equal(shouldCarrySummonAcrossScenes(dragon, [{ ...lyra, concentration: undefined }]), false)

  // Dead familiar or 0-HP familiar does not carry over.
  assert.equal(shouldCarrySummonAcrossScenes({ ...fam, dead: true }, [lyra]), false)
  assert.equal(shouldCarrySummonAcrossScenes({ ...fam, hitPoints: 0, healthPercent: 0 }, [lyra]), false)

  // Familiar does not carry over if its summoner died.
  assert.equal(shouldCarrySummonAcrossScenes(fam, [{ ...lyra, dead: true }]), false)
})

test("familiar pocket-dimension dismissal persists across scenes and recall places it beside its summoner", () => {
  const cast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "cat-fey", d20: ten, roll: ones })
  const famId = cast.characters.find((c) => c.master?.summoned)!.id

  // Temporarily dismiss familiar to pocket dimension.
  const dismissed = dismissSummon(cast.characters, famId)
  assert.equal(dismissed.problem, undefined)
  assert.match(dismissed.fact ?? "", /pocket dimension/)
  const tucked = dismissed.characters.find((c) => c.id === famId)!
  assert.equal(isDismissed(tucked), true)
  assert.equal(hasFled(tucked), true)
  assert.equal(takesTurn(tucked), false)
  assert.equal(tucked.position, undefined)
  assert.equal(tucked.fled, undefined, "temporary dismissal keeps familiar in roster")

  // Carries across scenes while dismissed, and placeCharacters leaves it off the floor.
  const nextChars = carrySummonsAcrossScenes({
    existingNpcs: [tucked],
    existingPlayers: [lyra],
    nextCharacters: [{ ...lyra, initiative: 15, position: undefined }],
    d20: () => 8,
  })
  assert.equal(nextChars.some((c) => c.id === famId), true)
  const placedNext = placeCharacters(nextChars, testFloor)
  assert.equal(placedNext.find((c) => c.id === famId)?.position, undefined, "dismissed familiar stays off floor until recalled")

  // Recalling brings it back beside Lyra and lets it act again.
  const recalled = recallSummon(placedNext, famId, testFloor.solids)
  assert.equal(recalled.problem, undefined)
  assert.match(recalled.fact ?? "", /recalls/)
  const back = recalled.characters.find((c) => c.id === famId)!
  assert.equal(isDismissed(back), false)
  assert.equal(hasFled(back), false)
  assert.equal(takesTurn(back), true)
  assert.ok(back.position, "recalled familiar gets a floor position beside its summoner")

  // Permanent dismissal sets fled: true and does not carry across scenes.
  const forever = dismissSummon(recalled.characters, famId, { forever: true })
  const gone = forever.characters.find((c) => c.id === famId)!
  assert.equal(gone.fled, true)
  assert.equal(shouldCarrySummonAcrossScenes(gone, [lyra]), false)
})

test("Long Rest expires Wild Companion and Animate Dead while keeping Find Familiar and Find Steed", () => {
  const wild = wildCompanion({ characters: [druid as never], druidId: "silvan", form: "owl", d20: ten }).characters
  const famCast = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "owl-fey", d20: ten, roll: ones })
  const steedCast = castSpell({ characters: famCast.characters, casterId: "lyra", spell: spell("find-steed"), targets: [], level: 2, choice: "fey", d20: ten, roll: ones })
  const deadCast = castSpell({ characters: steedCast.characters, casterId: "lyra", spell: spell("animate-dead"), targets: [], level: 3, choice: "zombie", d20: ten, roll: ones })

  const party: Character[] = [...deadCast.characters, ...(wild as Character[])]
  const res = expireSummonsOnLongRest(party, new Set(["lyra", "silvan"]))

  assert.equal(res.expired.length, 2, "Wild Companion and Animate Dead expire on Long Rest")
  assert.equal(res.characters.find((c) => c.master?.spell === "wild-companion")?.fled, true)
  assert.equal(res.characters.find((c) => c.master?.spell === "animate-dead")?.fled, true)
  assert.equal(res.characters.find((c) => c.master?.spell === "find-familiar")?.fled, undefined)
  assert.equal(res.characters.find((c) => c.master?.spell === "find-steed")?.fled, undefined)

  // Custom companion with explicit expiresOnLongRest: true only expires when its own summoner rests.
  const custom = withSummoned({
    characters: [lyra],
    casterId: "lyra",
    spell: "custom-pet",
    summons: [{ statBlock: "wolf", name: "Spirit Wolf", initiative: "after", companionKind: "companion", persistsAcrossScenes: true, expiresOnLongRest: true }],
    d20: ten,
  }).characters
  assert.equal(expireSummonsOnLongRest(custom, new Set(["silvan"])).expired.length, 0)
  assert.equal(expireSummonsOnLongRest(custom, new Set(["lyra"])).expired.length, 1)
})

test("legacy encounter transition carries persistent familiars while dropping combat-only summons", () => {
  const withFam = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("find-familiar"), targets: [], choice: "owl-fey", d20: ten, roll: ones }).characters
  const withAnim = castSpell({ characters: withFam, casterId: "lyra", spell: spell("animate-objects"), targets: [], level: 5, d20: ten, roll: ones }).characters
  const turn: Turn = {
    id: "t1",
    adventureId: "adv1",
    encounterId: "enc1",
    title: "Scene 1",
    story: [],
    characters: withAnim.map((c) => ({ ...c, image: "", archetype: "", race: "", appearance: "", userId: "u1", healthPercent: 100, hitPoints: c.hitPoints ?? 6, initiative: c.initiative ?? 10 })) as unknown as TurnCharacter[],
  }
  const plan: AdventurePlan = {
    id: "plan1",
    title: "Test",
    overview: "",
    npcs: {},
    sections: [
      {
        title: "Act 1",
        summary: "",
        scenes: [
          {
            title: "S1",
            summary: "",
            encounters: [
              { id: "enc1", title: "Scene 1", intro: "", instructions: "", npc: [], transitions: [{ encounter: "enc2", condition: "go" }] },
              { id: "enc2", title: "Scene 2", intro: "You enter the hall.", instructions: "", npc: [], transitions: [] },
            ],
          },
        ],
      },
    ],
  }
  const built = buildNextTurnFromProgression({
    turn,
    plan,
    allTurns: [{ encounterId: "enc1", order: 1 }],
    adventureId: "adv1",
    currentEncounterTitle: "Scene 1",
    llmResult: { nextEncounterId: "enc2", story: [] },
  })
  assert.equal(built.status, "turn_built")
  if (built.status === "turn_built") {
    const summons = built.turn.characters.filter((c) => c.master?.summoned)
    assert.deepEqual(
      summons.map((c) => c.master?.spell),
      ["find-familiar"]
    )
  }
})
