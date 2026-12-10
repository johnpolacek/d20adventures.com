import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { type HazardCharacter, hazardsWords } from "../../src/sheet/hazards"
import {
  type EncounterHazards,
  emptyHazardState,
  hazardKey,
  lockStatusOf,
  puzzleProgressOf,
  puzzleStatusOf,
  revealedHotspotIds,
  trapStatusOf,
} from "../../src/sheet/hazards-state"
import {
  evaluatePuzzleAction,
  missingRequiredItems,
  normalizeRiddleAnswer,
  puzzleAfterRoll,
  resolvePuzzleAttempt,
} from "../../src/sheet/puzzles"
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

const encId = "crypt-hall"

const riddleAndTrapEncounter: EncounterHazards = {
  locks: [
    {
      id: "vault-door",
      label: "Vault Door",
      dc: 18,
      unlocksFlag: "vault.opened",
    },
  ],
  traps: [
    {
      id: "rune-shock",
      label: "Arcane Feedback Ward",
      hidden: true,
      detectDc: 14,
      detectSkills: ["arcana", "investigation"],
      disarmDc: 14,
      trigger: "tamper",
      resets: true,
      effect: {
        save: "dex",
        dc: 15,
        damage: { dice: "2d6", type: "lightning" },
      },
    },
  ],
  puzzles: [
    {
      id: "shadow-riddle",
      label: "Carved Moon Relief",
      kind: "riddle",
      prompt: "I follow you all day yet vanish in pitch black. Speak my name.",
      hotspotId: "secret-alcove",
      answers: ["shadow", "my shadow"],
      maxAttempts: 2,
      wrongTrapId: "rune-shock",
      hint: "Look at what stretches behind your torch when the flame rises.",
      hintDc: 13,
      hintSkills: ["investigation", "arcana"],
      solvesFlag: "crypt.riddleSolved",
      unlocksLockId: "vault-door",
      loot: [{ id: "silver-coins", copper: 500 }],
      summary: "The relief clicks inward and the vault bolts retract.",
      failureSummary: "The stone runes burn black and seal permanently.",
    },
  ],
}

