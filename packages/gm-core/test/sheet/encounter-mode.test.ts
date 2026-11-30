import assert from "node:assert/strict"
import { test } from "node:test"
import {
  activeHotspots,
  type BeatLike,
  canActInTurn,
  enterCombat,
  hasActiveFoe,
  inCombat,
  isParallelExploration,
  type ModeCharacter,
  modeOf,
  nextModeContinuing,
  npcShouldAct,
  owedAnswer,
  reopenNpcs,
  spotlightActor,
  waitingOnHuman,
} from "../../src/sheet/encounter-mode"

const pc = (id: string, extra: Partial<ModeCharacter> = {}): ModeCharacter => ({
  id,
  name: id,
  type: "pc",
  initiative: 10,
  hitPoints: 20,
  healthPercent: 100,
  hasReplied: false,
  isComplete: false,
  ...extra,
})

const npc = (id: string, extra: Partial<ModeCharacter> = {}): ModeCharacter => ({
  id,
  name: id,
  type: "npc",
  initiative: 10,
  hitPoints: 15,
  healthPercent: 100,
  hasReplied: false,
  isComplete: false,
  ...extra,
})

test("modeOf infers combat when active foes stand, exploration otherwise, and respects explicit mode", () => {
  const hero = pc("lyra")
  assert.equal(modeOf({ characters: [hero, npc("goblin")] }), "combat")
  assert.equal(modeOf({ characters: [hero, npc("silas", { side: "none" }), npc("wollandora", { side: "party" })] }), "exploration")
  assert.equal(modeOf({ characters: [hero, npc("goblin", { dead: true })] }), "exploration")
  assert.equal(modeOf({ characters: [hero, npc("goblin", { fled: true })] }), "exploration")
  assert.equal(modeOf({ characters: [hero, npc("goblin", { hitPoints: 0, healthPercent: 0 })] }), "exploration")
  assert.equal(modeOf({ mode: "combat", characters: [hero, npc("silas", { side: "none" })] }), "combat")
  assert.equal(modeOf({ mode: "exploration", characters: [hero, npc("goblin")] }), "exploration")
  assert.equal(inCombat({ mode: "combat", characters: [hero] }), true)
  assert.equal(hasActiveFoe([hero, npc("goblin")]), true)
})

test("Open Spotlight lets any pending human PC act ahead of NPCs, locks during a roll, and respects fixed order and combat", () => {
  const lyra = pc("lyra", { initiative: 8 })
  const poppen = pc("poppen", { initiative: 14 })
  const thalbern = pc("thalbern", { initiative: 12, controlledBy: "ai" })
  const elara = npc("elara", { side: "none", initiative: 20 })
  const openTurn = { mode: "exploration" as const, characters: [elara, poppen, thalbern, lyra] }

  // Human PCs go ahead of Elara even though Elara has higher initiative, and either human PC can claim the beat.
  assert.equal(waitingOnHuman(openTurn, "open"), true)
  assert.equal(spotlightActor(openTurn, "open")?.id, "poppen")
  assert.equal(canActInTurn(openTurn, "lyra", "open")?.id, "lyra")
  assert.equal(canActInTurn(openTurn, "poppen", "open")?.id, "poppen")
  assert.equal(canActInTurn(openTurn, "thalbern", "open"), undefined)

  // Fixed party order falls back to strict initiative order.
  assert.equal(spotlightActor(openTurn, "order")?.id, "elara")
  assert.equal(canActInTurn(openTurn, "lyra", "order"), undefined)

  // While Lyra is mid-roll, she keeps the spotlight, and Poppen may still take a beat of his own.
  const rollingTurn = {
    mode: "exploration" as const,
    characters: [elara, poppen, thalbern, { ...lyra, hasReplied: true, rollRequired: { rollType: "Arcana", difficulty: 12, modifier: 4 } }],
  }
  assert.equal(spotlightActor(rollingTurn, "open")?.id, "lyra")
  assert.equal(canActInTurn(rollingTurn, "lyra", "open")?.id, "lyra")
  assert.equal(canActInTurn(rollingTurn, "poppen", "open")?.id, "poppen")

  // In combat, strict initiative applies regardless of spotlight preference.
  const combatTurn = { mode: "combat" as const, characters: [poppen, lyra, npc("goblin", { initiative: 18 })] }
  assert.equal(spotlightActor(combatTurn, "open")?.id, "goblin")
  assert.equal(canActInTurn(combatTurn, "poppen", "open"), undefined)
})

