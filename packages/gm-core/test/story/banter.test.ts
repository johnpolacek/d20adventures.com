import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { buildPartyBanterPrompt } from "../../src/services/party-banter-service"
import { BANTER_COOLDOWN_TURNS, filterBanterBeats, planPartyBanter, recordBanter } from "../../src/story/banter"
import type { StoryBeat } from "../../src/story/beats"
import { cleanStoryWithStats } from "../../src/story/clean"
import { emptyWorldState, mergeWorldState, normalizeWorldState } from "../../src/story/world-state"
import type { TurnCharacter } from "../../src/types/adventure"

const human = (id: string, name: string): TurnCharacter => ({
  id,
  name,
  type: "pc",
  controlledBy: "player",
  hitPoints: 18,
  maxHitPoints: 18,
  personality: "Curious and observant.",
})

const aiCompanion = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter => ({
  id,
  name,
  type: "pc",
  controlledBy: "ai",
  hitPoints: 22,
  maxHitPoints: 22,
  personality: "Blunt and loyal.",
  ...extra,
})

const introBeat: StoryBeat = {
  kind: "narration",
  by: { step: "intro" },
  text: "The line will not move for a while. The only company is each other.",
}

describe("Unprompted Party Banter (story/banter + cleanStory anti-hijack)", () => {
  it("plans a 2-companion dialogue at The Gates of Kordavos and never puts a human hero in speakerIds", () => {
    const lyra = human("1749159962941", "Lyra Silvanus")
    const branka = aiCompanion("branka-stoneveil", "Branka Stoneveil")
    const milos = aiCompanion("milos-radan", "Milos Radan")

    const plan = planPartyBanter({
      turn: {
        order: 1,
        encounterId: "the-gates-of-kordavos",
        mode: "exploration",
        story: [introBeat],
        characters: [lyra, branka, milos],
      },
      worldState: emptyWorldState(),
    })

    assert.ok(plan)
    assert.equal(plan.mode, "dialogue")
    assert.deepEqual(plan.speakerIds, ["branka-stoneveil", "milos-radan"])
    assert.deepEqual(plan.humanWitnessIds, ["1749159962941"])
    assert.equal(plan.speakerIds.includes(lyra.id), false)
  })

  it("plans a 1-companion aside toward a human hero, and skips when no AI/recruited companion is present", () => {
    const lyra = human("lyra", "Lyra Silvanus")
    const branka = aiCompanion("branka-stoneveil", "Branka Stoneveil")

    const aside = planPartyBanter({
      turn: {
        order: 1,
        encounterId: "the-gates-of-kordavos",
        mode: "exploration",
        story: [introBeat],
        characters: [lyra, branka],
      },
    })
    assert.ok(aside)
    assert.equal(aside.mode, "aside")
    assert.deepEqual(aside.speakerIds, ["branka-stoneveil"])
    assert.equal(aside.targetHumanId, "lyra")

    const allHuman = planPartyBanter({
      turn: {
        order: 1,
        encounterId: "the-gates-of-kordavos",
        mode: "exploration",
        story: [introBeat],
        characters: [lyra, human("thalbern", "Thalbern")],
      },
    })
    assert.equal(allHuman, null)
  })

  it("enforces combat exclusion, cooldown, per-encounter uniqueness, and pair rotation", () => {
    const lyra = human("lyra", "Lyra")
    const branka = aiCompanion("branka", "Branka")
    const milos = aiCompanion("milos", "Milos")
    const thalbern = aiCompanion("thalbern", "Thalbern")

    // Refuses combat mode
    assert.equal(
      planPartyBanter({
        turn: { order: 1, encounterId: "fight", mode: "combat", story: [introBeat], characters: [lyra, branka, milos] },
      }),
      null
    )

    // Records Turn 1 banter between branka + milos
    let ws = recordBanter(emptyWorldState(), {
      encounterId: "the-gates-of-kordavos",
      turnOrder: 1,
      speakers: ["branka", "milos"],
      topic: "Blackthorn wagons",
    })
    assert.equal(normalizeWorldState(ws).banterHistory?.length, 1)

    // Refuses same encounter
    assert.equal(
      planPartyBanter({
        turn: { order: 1 + BANTER_COOLDOWN_TURNS, encounterId: "the-gates-of-kordavos", mode: "exploration", story: [introBeat], characters: [lyra, branka, milos, thalbern] },
        worldState: ws,
      }),
      null
    )

    // Refuses inside cooldown
    assert.equal(
      planPartyBanter({
        turn: { order: 2, encounterId: "the-harvest-festival", mode: "exploration", story: [introBeat], characters: [lyra, branka, milos, thalbern] },
        worldState: ws,
      }),
      null
    )

    // After cooldown in a new encounter, rotates to a pair that hasn't bantered yet
    const nextPlan = planPartyBanter({
      turn: { order: 1 + BANTER_COOLDOWN_TURNS, encounterId: "the-harvest-festival", mode: "exploration", story: [introBeat], characters: [lyra, branka, milos, thalbern] },
      worldState: ws,
    })
    assert.ok(nextPlan)
    assert.equal(nextPlan.mode, "dialogue")
    assert.notDeepEqual(nextPlan.speakerIds, ["branka", "milos"])
    assert.equal(nextPlan.speakerIds.includes("thalbern"), true)

    // WorldState merge deduplicates identical encounter:turnOrder entries
    const merged = mergeWorldState(ws, ws)
    assert.equal(merged.banterHistory?.length, 1)
  })

  it("includes active recruited NPC companions and excludes departed, hidden, or down companions", () => {
    const lyra = human("lyra", "Lyra")
    const branka = aiCompanion("branka", "Branka")
    const astrid: TurnCharacter = { id: "astrid", name: "Astrid", type: "npc", hitPoints: 25, maxHitPoints: 25 }
    const hiddenRogue = aiCompanion("poppen", "Poppen", { conditions: [{ id: "invisible" }] })

    const ws = {
      ...emptyWorldState(),
      companions: {
        astrid: { id: "astrid", name: "Astrid", joinedAtEncounterId: "the-aftermath", active: true },
      },
    }
    const plan = planPartyBanter({
      turn: { order: 5, encounterId: "dragonbone-inn", mode: "exploration", story: [introBeat], characters: [lyra, branka, astrid, hiddenRogue] },
      worldState: ws,
    })
    assert.ok(plan)
    assert.deepEqual(plan.speakerIds, ["branka", "astrid"])
  })

  it("strictly prevents writing spoken lines or actions for human PCs in both cleanStory and filterBanterBeats", () => {
    const scene = {
      cast: [
        { id: "lyra", name: "Lyra Silvanus", type: "pc" },
        { id: "branka", name: "Branka Stoneveil", type: "pc", ai: true },
        { id: "milos", name: "Milos Radan", type: "pc", ai: true },
      ],
    }

    const { beats, stats } = cleanStoryWithStats(
      [
        { kind: "action", who: "branka", text: "Branka jerks her chin at the Blackthorn wagons." },
        { kind: "line", who: "branka", to: "milos", text: "My great-grandfather wrote that surety law, and they wave those carts right through." },
        { kind: "action", who: "lyra", text: "Lyra looks up from her damp book and nods." },
        { kind: "line", who: "lyra", to: "branka", text: "I agree, that hardly seems fair!" },
        { kind: "line", who: "milos", to: "branka", text: "Easy, friend. Anger makes a long wait feel twice as long." },
      ],
      scene,
      { step: "banter" }
    )

    // cleanStory drops the human PC spoken line and flags pcLineHijacks = 1, while allowing AI PC lines
    assert.equal(stats.pcLineHijacks, 1)
    assert.equal(beats.some((b) => b.kind === "line" && b.speaker === "lyra"), false)
    assert.equal(beats.filter((b) => b.kind === "line").length, 2)

    // filterBanterBeats additionally strips the human PC's action beat!
    const safe = filterBanterBeats(beats, new Set(["branka", "milos"]), new Set(["lyra"]))
    assert.equal(safe.some((b) => (b.kind === "action" && b.actor === "lyra") || (b.kind === "line" && b.speaker === "lyra")), false)
    assert.equal(safe.length, 3)
  })

  it("builds stranger-safe banter prompts with unheard names, approval bands, and observing-only human guards", () => {
    const lyra = human("lyra", "Lyra Silvanus")
    const branka = aiCompanion("branka", "Branka Stoneveil", { appearance: "Broad dwarf with copper braids and a battered gate-ward sigil." })
    const milos = aiCompanion("milos", "Milos Radan", { appearance: "Grey-bearded priest wearing the bronze compass-star of Valkara." })
    const plan = planPartyBanter({
      turn: { order: 1, encounterId: "the-gates-of-kordavos", mode: "exploration", story: [introBeat], characters: [lyra, branka, milos] },
    })!

    const prompt = buildPartyBanterPrompt({
      plan,
      encounterTitle: "The Gates of Kordavos",
      narrative: introBeat.text,
      speakers: [branka, milos],
      humans: [lyra],
      allCharacters: [lyra, branka, milos],
      scene: {
        cast: [
          { id: lyra.id, name: lyra.name, type: "pc" },
          { id: branka.id, name: branka.name, type: "pc", ai: true },
          { id: milos.id, name: milos.name, type: "pc", ai: true },
        ],
      },
      worldState: { ...emptyWorldState(), approval: { branka: 25 } },
      strangers: true,
      turnHistory: [{ story: [introBeat] }],
    })

    assert.match(prompt, /NEVER write a spoken line, reaction, gesture, or action for any Human-Controlled Hero/)
    assert.match(prompt, /OBSERVING ONLY/)
    assert.match(prompt, /NAMES BRANKA STONEVEIL HAS NOT HEARD:/)
    assert.match(prompt, /Current disposition toward the party: warm \(25\)/)
  })
})
