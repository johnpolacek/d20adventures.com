import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { GmPorts } from "../../src/ports"
import { checkImprovisedExitEvidence, createDetailedExitCheck, evaluateImprovisedResolution } from "../../src/services/exit-check-service"
import { buildNpcOutcomePrompt } from "../../src/services/npc-turn-generation-service"
import { activePocketsOf, type CrimeCharacter, evaluatePickpocket, pocketsWords } from "../../src/sheet/crime"
import { evaluateHazardAction, type HazardCharacter } from "../../src/sheet/hazards"
import { type EncounterHazards, pocketItemDefSchema } from "../../src/sheet/hazards-state"
import { evaluatePropAction, resolvePropAttempt } from "../../src/sheet/props"
import type { StoryBeat } from "../../src/story/beats"
import { isJailEncounter, jailed } from "../../src/story/crime-state"
import { CROSSING, findReadingPayer, resolveReadingPayment, roadDeparture } from "../../src/story/road"
import type { TurnCharacter } from "../../src/types/adventure"
import { activeEncounter } from "../../src/wiki-adventures/active-encounter"
import { gmNotesWithRules } from "../../src/wiki-adventures/player-safety"
import {
  assembleGameplayContextPacket,
  buildWikiEncounterProgressionPrompt,
  roundNote,
  sharedClockNote,
  sharedClockRound,
} from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

const makeHero = (id: string, name: string, copper = 0, pack: Array<{ id: string; kind: "custom" | "equipment"; name?: string }> = []): TurnCharacter =>
  ({
    id,
    name,
    type: "pc",
    image: "",
    archetype: "Rogue",
    race: "Halfling",
    appearance: "Quick and watchful",
    initiative: 14,
    hitPoints: 20,
    healthPercent: 100,
    sheet: {
      class: "rogue",
      level: 3,
      species: "halfling",
      background: "criminal",
      abilityScores: { str: 10, dex: 16, con: 14, int: 12, wis: 12, cha: 12 },
      classSkills: ["acrobatics", "deception", "perception", "persuasion"],
      expertise: ["stealth", "sleight-of-hand"],
      armor: "leather-armor",
      weapons: ["dagger"],
      weaponMasteries: ["dagger"],
      copper,
      pack,
      items: [],
    },
  }) as unknown as TurnCharacter

const makeNpc = (id: string, name: string): TurnCharacter =>
  ({
    id,
    name,
    type: "npc",
    image: "",
    archetype: "Spy",
    race: "Human",
    appearance: "Quiet smuggler",
    statBlock: "spy",
    initiative: 10,
    hitPoints: 18,
    healthPercent: 100,
  }) as unknown as TurnCharacter

function makeRuntimeArtifacts(encounters: Record<string, RuntimeEncounter>, startEncounterId: string): RuntimeArtifacts {
  const allTransitions = Object.values(encounters).flatMap((enc) => enc.transitions)
  return {
    manifest: {
      settingId: "realm-of-myr",
      adventureId: "agency-foundations-test",
      planId: "agency-foundations-test",
      title: "Agency Foundations Test",
      startEncounterId,
      contentVersion: "1",
      contentHash: "hash-foundations",
    },
    encounters,
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, items: {}, factions: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: {} },
    graph: {
      startEncounterId,
      encounterTransitions: allTransitions,
      typedLinks: [],
    },
    retrievalIndex: { records: [] },
    validationReport: { mode: "publish", status: "valid", summary: { errors: 0, warnings: 0, info: 0 }, findings: [] },
  } as unknown as RuntimeArtifacts
}

function makeEncounter(id: string, overrides: Partial<RuntimeEncounter> = {}): RuntimeEncounter {
  return {
    id,
    type: "encounter",
    title: id,
    settingId: "realm-of-myr",
    adventureId: "agency-foundations-test",
    contentVersion: "1",
    sourcePath: `encounters/${id}.md`,
    sourceHash: id,
    assetIds: [],
    npcRefs: [],
    sections: { intro: `Intro for ${id}.`, gmNotes: `Notes for ${id}.` },
    typedLinks: [],
    transitions: [],
    validationStatus: "valid",
    ...overrides,
  }
}