test("Open Spotlight keeps every hero's beat: NPCs answer each one, and the round waits on the heroes still to act", () => {
  const lyra = pc("lyra", { initiative: 8 })
  const poppen = pc("poppen", { initiative: 14 })
  const thalbern = pc("thalbern", { initiative: 12, controlledBy: "ai" })
  const silas = npc("silas", { side: "none", initiative: 20 })

  // Lyra has taken her beat. Silas and Thalbern answer it before Poppen is asked, though Poppen may still send.
  const afterLyra = { mode: "exploration" as const, characters: [silas, poppen, thalbern, pc("lyra", { initiative: 8, hasReplied: true, isComplete: true })] }
  assert.equal(owedAnswer(afterLyra)?.id, "silas")
  assert.equal(spotlightActor(afterLyra, "open")?.id, "silas")
  assert.equal(waitingOnHuman(afterLyra, "open"), false)
  assert.equal(canActInTurn(afterLyra, "poppen", "open")?.id, "poppen")
  assert.equal(canActInTurn(afterLyra, "lyra", "open"), undefined)

  // Answered: Poppen holds the spotlight, and no one has been closed out.
  const answered = afterLyra.characters.map((c) => (c.id === "silas" || c.id === "thalbern" ? { ...c, hasReplied: true, isComplete: true } : c))
  const waiting = { mode: "exploration" as const, characters: answered }
  assert.equal(owedAnswer(waiting), undefined)
  assert.equal(spotlightActor(waiting, "open")?.id, "poppen")

  // Poppen's beat readies Silas to answer it. Thalbern, an AI companion, keeps the one turn a round.
  const reopened = reopenNpcs(answered.map((c) => (c.id === "poppen" ? { ...c, hasReplied: true, isComplete: true } : c)))
  assert.equal(reopened.find((c) => c.id === "silas")?.isComplete, false)
  assert.equal(reopened.find((c) => c.id === "thalbern")?.isComplete, true)
  assert.equal(spotlightActor({ mode: "exploration", characters: reopened }, "open")?.id, "silas")

  // A dead NPC is not readied.
  assert.equal(reopenNpcs([npc("rat", { dead: true, isComplete: true, hasReplied: true })])[0].isComplete, true)
})

test("enterCombat rolls fresh initiative and nextModeContinuing drops back to exploration once combat ends", () => {
  const lyra = pc("lyra", { initiative: 5, hasReplied: true, isComplete: true })
  const silas = npc("silas", { side: "none", initiative: 0 })
  const rolls: Record<string, number> = { lyra: 12, silas: 19 }
  const started = enterCombat([lyra, silas], (c) => rolls[c.id])

  assert.equal(started.mode, "combat")
  assert.deepEqual(
    started.characters.map((c) => [c.id, c.initiative]),
    [
      ["silas", 19],
      ["lyra", 12],
    ]
  )
  assert.equal(started.characters.find((c) => c.id === "lyra")?.isComplete, true)
  assert.equal(started.characters.find((c) => c.id === "silas")?.isComplete, false)

  // Stays in combat while blows landed on a bystander brawl, drops to exploration once a quiet round passes with no foes.
  const strike: BeatLike = { kind: "roll", by: { step: "roll", character: "lyra" }, attack: { target: "silas" } }
  assert.equal(nextModeContinuing({ mode: "combat", characters: started.characters, story: [strike] }, started.characters), "combat")
  assert.equal(nextModeContinuing({ mode: "combat", characters: started.characters, story: [] }, started.characters), "exploration")
  assert.equal(nextModeContinuing({ mode: "combat", characters: [lyra, npc("goblin")], story: [] }, [lyra, npc("goblin")]), "combat")
})

