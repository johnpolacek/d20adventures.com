import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import type { Sheet } from "../../src/sheet/sheet"
import { createAdventureTurnReplyService } from "../../src/services/adventure-turn-reply-service"
import {
  advanceClock,
  advanceRestClock,
  advanceRoundClock,
  advanceTransitionClock,
  canSpeakWithDead,
  canStartLongRest,
  clearClockTimer,
  durationToSeconds,
  emptyClock,
  expireTimedSpellEffects,
  formatElapsedTime,
  hasActiveTimer,
  LONG_REST_COOLDOWN_SECONDS,
  LONG_REST_SECONDS,
  recordSpeakWithDead,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  SECONDS_PER_ROUND,
  setClockTimer,
  SHORT_REST_SECONDS,
} from "../../src/sheet/time"

test("elapsed clock advances deterministically across combat rounds, exploration turns, transitions, and rests", () => {
  let clock = emptyClock()
  assert.equal(formatElapsedTime(clock), "0m")

  clock = advanceRoundClock(clock, true).clock
  assert.equal(clock.seconds, SECONDS_PER_ROUND)
  assert.equal(formatElapsedTime(clock), "6s")

  clock = advanceRoundClock(clock, false).clock
  assert.equal(clock.seconds, SECONDS_PER_ROUND + SECONDS_PER_MINUTE)

  clock = advanceTransitionClock(clock).clock
  assert.equal(clock.seconds, SECONDS_PER_ROUND + SECONDS_PER_MINUTE + 10 * SECONDS_PER_MINUTE)

  clock = advanceRestClock(clock, "short").clock
  assert.equal(clock.seconds, SECONDS_PER_ROUND + 11 * SECONDS_PER_MINUTE + SHORT_REST_SECONDS)
})

test("SRD 5.2.1 p. 185: Long Rest requires 16-hour wait after finishing before starting another", () => {
  let clock = emptyClock()
  assert.deepEqual(canStartLongRest(clock), { allowed: true, hoursRemaining: 0 })

  clock = advanceRestClock(clock, "long").clock
  assert.equal(clock.seconds, LONG_REST_SECONDS)
  assert.equal(clock.lastLongRestAt, LONG_REST_SECONDS)

  // Immediately after finishing: must wait 16 hours.
  assert.deepEqual(canStartLongRest(clock), { allowed: false, hoursRemaining: 16 })

  // After 10 hours: 6 hours remaining.
  clock = advanceClock(clock, 10 * SECONDS_PER_HOUR).clock
  assert.deepEqual(canStartLongRest(clock), { allowed: false, hoursRemaining: 6 })

  // After 16 hours total: allowed again.
  clock = advanceClock(clock, 6 * SECONDS_PER_HOUR).clock
  assert.deepEqual(canStartLongRest(clock), { allowed: true, hoursRemaining: 0 })
  assert.equal(clock.seconds - (clock.lastLongRestAt ?? 0), LONG_REST_COOLDOWN_SECONDS)
})

test("SRD 5.2.1 p. 164: Speak with Dead tracks 10-day cooldown per corpse", () => {
  let clock = emptyClock()
  assert.deepEqual(canSpeakWithDead(clock, "corpse-courier"), { allowed: true, daysRemaining: 0 })

  clock = recordSpeakWithDead(clock, "corpse-courier")
  assert.deepEqual(canSpeakWithDead(clock, "corpse-courier"), { allowed: false, daysRemaining: 10 })
  // Other corpses unaffected.
  assert.deepEqual(canSpeakWithDead(clock, "corpse-other"), { allowed: true, daysRemaining: 0 })

  clock = advanceClock(clock, 9 * SECONDS_PER_DAY).clock
  assert.deepEqual(canSpeakWithDead(clock, "corpse-courier"), { allowed: false, daysRemaining: 1 })

  clock = advanceClock(clock, SECONDS_PER_DAY).clock
  assert.deepEqual(canSpeakWithDead(clock, "corpse-courier"), { allowed: true, daysRemaining: 0 })
})