describe("engine-checked puzzles", () => {
  describe("riddle / passphrase", () => {
    it("normalizes case, punctuation, whitespace, and leading articles", () => {
      assert.equal(normalizeRiddleAnswer("  The Shadow!! "), "shadow")
      assert.equal(normalizeRiddleAnswer("A shadow."), "shadow")
      assert.equal(normalizeRiddleAnswer("an  OLD   key?"), "old key")
      assert.equal(normalizeRiddleAnswer("The moon keeps no ledger."), "moon keeps no ledger")
    })

    it("refuses solve without an answer without burning an attempt", () => {
      const hero = makeHero()
      const evalRes = evaluatePuzzleAction({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        character: hero,
        puzzleId: "shadow-riddle",
        action: "solve",
      })
      assert.equal(evalRes?.kind, "ruling")
      if (evalRes?.kind === "ruling") assert.equal(evalRes.ruling.name, "Answer Needed")
    })

    it("solves on matching answer, unlocks linked lock, sets flags, reveals hotspot, and awards loot", () => {
      const hero = makeHero()
      const evalRes = evaluatePuzzleAction({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        character: hero,
        puzzleId: "shadow-riddle",
        action: "solve",
        answer: "A Shadow!",
      })
      assert.equal(evalRes?.kind, "puzzle-attempt")
      assert(evalRes && evalRes.kind === "puzzle-attempt")

      const res = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        attempt: evalRes.attempt,
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 4,
        by,
      })

      assert.equal(res.solved, true)
      assert.equal(res.failed, false)
      assert.equal(puzzleStatusOf(res.state, encId, "shadow-riddle"), "solved")
      assert.equal(lockStatusOf(res.state, encId, "vault-door"), "unlocked")
      assert.deepEqual(res.worldEffects.setFlags, { "crypt.riddleSolved": true, "vault.opened": true })
      assert.equal(res.updatedHeroSheet?.copper, 500)
      assert.equal(revealedHotspotIds(encId, riddleAndTrapEncounter, res.state).has("secret-alcove"), true)

      // Subsequent attempt is cleanly refused.
      const again = evaluatePuzzleAction({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        state: res.state,
        character: hero,
        puzzleId: "shadow-riddle",
        action: "solve",
        answer: "shadow",
      })
      assert.equal(again?.kind, "ruling")
      if (again?.kind === "ruling") assert.equal(again.ruling.name, "Already Solved")
    })

    it("increments attempts, springs linked trap on wrong guess, and locks out at maxAttempts", () => {
      const hero = makeHero({ hp: 12 })
      const attempt = { puzzleId: "shadow-riddle", action: "solve" as const, answer: "sunlight" }

      // Attempt 1: wrong -> trap springs (d20=2 fails DC 15 DEX save, 2d6 with roll=4 deals 8 damage).
      const first = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        attempt,
        actorId: hero.id,
        characters: [hero],
        d20: () => 2,
        roll: () => 4,
        by,
      })
      assert.equal(first.solved, false)
      assert.equal(first.failed, false)
      assert.equal(puzzleProgressOf(first.state, encId, "shadow-riddle").attempts, 1)
      assert.equal(first.characters[0].hitPoints, 4)
      assert.match(first.facts.join(" "), /Arcane Feedback Ward springs!/)

      // Attempt 2: hits maxAttempts=2 -> locks out as failed.
      const second = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        attempt: { puzzleId: "shadow-riddle", action: "solve", answer: "darkness" },
        actorId: hero.id,
        characters: first.characters,
        state: first.state,
        d20: () => 18, // saves against trap this time
        roll: () => 4,
        by,
      })
      assert.equal(second.solved, false)
      assert.equal(second.failed, true)
      assert.equal(puzzleStatusOf(second.state, encId, "shadow-riddle"), "failed")
      assert.equal(second.characters[0].hitPoints, 4)

      // Further attempts refused as Puzzle Locked.
      const locked = evaluatePuzzleAction({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        state: second.state,
        character: second.characters[0],
        puzzleId: "shadow-riddle",
        action: "solve",
        answer: "shadow",
      })
      assert.equal(locked?.kind, "ruling")
      if (locked?.kind === "ruling") assert.equal(locked.ruling.name, "Puzzle Locked")
    })

    it("does NOT spring linked trap if the trap was already disarmed", () => {
      const hero = makeHero({ hp: 12 })
      const state = emptyHazardState()
      state.traps[hazardKey(encId, "rune-shock")] = "disarmed"
      assert.equal(trapStatusOf(state, encId, riddleAndTrapEncounter.traps![0]), "disarmed")

      const res = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        attempt: { puzzleId: "shadow-riddle", action: "solve", answer: "torch" },
        actorId: hero.id,
        characters: [hero],
        state,
        d20: () => 1,
        roll: () => 6,
        by,
      })
      assert.equal(res.characters[0].hitPoints, 12)
      assert.equal(res.facts.some((f) => f.includes("springs")), false)
    })
  })

  describe("sequence", () => {
    const seqEncounter: EncounterHazards = {
      puzzles: [
        {
          id: "three-statues",
          label: "Three Animal Levers",
          kind: "sequence",
          prompt: "Three bronze levers depict a wolf, an owl, and a stag.",
          elements: ["wolf", "owl", "stag"],
          solution: ["owl", "wolf", "stag"],
          maxAttempts: 2,
          solvesFlag: "statues.aligned",
          summary: "The dais rotates, revealing the spiral stair below.",
        },
      ],
    }

    it("supports full-sequence solving in a single turn", () => {
      const hero = makeHero()
      const ev = evaluatePuzzleAction({
        encounterId: encId,
        encounter: seqEncounter,
        character: hero,
        puzzleId: "three-statues",
        action: "solve",
        sequence: ["OWL", "wolf", "Stag"],
      })
      assert.equal(ev?.kind, "puzzle-attempt")
      assert(ev && ev.kind === "puzzle-attempt")

      const res = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: seqEncounter,
        attempt: ev.attempt,
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(res.solved, true)
      assert.deepEqual(res.worldEffects.setFlags, { "statues.aligned": true })
    })

    it("tracks step-by-step progress and resets progress on a wrong step", () => {
      const hero = makeHero()
      const s1 = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: seqEncounter,
        attempt: { puzzleId: "three-statues", action: "solve", sequence: ["owl"] },
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(s1.solved, false)
      assert.deepEqual(puzzleProgressOf(s1.state, encId, "three-statues").progress, ["owl"])
      assert.equal(puzzleProgressOf(s1.state, encId, "three-statues").attempts, 0)

      // Wrong second step resets progress and counts an attempt.
      const wrong = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: seqEncounter,
        attempt: { puzzleId: "three-statues", action: "solve", sequence: ["stag"] },
        actorId: hero.id,
        characters: [hero],
        state: s1.state,
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(wrong.solved, false)
      assert.equal(puzzleProgressOf(wrong.state, encId, "three-statues").progress, undefined)
      assert.equal(puzzleProgressOf(wrong.state, encId, "three-statues").attempts, 1)

      // Now complete step-by-step from start.
      const a1 = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: seqEncounter,
        attempt: { puzzleId: "three-statues", action: "solve", sequence: ["owl", "wolf"] },
        actorId: hero.id,
        characters: [hero],
        state: wrong.state,
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.deepEqual(puzzleProgressOf(a1.state, encId, "three-statues").progress, ["owl", "wolf"])

      const a2 = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: seqEncounter,
        attempt: { puzzleId: "three-statues", action: "solve", sequence: ["stag"] },
        actorId: hero.id,
        characters: [hero],
        state: a1.state,
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(a2.solved, true)
      assert.equal(puzzleStatusOf(a2.state, encId, "three-statues"), "solved")
    })

    it("refuses unknown elements cleanly without spending an attempt", () => {
      const hero = makeHero()
      const ev = evaluatePuzzleAction({
        encounterId: encId,
        encounter: seqEncounter,
        character: hero,
        puzzleId: "three-statues",
        action: "solve",
        sequence: ["dragon"],
      })
      assert.equal(ev?.kind, "ruling")
      if (ev?.kind === "ruling") assert.equal(ev.ruling.name, "Unknown Element")
    })
  })

  describe("item-slot", () => {
    const slotEncounter: EncounterHazards = {
      puzzles: [
        {
          id: "sun-basin",
          label: "Sunburst Basin",
          kind: "item-slot",
          prompt: "A shallow circular recess awaits a matching medallion.",
          requiredItems: ["sun-medallion"],
          consumesItems: true,
          solvesFlag: "sanctum.unsealed",
          summary: "The medallion fuses flush into the stone and the barrier parts.",
        },
      ],
    }

    it("refuses when hero does not carry required items", () => {
      const hero = makeHero()
      assert.deepEqual(missingRequiredItems(hero.sheet, ["sun-medallion"]), ["sun-medallion"])
      const ev = evaluatePuzzleAction({
        encounterId: encId,
        encounter: slotEncounter,
        character: hero,
        puzzleId: "sun-basin",
        action: "solve",
      })
      assert.equal(ev?.kind, "ruling")
      if (ev?.kind === "ruling") assert.equal(ev.ruling.name, "Missing Required Item")
    })

    it("solves and consumes item cleanly when carried in pack (decrementing stack count cleanly)", () => {
      const hero = makeHero({
        pack: [{ id: "sun-medallion", kind: "custom", name: "Sun Medallion", count: 2 }],
      })
      const ev = evaluatePuzzleAction({
        encounterId: encId,
        encounter: slotEncounter,
        character: hero,
        puzzleId: "sun-basin",
        action: "solve",
      })
      assert.equal(ev?.kind, "puzzle-attempt")
      assert(ev && ev.kind === "puzzle-attempt")

      const res = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: slotEncounter,
        attempt: ev.attempt,
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(res.solved, true)
      assert.equal(res.updatedHeroSheet?.pack?.length, 1)
      // count 2 -> 1 omits `count` field per packEntrySchema (`count.min(2)`)
      assert.equal(res.updatedHeroSheet?.pack?.[0].id, "sun-medallion")
      assert.equal(res.updatedHeroSheet?.pack?.[0].count, undefined)
    })

    it("removes single-count item completely when consumed", () => {
      const hero = makeHero({
        pack: [{ id: "sun-medallion", kind: "custom", name: "Sun Medallion" }],
      })
      const res = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: slotEncounter,
        attempt: { puzzleId: "sun-basin", action: "solve" },
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(res.solved, true)
      assert.equal(res.updatedHeroSheet?.pack?.length, 0)
    })
  })

  describe("skill-challenge & inspect hints", () => {
    const challengeEncounter: EncounterHazards = {
      puzzles: [
        {
          id: "ley-line-seal",
          label: "The Ley-Line Seal",
          kind: "skill-challenge",
          prompt: "Assist Eamon in breaking the ley-line seal.",
          dc: 15,
          skills: ["arcana", "athletics", "persuasion", "intimidation"],
          requiredSuccesses: 3,
          maxAttempts: 2,
          hint: "Stabilize the feedback with Arcana or brace the stone with Athletics.",
          summary: "The black-iron door opens silently.",
          failureSummary: "The ward chimes — the undead beyond are alerted.",
        },
      ],
    }

    it("honors authored skill hint and accumulates successes to solve", () => {
      const hero = makeHero()
      const ev = evaluatePuzzleAction({
        encounterId: encId,
        encounter: challengeEncounter,
        character: hero,
        puzzleId: "ley-line-seal",
        action: "solve",
        skillHint: "athletics",
      })
      assert.equal(ev?.kind, "roll")
      assert(ev && ev.kind === "roll")
      assert.deepEqual(ev.check, { kind: "skill", skill: "athletics" })
      assert.equal(ev.dc, 15)
      assert.deepEqual(ev.hazard, { kind: "puzzle", id: "ley-line-seal", action: "solve" })

      // 3 successes solve it
      let state = emptyHazardState()
      for (let i = 1; i <= 3; i++) {
        const after = puzzleAfterRoll({
          encounterId: encId,
          encounter: challengeEncounter,
          hazard: ev.hazard,
          characters: [hero],
          rollerId: hero.id,
          result: { total: 17, success: true },
          state,
          d20: () => 10,
          roll: () => 3,
        })
        state = after.state
        if (i < 3) {
          assert.equal(puzzleStatusOf(state, encId, "ley-line-seal"), "unsolved")
          assert.equal(puzzleProgressOf(state, encId, "ley-line-seal").successes, i)
        } else {
          assert.equal(puzzleStatusOf(state, encId, "ley-line-seal"), "solved")
        }
      }
    })

    it("fails skill-challenge after maxAttempts failed checks", () => {
      const hero = makeHero()
      const hazard = { kind: "puzzle" as const, id: "ley-line-seal", action: "solve" }
      const f1 = puzzleAfterRoll({
        encounterId: encId,
        encounter: challengeEncounter,
        hazard,
        characters: [hero],
        rollerId: hero.id,
        result: { total: 10, success: false },
        d20: () => 10,
        roll: () => 3,
      })
      assert.equal(puzzleStatusOf(f1.state, encId, "ley-line-seal"), "unsolved")
      assert.equal(puzzleProgressOf(f1.state, encId, "ley-line-seal").attempts, 1)

      const f2 = puzzleAfterRoll({
        encounterId: encId,
        encounter: challengeEncounter,
        hazard,
        characters: [hero],
        rollerId: hero.id,
        result: { total: 12, success: false },
        state: f1.state,
        d20: () => 10,
        roll: () => 3,
      })
      assert.equal(puzzleStatusOf(f2.state, encId, "ley-line-seal"), "failed")
      assert.match(f2.facts[0], /undead beyond are alerted/)
    })

    it("supports both roll-gated hints (hintDc) and free hints (no hintDc)", () => {
      const hero = makeHero()
      // Roll-gated hint on shadow-riddle (hintDc: 13)
      const gated = evaluatePuzzleAction({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        character: hero,
        puzzleId: "shadow-riddle",
        action: "inspect",
        skillHint: "arcana",
      })
      assert.equal(gated?.kind, "roll")
      assert(gated && gated.kind === "roll")
      assert.equal(gated.dc, 13)
      assert.deepEqual(gated.check, { kind: "skill", skill: "arcana" })

      const afterHint = puzzleAfterRoll({
        encounterId: encId,
        encounter: riddleAndTrapEncounter,
        hazard: gated.hazard,
        characters: [hero],
        rollerId: hero.id,
        result: { total: 16, success: true },
        d20: () => 10,
        roll: () => 3,
      })
      assert.equal(puzzleProgressOf(afterHint.state, encId, "shadow-riddle").hintRevealed, true)
      assert.match(afterHint.facts[0], /stretches behind your torch/)

      // Free hint on ley-line-seal (no hintDc)
      const free = evaluatePuzzleAction({
        encounterId: encId,
        encounter: challengeEncounter,
        character: hero,
        puzzleId: "ley-line-seal",
        action: "inspect",
      })
      assert.equal(free?.kind, "puzzle-attempt")
      assert(free && free.kind === "puzzle-attempt")
      const revealed = resolvePuzzleAttempt({
        encounterId: encId,
        encounter: challengeEncounter,
        attempt: free.attempt,
        actorId: hero.id,
        characters: [hero],
        d20: () => 10,
        roll: () => 3,
        by,
      })
      assert.equal(puzzleProgressOf(revealed.state, encId, "ley-line-seal").hintRevealed, true)
      assert.match(revealed.facts[0], /Stabilize the feedback/)
    })
  })

  describe("prompt anti-spoiler formatting", () => {
    it("formats puzzles in hazardsWords without leaking secret answers or sequence solutions", () => {
      const combo: EncounterHazards = {
        puzzles: [
          riddleAndTrapEncounter.puzzles![0],
          {
            id: "lever-seq",
            label: "Bronze Levers",
            kind: "sequence",
            prompt: "Pull the three levers in order.",
            elements: ["wolf", "owl", "stag"],
            solution: ["stag", "wolf", "owl"],
            summary: "Click!",
          },
        ],
      }
      const words = hazardsWords(encId, combo)
      assert.match(words, /PUZZLES & PROPS \(engine-tracked\)/)
      assert.match(words, /Puzzle "shadow-riddle"/)
      assert.match(words, /Elements: \[wolf, owl, stag\]/)
      // Must NOT leak the secret answer or solution order
      assert.equal(words.includes("my shadow"), false)
      assert.equal(words.includes("stag -> wolf -> owl"), false)
    })
  })
})