test("npcShouldAct skips unaddressed bystanders in exploration, honors proactive and waits, and stays quiet when hero is hidden", () => {
  const lyra = pc("lyra", { hasReplied: true, isComplete: true })
  const reinhard = npc("reinhard", { side: "none", initiative: 5 })
  const silas = npc("silas", { side: "none", initiative: 4 })
  const aelar = npc("aelar", { side: "none", initiative: 3 })
  const vendor = npc("vendor", { side: "none", waits: true, initiative: 10 })
  const sentry = npc("sentry", { side: "none", proactive: true, initiative: 2 })

  // 1. Addressing Silas: only Silas acts among the three boat NPCs; proactive sentry still acts; waits vendor skips.
  const toSilas: BeatLike[] = [{ kind: "line", by: { step: "reply", character: "lyra" }, to: "silas" }]
  const addressedTurn = { mode: "exploration" as const, characters: [lyra, reinhard, silas, aelar, vendor, sentry], story: toSilas }
  assert.equal(npcShouldAct({ npc: reinhard, turn: addressedTurn, storySince: toSilas }), false)
  assert.equal(npcShouldAct({ npc: silas, turn: addressedTurn, storySince: toSilas }), true)
  assert.equal(npcShouldAct({ npc: aelar, turn: addressedTurn, storySince: toSilas }), false)
  assert.equal(npcShouldAct({ npc: vendor, turn: addressedTurn, storySince: toSilas }), false)
  assert.equal(npcShouldAct({ npc: sentry, turn: addressedTurn, storySince: toSilas }), true)

  // 2. Unaddressed room beat (no proactive NPC): at most one lead non-waits NPC responds, preferring one who hasn't spoken yet.
  const general: BeatLike[] = [{ kind: "action", by: { step: "reply", character: "lyra" } }]
  const roomTurn = { mode: "exploration" as const, characters: [lyra, reinhard, silas, aelar, vendor], story: general }
  const hadTurn = (id: string) => id === "reinhard"
  assert.equal(npcShouldAct({ npc: reinhard, turn: roomTurn, storySince: general, hadTurn }), false)
  assert.equal(npcShouldAct({ npc: silas, turn: roomTurn, storySince: general, hadTurn }), true)
  assert.equal(npcShouldAct({ npc: aelar, turn: roomTurn, storySince: general, hadTurn }), false)
  assert.equal(npcShouldAct({ npc: vendor, turn: roomTurn, storySince: general, hadTurn }), false)

  // Once Silas has spoken on this turn, nobody else piles on.
  const afterSilas: BeatLike[] = [...general, { kind: "line", by: { step: "npc", character: "silas" } }]
  assert.equal(npcShouldAct({ npc: aelar, turn: { ...roomTurn, story: afterSilas }, storySince: afterSilas, hadTurn }), false)

  // 3. Hidden hero acting without addressing anyone: unaddressed non-proactive NPCs stay quiet.
  assert.equal(npcShouldAct({ npc: silas, turn: roomTurn, storySince: general, hadTurn, actingHiddenFromNpc: true }), false)

  // 4. Combat mode: all non-waits NPCs act.
  const combatTurn = { mode: "combat" as const, characters: [lyra, reinhard, silas, vendor], story: general }
  assert.equal(npcShouldAct({ npc: reinhard, turn: combatTurn, storySince: general }), true)
  assert.equal(npcShouldAct({ npc: silas, turn: combatTurn, storySince: general }), true)
  assert.equal(npcShouldAct({ npc: vendor, turn: combatTurn, storySince: general }), false)
})

test("activeHotspots omits hidden clues and disallowed exits while keeping props and allowed exits", () => {
  const spots = activeHotspots(
    [
      { id: "shrine", kind: "prop", label: "Wayside Shrine", prompt: "Inspect the shrine" },
      { id: "secret", kind: "prop", label: "Loose Stone", prompt: "Pry the stone", hidden: true },
      { id: "roadAhead", kind: "exit", label: "Road to Kordavos", prompt: "Continue down the road", to: "the-fortune-teller" },
      { id: "lockedGate", kind: "exit", label: "Locked Gate", prompt: "Open the gate", to: "the-vault" },
    ],
    [{ toEncounterId: "the-fortune-teller" }]
  )
  assert.deepEqual(
    spots.map((s) => s.id),
    ["shrine", "roadAhead"]
  )
  assert.equal("hidden" in spots[0], false)
})