test("named timers and timed spell effects expire cleanly when elapsed time passes", () => {
  let clock = setClockTimer(emptyClock(), "knock:door-1", {
    durationSec: durationToSeconds(10, "minute"),
    label: "Knock suppresses Arcane Lock",
    kind: "knock-suppress",
    targetId: "door-1",
  })
  assert.equal(hasActiveTimer(clock, "knock:door-1"), true)

  const step1 = advanceClock(clock, 5 * SECONDS_PER_MINUTE)
  assert.equal(step1.expired.length, 0)
  assert.equal(hasActiveTimer(step1.clock, "knock:door-1"), true)

  const step2 = advanceClock(step1.clock, 5 * SECONDS_PER_MINUTE)
  assert.equal(step2.expired.length, 1)
  assert.equal(step2.expired[0]?.id, "knock:door-1")
  assert.equal(hasActiveTimer(step2.clock, "knock:door-1"), false)

  const cleared = clearClockTimer(setClockTimer(step2.clock, "t2", { durationSec: 60, label: "x", kind: "y" }), "t2")
  assert.equal(hasActiveTimer(cleared, "t2"), false)

  const chars = [
    {
      id: "lyra",
      name: "Lyra",
      concentration: { spell: "detect-magic" },
      spellEffects: [
        { spell: "detect-magic", by: "lyra", expiresAtSeconds: 600 },
        { spell: "mage-armor", by: "lyra", expiresAtSeconds: 8 * SECONDS_PER_HOUR },
      ],
    },
  ]
  const after10m = expireTimedSpellEffects(chars, 600)
  assert.equal(after10m.characters[0]?.concentration, undefined)
  assert.deepEqual(
    after10m.characters[0]?.spellEffects?.map((e) => e.spell),
    ["mage-armor"]
  )
  assert.equal(after10m.facts.length, 1)
})

test("adventure-turn-reply-service enforces clock Long Rest cooldown across encounters, injects worldObjects into prompts, and stamps clock on player rest", async () => {
  let capturedPrompt = ""
  let patchedAdventure: Record<string, unknown> | undefined
  const hero = {
    id: "branka",
    name: "Branka Stoneveil",
    type: "pc" as const,
    archetype: "Fighter",
    race: "Dwarf",
    hitPoints: 10,
    maxHitPoints: 12,
    healthPercent: 83,
    isComplete: false,
    sheet: (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet,
  }
  const ports = {
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        capturedPrompt = prompt
        return { object: { check: "long-rest", reason: "Taking a Long Rest." } }
      },
      generateText: async () => ({ text: "" }),
    },
    store: {
      getTurns: async () => [{ _id: "t2", adventureId: "adv1", encounterId: "enc-2", order: 2, story: [], characters: [hero] }],
      getTurn: async () => ({ _id: "t2", adventureId: "adv1", encounterId: "enc-2", order: 2, story: [], characters: [hero], mode: "exploration" }),
      getAdventure: async () => ({ _id: "adv1", settingId: "s", planId: "p", clock: emptyClock() }),
      mergeTurn: async () => ({ _id: "t2", adventureId: "adv1", encounterId: "enc-2", order: 2, story: [], characters: [hero] }),
      patchAdventure: async ({ patch }: { patch: Record<string, unknown> }) => {
        patchedAdventure = patch
      },
    },
    content: {
      isWikiAdventure: () => false,
      loadLegacyPlan: async () => ({
        id: "p",
        sections: [{ scenes: [{ encounters: [{ id: "enc-2", intro: "A quiet chamber.", instructions: "" }] }] }],
      }),
      loadWikiRuntime: async () => {
        throw new Error("unused")
      },
    },
  } as unknown as GmPorts

  const svc = createAdventureTurnReplyService(ports)
  // Clock says Long Rest finished 2 hours ago -> enc-2 has no Long Rest beat, yet clock blocks a second Long Rest
  const rested = advanceRestClock(emptyClock(), "long").clock
  const twoHoursLater = advanceClock(rested, 2 * SECONDS_PER_HOUR).clock
  const reading = await svc.readTurnReply({
    turn: { encounterId: "enc-2", order: 2, story: [], adventureId: "adv1", mode: "exploration", characters: [hero as never] },
    adventure: {
      settingId: "s",
      planId: "p",
      clock: twoHoursLater,
      worldObjects: {
        objects: [
          {
            id: "obj-1",
            kind: "lock",
            name: "Vault Door",
            encounterId: "enc-2",
            arcaneLock: { casterId: "wizard-1", designatedIds: [] },
          },
        ],
      },
    },
    characterPerformingAction: hero,
    narrativeAction: "Branka lies down to take another Long Rest.",
  })
  assert.equal(reading.rest, undefined)
  assert.equal(reading.ruling?.name, "Long Rest Already Taken")
  assert.ok(capturedPrompt.includes("Active World Objects:"), "worldObjects should be injected into readAction prompt")
  assert.ok(capturedPrompt.includes("Vault Door"), "specific world object label should appear in prompt")

  // Valid player Long Rest (empty clock) advances and stamps adventure.clock via patchAdventure
  await svc.applyReading({ turnId: "t2", characterId: "branka", reading: { roll: null, rest: "long" } })
  const savedClock = patchedAdventure?.clock as { seconds: number; lastLongRestAt?: number } | undefined
  assert.equal(savedClock?.seconds, LONG_REST_SECONDS)
  assert.equal(savedClock?.lastLongRestAt, LONG_REST_SECONDS)
})