describe("Thread 1 Guided Agency Foundations", () => {
  describe("SYS-1: Improvised objective resolution evidence, round-end objective, and decider fallback", () => {
    const hero = makeHero("lyra", "Lyra")
    const npc = makeNpc("silas", "Silas")
    const encounterMeta = {
      settableFlags: ["scene.cleared"],
      locks: [{ id: "crate-lock", label: "Iron Padlock", dc: 15 }],
      props: [{ id: "lever-1", label: "Bottle Latch", kind: "lever" as const }],
      puzzles: [],
      secrets: [],
      pockets: [],
    }

    it("accepts utility spells, enemy failed saves, resolved prop/lock beats, and prior-round rolls", () => {
      // Utility spell (Speak with Animals — no dice roll)
      const utilityEv = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [
            {
              kind: "feature",
              by: { step: "roll", character: "lyra" },
              character: "lyra",
              name: "Speak with Animals",
              spell: "speak-with-animals",
              text: "Lyra casts Speak with Animals.",
            },
          ],
        },
        undefined,
        { encounter: encounterMeta }
      )
      assert.equal(utilityEv.hasSettledRoll, true)

      // Save-based spell (Charm Person) where the enemy FAILS the save
      const charmFailedSave = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [
            {
              kind: "feature",
              by: { step: "roll", character: "lyra" },
              character: "lyra",
              name: "Charm Person",
              spell: "charm-person",
              target: "silas",
              text: "Lyra casts Charm Person on Silas.",
            },
            {
              kind: "roll",
              by: { step: "roll", character: "lyra" },
              character: "silas",
              name: "Silas",
              check: "Wisdom Saving Throw",
              natural: 4,
              total: 5,
              dc: 14,
              success: false,
              spell: "Charm Person",
            },
          ],
        },
        undefined,
        { encounter: encounterMeta }
      )
      assert.equal(charmFailedSave.hasSettledRoll, true)

      // Save-based spell where the enemy PASSES the save must NOT count as hero backing
      const charmPassedSave = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [
            {
              kind: "feature",
              by: { step: "roll", character: "lyra" },
              character: "lyra",
              name: "Charm Person",
              spell: "charm-person",
              target: "silas",
              text: "Lyra casts Charm Person on Silas.",
            },
            {
              kind: "roll",
              by: { step: "roll", character: "lyra" },
              character: "silas",
              name: "Silas",
              check: "Wisdom Saving Throw",
              natural: 18,
              total: 19,
              dc: 14,
              success: true,
              spell: "Charm Person",
            },
          ],
        },
        undefined,
        { encounter: encounterMeta }
      )
      assert.equal(charmPassedSave.hasSettledRoll, false)

      // Refusal advisory feature beats must NOT count; authored lock/prop feature beats DO count
      const refusalEv = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [
            { kind: "feature", private: true, by: { step: "reply", character: "lyra" }, character: "lyra", name: "Out Of Reach", text: "Too far." },
            { kind: "feature", by: { step: "reply", character: "lyra" }, character: "lyra", name: "Nothing to Steal", text: "Nothing liftable." },
          ],
        },
        undefined,
        { encounter: encounterMeta }
      )
      assert.equal(refusalEv.hasSettledRoll, false)

      const propEv = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [{ kind: "feature", by: { step: "reply", character: "lyra" }, character: "lyra", name: "Bottle Latch", text: "Lyra pulls Bottle Latch." }],
        },
        undefined,
        { encounter: encounterMeta }
      )
      assert.equal(propEv.hasSettledRoll, true)

      // Multi-round setup: passed Stealth in round 1 backs an improvised exit in round 2
      const multiRoundEv = checkImprovisedExitEvidence(
        {
          characters: [hero, npc],
          story: [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra slips out the door." }],
        },
        undefined,
        {
          encounter: encounterMeta,
          priorTurns: [
            {
              story: [
                { kind: "roll", by: { step: "roll", character: "lyra" }, character: "lyra", name: "Lyra", check: "Stealth", natural: 15, total: 18, dc: 14, success: true },
              ],
            },
          ],
        }
      )
      assert.equal(multiRoundEv.hasSettledRoll, true)
    })

    it("scopes world-flag backing to flags mutable in the current encounter (rejecting stale carried flags)", () => {
      // Stale flag from Adventure 1 must NOT satisfy world-state backing in a new encounter
      const stale = checkImprovisedExitEvidence(
        { characters: [hero], story: [] },
        { flags: { "summons.pledgedToWollandora": true } },
        { encounter: encounterMeta }
      )
      assert.equal(stale.hasWorldFlag, false)
      assert.equal(stale.hasAnyBacking, false)

      // Flag mutable in THIS encounter DOES satisfy world-state backing
      const earned = checkImprovisedExitEvidence(
        { characters: [hero], story: [] },
        { flags: { "summons.pledgedToWollandora": true, "scene.cleared": true } },
        { encounter: encounterMeta }
      )
      assert.equal(earned.hasWorldFlag, true)
      assert.equal(earned.hasAnyBacking, true)

      // Baseline diff also catches mutations cleanly
      const verdict = evaluateImprovisedResolution({
        objective: "Slip past the guards.",
        allowedDestinationIds: ["next-room"],
        candidate: { destinationId: "next-room", backing: "world-state", summary: "Cleared the ward." },
        turn: { characters: [hero], story: [] },
        worldState: { flags: { "summons.pledgedToWollandora": true } },
        evidenceOptions: { baselineFlags: { "summons.pledgedToWollandora": true } },
      })
      assert.equal(verdict.accepted, false)
    })

    it("passes Current Encounter Objective into the round-end progression prompt", () => {
      const start = makeEncounter("pier", {
        title: "The Crate",
        objective: "Open the abandoned crate and decide what to do with the Oath Stone.",
        transitions: [
          { fromEncounterId: "pier", toEncounterId: "road", condition: "They head for the road.", sourceText: "road", publishResolved: true },
        ],
      })
      const road = makeEncounter("road", { title: "Marquis Road" })
      const artifacts = makeRuntimeArtifacts({ pier: start, road }, "pier")
      const packet = assembleGameplayContextPacket({
        artifacts,
        contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "agency-foundations-test", planId: "agency-foundations-test", contentVersion: "1", contentHash: "hash-foundations" },
        session: {
          adventureInstanceId: "adv-1",
          currentTurnOrder: 1,
          currentTurn: { id: "t1", adventureId: "adv-1", encounterId: "pier", title: "The Crate", story: [], characters: [hero] },
          allTurns: [],
        },
      })
      assert.equal(packet.currentEncounter.objective, start.objective)
      const prompt = buildWikiEncounterProgressionPrompt(packet)
      assert.ok(prompt.includes(`Current Encounter Objective: ${start.objective}`))
      assert.ok(prompt.includes('"improvised"?:'))
    })

    it("falls through from ports.decider 'none' to LLM improvised check ONLY when settled evidence exists", async () => {
      const start = makeEncounter("pier", {
        objective: "Quietly warn or bypass the owlbear.",
        transitions: [
          { fromEncounterId: "pier", toEncounterId: "prowls", condition: "Hero hides successfully.", sourceText: "prowls", publishResolved: true },
        ],
      })
      const prowls = makeEncounter("prowls")
      const artifacts = makeRuntimeArtifacts({ pier: start, prowls }, "pier")

      let llmCalls = 0
      const ports = {
        content: {
          isWikiAdventure: () => true,
          loadWikiRuntime: async () => ({ artifacts, definition: {} as never, contentRef: {} as never }),
        },
        decider: {
          decide: async () => ({ answers: { exit_choice: { type: "choice", choice: "none", confidence: 0.95, probabilities: { none: 0.95 } } } }),
        },
        llm: {
          generateObject: async () => {
            llmCalls += 1
            return {
              object: {
                met: true,
                improvised: { destinationId: "prowls", backing: "roll", summary: "Speak with Animals calmed the forest scouts." },
              },
            }
          },
        },
      } as unknown as GmPorts

      const checkExit = createDetailedExitCheck(ports)
      // 1. No settled evidence -> decider returns none, zero LLM calls!
      const noEvidence = await checkExit({
        settingId: "realm-of-myr",
        planId: "agency-foundations-test",
        turn: {
          encounterId: "pier",
          characters: [hero],
          story: [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra looks around." }],
        },
      })
      assert.equal(noEvidence.met, false)
      assert.equal(llmCalls, 0)

      // 2. Settled utility spell -> decider returns none, falls through to LLM & validates improvised verdict!
      const withSpell = await checkExit({
        settingId: "realm-of-myr",
        planId: "agency-foundations-test",
        turn: {
          encounterId: "pier",
          characters: [hero],
          story: [
            { kind: "feature", by: { step: "roll", character: "lyra" }, character: "lyra", name: "Speak with Animals", spell: "speak-with-animals", text: "Lyra casts Speak with Animals." },
          ],
        },
      })
      assert.equal(withSpell.met, true)
      assert.equal(withSpell.improvised?.accepted, true)
      assert.equal(withSpell.improvised?.destinationId, "prowls")
      assert.equal(llmCalls, 1)
    })
  })

  describe("RK-2: Road to Kordavos departure votes, split prompt, and shared coin", () => {
    const lyra = makeHero("lyra", "Lyra", 3)
    const poppen = makeHero("poppen", "Poppen", 25)

    it("keeps a departure vote carried alongside a spell/check while withdrawing when a hero stops at the oak", () => {
      const turns: Array<{ encounterId: string; order: number; story: StoryBeat[] }> = [
        {
          encounterId: CROSSING,
          order: 1,
          story: [
            // Lyra casts Disguise Self while taking the river track (adventure.ts now preserves roadAction: "river")
            { kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "I cast Disguise Self and slip down the river track.", roadAction: "river" },
            { kind: "feature", by: { step: "roll", character: "lyra" }, character: "lyra", name: "Disguise Self", spell: "disguise-self", text: "Lyra casts Disguise Self." },
            { kind: "reply", by: { step: "reply", character: "poppen" }, character: "poppen", text: "Right behind you to the barge.", roadAction: "river" },
          ],
        },
      ]
      const departed = roadDeparture(turns, [lyra, poppen])
      assert.equal(departed.next, "the-river-approach")
      assert.equal(departed.payer, "poppen")

      // Stopping at the oak (explicit "stay" or stopping to cast Detect Magic) withdraws Lyra's vote cleanly
      const stayed = roadDeparture(
        [
          ...turns,
          {
            encounterId: CROSSING,
            order: 2,
            story: [{ kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "Wait, stay a moment.", roadAction: "stay" }],
          },
        ],
        [lyra, poppen]
      )
      assert.equal(stayed.next, CROSSING)
    })

    it("prompts clearly when party votes split between South Gate and river", () => {
      const split = roadDeparture(
        [
          {
            encounterId: CROSSING,
            order: 1,
            story: [
              { kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "Take the South Gate.", roadAction: "gate" },
              { kind: "reply", by: { step: "reply", character: "poppen" }, character: "poppen", text: "Take the river track.", roadAction: "river" },
            ],
          },
        ],
        [lyra, poppen]
      )
      assert.equal(split.next, CROSSING)
      assert.equal(split.beats.length, 1)
      assert.ok(split.beats[0].kind === "narration" && split.beats[0].text.includes("split"))
    })

    it("lets Party Pack or a present companion cover Borina's 1 sp reading fee and Party Pack cover ferry passage", () => {
      const story: StoryBeat[] = [
        { kind: "reply", by: { step: "reply", character: "lyra" }, character: "lyra", text: "Read my cards.", roadAction: "reading" },
      ]
      // Party Pack pays first when sitter is broke
      const fromPack = resolveReadingPayment(CROSSING, "lyra", story, [lyra, poppen], { copper: 15 })
      assert.deepEqual(fromPack, { source: "party-pack", partyCopper: 5 })

      // Companion covers when Party Pack is empty
      const fromAlly = resolveReadingPayment(CROSSING, "lyra", story, [lyra, poppen], { copper: 0 })
      assert.deepEqual(fromAlly, { source: "companion", payerId: "poppen", payerName: "Poppen", copper: 15 })

      // Lone broke hero still refused cleanly
      assert.equal(findReadingPayer("lyra", [lyra], { copper: 0 }), undefined)
      assert.throws(() => resolveReadingPayment(CROSSING, "lyra", story, [lyra], { copper: 0 }), /one silver piece/)

      // Party Pack covers ferry fare when all voters are individually short
      const brokeA = makeHero("a", "A", 2)
      const brokeB = makeHero("b", "B", 3)
      const ferry = roadDeparture(
        [
          {
            encounterId: CROSSING,
            order: 1,
            story: [
              { kind: "reply", by: { step: "reply", character: "a" }, character: "a", text: "Take the boat.", roadAction: "river" },
              { kind: "reply", by: { step: "reply", character: "b" }, character: "b", text: "Take the boat.", roadAction: "river" },
            ],
          },
        ],
        [brokeA, brokeB],
        { copper: 20 }
      )
      assert.equal(ferry.next, "the-river-approach")
      assert.equal(ferry.partyPackPays, true)
    })
  })

  describe("CC-3: Conditional NPC pockets (`requires`)", () => {
    const poppen = makeHero("poppen", "Poppen")
    const silas = makeNpc("silas", "Silas")
    const scrollPocket = pocketItemDefSchema.parse({
      id: "silas-scrollcase",
      npcId: "silas",
      name: "Blackthorn Sealed Scrollcase",
      kind: "pack",
      dc: 16,
      severity: "major",
      requires: { notFlag: "cargo.paid" },
    })
    const encounter = makeEncounter("battle-on-the-boat", { pockets: [scrollPocket] })

    it("exposes conditional pockets when condition holds and hides them once unmet", () => {
      const unpaid = { flags: { "cargo.paid": false } }
      const paid = { flags: { "cargo.paid": true } }

      assert.equal(activePocketsOf("battle-on-the-boat", encounter, undefined, [poppen, silas] as unknown as CrimeCharacter[], unpaid).length, 1)
      assert.equal(activePocketsOf("battle-on-the-boat", encounter, undefined, [poppen, silas] as unknown as CrimeCharacter[], paid).length, 0)
      assert.ok(pocketsWords("battle-on-the-boat", encounter, undefined, [poppen, silas] as unknown as CrimeCharacter[], unpaid).includes("silas-scrollcase"))
      assert.equal(pocketsWords("battle-on-the-boat", encounter, undefined, [poppen, silas] as unknown as CrimeCharacter[], paid), "")

      const evalUnpaid = evaluatePickpocket({
        encounterId: "battle-on-the-boat",
        encounter,
        actor: poppen as unknown as CrimeCharacter,
        targetId: "silas",
        pocketId: "silas-scrollcase",
        present: [poppen, silas] as unknown as CrimeCharacter[],
        worldState: unpaid,
      })
      assert.equal(evalUnpaid.kind, "roll")

      const evalPaid = evaluatePickpocket({
        encounterId: "battle-on-the-boat",
        encounter,
        actor: poppen as unknown as CrimeCharacter,
        targetId: "silas",
        pocketId: "silas-scrollcase",
        present: [poppen, silas] as unknown as CrimeCharacter[],
        worldState: paid,
      })
      assert.equal(evalPaid.kind, "ruling")
      assert.equal(evalPaid.ruling.name, "Nothing to Steal")

      // activeEncounter filters pockets too
      assert.equal(activeEncounter(encounter, unpaid).pockets?.length, 1)
      assert.equal(activeEncounter(encounter, paid).pockets?.length, 0)
    })
  })

  describe("WK-2: Multi-key lock and prop support (`keyItemIds`) bypassing tamper wards", () => {
    const encounter: EncounterHazards = {
      traps: [
        {
          id: "vault-ward",
          label: "Vault Lightning Ward",
          hidden: true,
          detectDc: 10,
          detectSkills: ["arcana", "perception"],
          disarmDc: 15,
          trigger: "tamper",
          effect: { save: "dex", dc: 15, damage: { dice: "1d4", type: "lightning" } },
        },
      ],
      locks: [
        {
          id: "vault-lock",
          label: "Drakovan Vault Door Lock",
          dc: 15,
          trapId: "vault-ward",
          keyItemId: "clive-cellar-key",
          keyItemIds: ["thaddeus-onyx-key"],
        },
      ],
      props: [
        {
          id: "drakovan-vault-door",
          label: "Drakovan Vault Door",
          kind: "door",
          lockId: "vault-lock",
        },
      ],
    }

    it("lets either keyItemId or keyItemIds unlock locks and open props without springing tamper wards", () => {
      const withOnyx = makeHero("lyra", "Lyra", 0, [{ id: "thaddeus-onyx-key", kind: "custom", name: "Thaddeus's Onyx Key" }])
      const lockEval = evaluateHazardAction({
        encounterId: "the-wine-cellar",
        encounter,
        character: withOnyx as unknown as HazardCharacter,
        hazardId: "vault-lock",
        action: "unlock",
      })
      assert.equal(lockEval?.kind, "auto-unlock")

      const propEval = evaluatePropAction({
        encounterId: "the-wine-cellar",
        encounter,
        character: withOnyx as unknown as HazardCharacter,
        propId: "drakovan-vault-door",
        action: "open",
      })
      assert.equal(propEval?.kind, "prop-attempt")
      if (propEval?.kind === "prop-attempt") {
        const resolved = resolvePropAttempt({
          encounterId: "the-wine-cellar",
          encounter,
          attempt: propEval.attempt,
          actorId: withOnyx.id,
          characters: [withOnyx as unknown as HazardCharacter],
          d20: () => 1,
          roll: () => 4,
          by: { step: "reply", character: withOnyx.id },
        })
        // Vault opens cleanly and the tamper lightning ward does NOT damage Lyra!
        assert.equal(resolved.characters[0].hitPoints, withOnyx.hitPoints)
        assert.equal(resolved.state.locks["the-wine-cellar:vault-lock"], "unlocked")
        assert.equal(resolved.state.props?.["the-wine-cellar:drakovan-vault-door"]?.open, true)
      }
    })
  })

  describe("WK-4 & WK-5: Dynamic watchhouse return and shared multi-room round clock", () => {
    const hero = makeHero("lyra", "Lyra")

    it("synthesizes a legal return transition to crime.returnEncounterId in jail encounters", () => {
      const cell = makeEncounter("kordavos-watchhouse-cell", {
        title: "Kordavos Watchhouse Cell",
        transitions: [
          { fromEncounterId: "kordavos-watchhouse-cell", toEncounterId: "the-dragonbone-inn", condition: "Act 1 fallback.", sourceText: "inn", publishResolved: true },
        ],
      })
      const market = makeEncounter("finding-the-black-market", { title: "Finding the Black Market" })
      const inn = makeEncounter("the-dragonbone-inn", { title: "The Dragonbone Inn" })
      const artifacts = makeRuntimeArtifacts(
        { "kordavos-watchhouse-cell": cell, "finding-the-black-market": market, "the-dragonbone-inn": inn },
        "the-dragonbone-inn"
      )
      assert.equal(isJailEncounter(cell), true)
      assert.equal(isJailEncounter({ id: "custom-cell", jail: true }), true)

      const packet = assembleGameplayContextPacket({
        artifacts,
        contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "agency-foundations-test", planId: "agency-foundations-test", contentVersion: "1", contentHash: "hash-foundations" },
        session: {
          adventureInstanceId: "adv-jail",
          currentTurnOrder: 12,
          currentTurn: { id: "t12", adventureId: "adv-jail", encounterId: "kordavos-watchhouse-cell", title: cell.title, story: [], characters: [hero] },
          allTurns: [],
          crime: { incidents: [], returnEncounterId: "finding-the-black-market" },
        },
      })
      assert.ok(packet.outputContract.allowedNextEncounterIds.includes("finding-the-black-market"))
      assert.ok(packet.currentEncounter.gmNotes?.includes("WATCHHOUSE RETURN"))
      assert.ok(packet.currentEncounter.gmNotes?.includes("finding-the-black-market"))
    })

    it("holds the party for what they left open, and lets them out where the scene says", () => {
      const theft = {
        id: "theft-1", encounterId: "festival", offenderId: "lyra", offense: "theft" as const, witnessIds: [], fineCp: 500, status: "confronted" as const,
      }
      const paid = { ...theft, id: "theft-0", status: "fined" as const }
      const held = jailed({ incidents: [paid, theft] }, "festival")
      assert.deepEqual(held.incidents.map((i) => i.status), ["fined", "jailed"])
      assert.equal(held.returnEncounterId, "festival")
      assert.equal(jailed(undefined, "clan-conflict", "the-inn").returnEncounterId, "the-inn")
    })

    it("tracks shared roundClock across linked rooms without injecting conflicting DEFAULT_ROUND_BUDGET pace", () => {
      const clock = { id: "mansion-song", rounds: 4, label: "Aelindor's Song" }
      const hall = makeEncounter("through-the-halls", {
        roundClock: clock,
        transitions: [{ fromEncounterId: "through-the-halls", toEncounterId: "the-lavish-corridor", condition: "Go upstairs.", sourceText: "up", publishResolved: true }],
      })
      const corridor = makeEncounter("the-lavish-corridor", {
        roundClock: clock,
        transitions: [{ fromEncounterId: "the-lavish-corridor", toEncounterId: "through-the-halls", condition: "Go down.", sourceText: "down", publishResolved: true }],
      })
      const encounters = { "through-the-halls": hall, "the-lavish-corridor": corridor }
      const earlierTurns = [
        { encounterId: "through-the-halls", order: 1, story: [] as StoryBeat[] },
        { encounterId: "the-lavish-corridor", order: 2, story: [] as StoryBeat[] },
      ]
      const spent = sharedClockRound(earlierTurns, encounters, "the-lavish-corridor", 3)
      assert.equal(spent, 3)
      assert.ok(sharedClockNote(3, clock).includes("one round remains"))
      assert.ok(sharedClockNote(4, clock).includes("clock has run out"))
      assert.ok(sharedClockNote(4, clock).includes("rather than teleporting"))

      const artifacts = makeRuntimeArtifacts(encounters, "through-the-halls")
      const packet = assembleGameplayContextPacket({
        artifacts,
        contentRef: { source: "published", settingId: "realm-of-myr", adventureId: "agency-foundations-test", planId: "agency-foundations-test", contentVersion: "1", contentHash: "hash-foundations" },
        session: {
          adventureInstanceId: "adv-clock",
          currentTurnOrder: 3,
          currentTurn: { id: "t3", adventureId: "adv-clock", encounterId: "the-lavish-corridor", title: "Corridor", story: [], characters: [hero] },
          allTurns: earlierTurns,
        },
      })
      assert.ok(packet.session.pace?.includes("Shared Clock [Aelindor's Song (mansion-song)]: round 3 of 4"))
      assert.equal(packet.session.pace?.includes("Scene Pace:"), false)
    })
  })

  describe("SYS-2: Guided GM prompt guardrails", () => {
    it("balances anti-hallucination boundaries with Guided within-scene agency", () => {
      const notes = gmNotesWithRules({}, "Silas knows nothing of Kostrava.")
      assert.ok(notes?.includes("never invent clues, locations, secrets, confessions, or magic items"))
      assert.ok(notes?.includes("honor plausible player solutions"))

      const rn = roundNote(3)
      assert.ok(rn.includes("external world event"))
      assert.ok(rn.includes("without inventing a player's decision"))

      const outcomePrompt = buildNpcOutcomePrompt({
        contextString: "Context",
        npcDetails: "NPC Details",
        playerCharacters: [makeHero("lyra", "Lyra")],
        npcName: "Silas",
        actionSummary: "Silas reacts.",
        rollType: "Deception",
        result: 12,
        difficulty: 14,
        success: false,
        scene: { cast: [] },
      })
      assert.ok(outcomePrompt.includes("Do not invent new named NPCs, magic items, secret passages"))
      assert.ok(outcomePrompt.includes("natural reactions to ordinary established surroundings"))
    })
  })
})