test("parallel exploration needs two able human heroes in Open Spotlight", () => {
  const two = { mode: "exploration" as const, characters: [pc("branka"), pc("milos"), npc("dmitri", { side: "none" })] }
  assert.equal(isParallelExploration(two, "open"), true)
  assert.equal(isParallelExploration(two, "order"), false)
  assert.equal(isParallelExploration({ ...two, mode: "combat" as const }, "open"), false)
  assert.equal(isParallelExploration({ mode: "exploration", characters: [pc("branka"), pc("wren", { controlledBy: "ai" })] }, "open"), false)
  assert.equal(isParallelExploration({ mode: "exploration", characters: [pc("branka"), pc("milos", { hitPoints: 0, healthPercent: 0 })] }, "open"), false)
})

test("scoped answers in parallel exploration: regular NPCs are never owed, AI companions are, and the round closes once every hero is done", () => {
  const silas = npc("silas", { side: "none", initiative: 20 })
  const wren = pc("wren", { controlledBy: "ai", initiative: 5 })
  const done = { hasReplied: true, isComplete: true }
  const afterBranka = { mode: "exploration" as const, characters: [silas, wren, pc("branka", done), pc("milos")] }
  // Unscoped (local play) keeps Step 1: Silas answers Branka's beat.
  assert.equal(owedAnswer(afterBranka)?.id, "silas")
  // Scoped: Silas answered inline, so only Wren is owed while Milos is still out.
  assert.equal(owedAnswer(afterBranka, { scoped: true })?.id, "wren")
  assert.equal(spotlightActor(afterBranka, "open", { scoped: true })?.id, "wren")
  const wrenDone = { ...afterBranka, characters: afterBranka.characters.map((c) => (c.id === "wren" ? { ...c, ...done } : c)) }
  assert.equal(owedAnswer(wrenDone, { scoped: true }), undefined)
  assert.equal(spotlightActor(wrenDone, "open", { scoped: true })?.id, "milos")
  // A hero mid-roll is still out.
  const milosRolling = { ...wrenDone, characters: wrenDone.characters.map((c) => (c.id === "milos" ? { ...c, hasReplied: true, rollRequired: { rollType: "Insight", difficulty: 12, modifier: 2 } } : c)) }
  assert.equal(owedAnswer(milosRolling, { scoped: true }), undefined)
  // Every hero done: whoever is left goes, then the round ends.
  const allDone = { ...wrenDone, characters: wrenDone.characters.map((c) => (c.id === "milos" ? { ...c, ...done } : c)) }
  assert.equal(owedAnswer(allDone, { scoped: true })?.id, "silas")
  // In fixed order, scoped changes nothing.
  assert.equal(owedAnswer(afterBranka, { scoped: true, spotlight: "order" })?.id, "silas")
})

test("canActInTurn goes by each hero's own slot in Open Spotlight", () => {
  const rolling = { hasReplied: true, rollRequired: { rollType: "Insight", difficulty: 12, modifier: 2 } }
  const turn = { mode: "exploration" as const, characters: [pc("branka", rolling), pc("milos"), pc("thalbern", { hasReplied: true, isComplete: true }), pc("wren", { controlledBy: "ai" })] }
  assert.equal(canActInTurn(turn, "branka", "open")?.id, "branka")
  assert.equal(canActInTurn(turn, "milos", "open")?.id, "milos")
  assert.equal(canActInTurn(turn, "thalbern", "open"), undefined)
  assert.equal(canActInTurn(turn, "wren", "open"), undefined)
  assert.equal(canActInTurn(turn, "nobody", "open"), undefined)
  assert.equal(canActInTurn({ mode: "exploration", characters: [pc("milos", { conditions: [{ id: "stunned" }] })] }, "milos", "open"), undefined)
})
