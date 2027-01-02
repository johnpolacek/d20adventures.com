import assert from "node:assert/strict"
import { test } from "node:test"
import {
  activeHotspots,
  aiCompanionShouldAct,
  type BeatLike,
  canActInTurn,
  enterCombat,
  hadCombatBeat,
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
  turnPhase,
  waitingOnHuman,
  wasAddressed,
  wasCompanionAddressed,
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

  // On a later unaddressed beat in the same round, once every NPC has had a turn in the scene, prefer one who has not spoken yet this round.
  const allHadTurn = () => true
  const reinhardSpoke = (id: string) => id === "reinhard"
  assert.equal(npcShouldAct({ npc: reinhard, turn: roomTurn, storySince: general, hadTurn: allHadTurn, spokeThisRound: reinhardSpoke }), false)
  assert.equal(npcShouldAct({ npc: silas, turn: roomTurn, storySince: general, hadTurn: allHadTurn, spokeThisRound: reinhardSpoke }), true)
  assert.equal(npcShouldAct({ npc: aelar, turn: roomTurn, storySince: general, hadTurn: allHadTurn, spokeThisRound: reinhardSpoke }), false)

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

test("scoped answers in parallel exploration: regular NPCs and unaddressed AI companions stay out of the way until called on or round end", () => {
  const silas = npc("silas", { side: "none", initiative: 20 })
  const wren = pc("wren", { controlledBy: "ai", initiative: 5 })
  const done = { hasReplied: true, isComplete: true }
  const afterBranka = { mode: "exploration" as const, characters: [silas, wren, pc("branka", done), pc("milos")], story: [] as BeatLike[] }
  // Unscoped (local play) keeps Step 1: Silas answers Branka's beat.
  assert.equal(owedAnswer(afterBranka)?.id, "silas")
  // Scoped: Silas answered inline, and Wren was not addressed, so Milos keeps the floor without interruption.
  assert.equal(owedAnswer(afterBranka, { scoped: true }), undefined)
  assert.equal(spotlightActor(afterBranka, "open", { scoped: true })?.id, "milos")
  // When Branka directly addresses Wren, Wren IS owed an answer.
  const askedWren = { ...afterBranka, story: [{ kind: "line", by: { step: "reply", character: "branka" }, to: "wren" }] }
  assert.equal(owedAnswer(askedWren, { scoped: true })?.id, "wren")
  assert.equal(spotlightActor(askedWren, "open", { scoped: true })?.id, "wren")
  const wrenDone = { ...askedWren, characters: askedWren.characters.map((c) => (c.id === "wren" ? { ...c, ...done } : c)) }
  assert.equal(owedAnswer(wrenDone, { scoped: true }), undefined)
  assert.equal(spotlightActor(wrenDone, "open", { scoped: true })?.id, "milos")
  // A hero mid-roll is still out.
  const milosRolling = { ...wrenDone, characters: wrenDone.characters.map((c) => (c.id === "milos" ? { ...c, hasReplied: true, rollRequired: { rollType: "Insight", difficulty: 12, modifier: 2 } } : c)) }
  assert.equal(owedAnswer(milosRolling, { scoped: true }), undefined)
  // Every hero done: whoever is left closes the round.
  const allDone = { ...wrenDone, characters: wrenDone.characters.map((c) => (c.id === "milos" ? { ...c, ...done } : c)) }
  assert.equal(owedAnswer(allDone, { scoped: true })?.id, "silas")
  // In fixed order, scoped changes nothing.
  assert.equal(owedAnswer(afterBranka, { scoped: true, spotlight: "order" })?.id, "silas")
})

test("aiCompanionShouldAct keeps AI companions in the back seat during exploration unless addressed, while always acting in combat", () => {
  const lyra = pc("lyra", { hasReplied: true, isComplete: true })
  const wren = pc("wren", { controlledBy: "ai" })
  const garlan = npc("garlan", { side: "none" })
  const explore = { mode: "exploration" as const, characters: [lyra, wren, garlan] }

  // Unaddressed exploration beat (Lyra talks to Garlan, or inspects the room): Wren stays quiet.
  const toGarlan: BeatLike[] = [
    { kind: "line", by: { step: "reply", character: "lyra" }, to: "garlan" },
    { kind: "line", by: { step: "npc", character: "garlan" }, to: "lyra" },
  ]
  assert.equal(wasCompanionAddressed("wren", toGarlan), false)
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: toGarlan }), false)

  // Wren's own earlier beat does not self-trigger.
  const ownBeat: BeatLike[] = [{ kind: "action", by: { step: "reply", character: "wren" }, target: "wren" }]
  assert.equal(wasCompanionAddressed("wren", ownBeat), false)

  // Addressed by a human hero (spoken line or targeted action, including multi-recipient alsoTo) -> acts.
  const humanAsked: BeatLike[] = [{ kind: "line", by: { step: "reply", character: "lyra" }, to: "wren" }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: humanAsked }), true)
  const humanTargeted: BeatLike[] = [{ kind: "action", by: { step: "reply", character: "lyra" }, target: "wren" }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: humanTargeted }), true)
  const groupAsked: BeatLike[] = [{ kind: "line", by: { step: "reply", character: "lyra" }, to: "garlan", alsoTo: ["wren"] }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: groupAsked }), true)
  assert.equal(wasAddressed("wren", groupAsked), true)
  const groupTargeted: BeatLike[] = [{ kind: "action", by: { step: "reply", character: "lyra" }, target: "garlan", alsoTo: ["wren"] }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: groupTargeted }), true)
  assert.equal(wasAddressed("wren", groupTargeted), true)

  // Addressed by an NPC -> acts.
  const npcAsked: BeatLike[] = [{ kind: "line", by: { step: "npc", character: "garlan" }, to: "wren" }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: npcAsked }), true)

  // Harmed or affected by a feature or roll -> acts.
  const healed: BeatLike[] = [{ kind: "feature", by: { step: "reply", character: "lyra" }, harm: [{ target: "wren" }] }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: healed }), true)
  const struck: BeatLike[] = [{ kind: "roll", by: { step: "npc", character: "garlan" }, attack: { target: "wren" } }]
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: explore, storySince: struck }), true)

  // Mid-roll (e.g. Death Saving Throw), dominated, or combat -> always acts even unaddressed.
  const dyingWren = pc("wren", { controlledBy: "ai", hitPoints: 0, healthPercent: 0, hasReplied: true, rollRequired: { rollType: "Death Saving Throw", difficulty: 10, modifier: 0, deathSave: true } })
  assert.equal(aiCompanionShouldAct({ companion: dyingWren, turn: explore, storySince: [] }), true)
  const dominatedWren = pc("wren", { controlledBy: "ai", master: { id: "garlan", side: "foe" } })
  assert.equal(aiCompanionShouldAct({ companion: dominatedWren, turn: explore, storySince: [] }), true)
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: { ...explore, mode: "combat" }, storySince: [] }), true)

  // When no human PC can act in exploration (e.g. unconscious/stable at 0 HP, or an all-AI watch party), AI companions step up instead of soft-locking.
  const stableLyra = pc("lyra", { hitPoints: 0, healthPercent: 0 })
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: { mode: "exploration", characters: [stableLyra, wren, garlan] }, storySince: [] }), true)
  assert.equal(aiCompanionShouldAct({ companion: wren, turn: { mode: "exploration", characters: [wren, garlan] }, storySince: [] }), true)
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

test("turnPhase names whose turn it is: a reaction, a roll, the combat actor, an owed answer, the open beats, or the round's end", () => {
  const skill = { rollType: "Athletics", difficulty: 12, modifier: 2 }
  const deathSave = { rollType: "Death Saving Throw", difficulty: 10, modifier: 0, deathSave: true }
  const goblin = npc("goblin", { initiative: 18 })

  // Combat: a dying hero's Death Saving Throw waits for their place in initiative, behind a faster foe.
  const dying = pc("lyra", { initiative: 8, hitPoints: 0, healthPercent: 0, hasReplied: true, rollRequired: deathSave })
  const fight = { mode: "combat" as const, characters: [goblin, dying] }
  assert.deepEqual(turnPhase(fight), { kind: "combat_actor", actor: goblin })
  const goblinDone = { mode: "combat" as const, characters: [{ ...goblin, hasReplied: true, isComplete: true }, dying] }
  assert.deepEqual(turnPhase(goblinDone), { kind: "awaiting_roll", actor: dying })

  // Exploration: an AI companion mid-roll, and a dying hero's save, hold the spotlight before any pending hero.
  const wren = pc("wren", { controlledBy: "ai", hasReplied: true, rollRequired: skill })
  const poppen = pc("poppen")
  assert.deepEqual(turnPhase({ mode: "exploration", characters: [poppen, wren] }), { kind: "awaiting_roll", actor: wren })
  assert.deepEqual(turnPhase({ mode: "exploration", characters: [poppen, dying] }), { kind: "awaiting_roll", actor: dying })

  // Exploration: the heroes still to act, whether their beats run side by side, and whether a focus moment gathers.
  const lyra = pc("lyra")
  const silas = npc("silas", { side: "none", initiative: 20 })
  const open = { mode: "exploration" as const, characters: [silas, poppen, lyra] }
  assert.deepEqual(turnPhase(open), { kind: "exploration_open", heroes: [poppen, lyra], parallel: true, gathering: false })
  const focus = { id: "silas", kind: "npc" as const, label: "Silas", pulled: ["poppen"] }
  assert.deepEqual(turnPhase({ ...open, focus }), { kind: "exploration_open", heroes: [poppen, lyra], parallel: true, gathering: true })

  // A hero's beat taken: Silas owes it an answer. With all answered, the round is complete.
  const lyraDone = { ...lyra, hasReplied: true, isComplete: true }
  assert.deepEqual(turnPhase({ mode: "exploration", characters: [silas, lyraDone] }), { kind: "exploration_owed", actor: silas })
  assert.deepEqual(turnPhase({ mode: "exploration", characters: [{ ...silas, hasReplied: true, isComplete: true }, lyraDone] }), { kind: "round_complete" })
})

test("a mid-roll hero keeps their roll when combat breaks out, ahead of a faster foe", () => {
  const skill = { rollType: "Sleight of Hand", difficulty: 14, modifier: 5 }
  const thief = pc("lyra", { initiative: 6, hasReplied: true, rollRequired: skill })
  const guard = npc("guard", { initiative: 19 })
  const turn = { mode: "combat" as const, characters: [guard, thief] }
  assert.deepEqual(turnPhase(turn), { kind: "awaiting_roll", actor: thief })
  assert.equal(spotlightActor(turn)?.id, "lyra")
  assert.equal(canActInTurn(turn, "lyra")?.id, "lyra")
  assert.equal(waitingOnHuman(turn), true)
})

test("enterCombat readies NPCs who answered an exploration beat this round, but not the one who struck", () => {
  const lyra = pc("lyra", { hasReplied: true, isComplete: true })
  const silas = npc("silas", { side: "none", hasReplied: true, isComplete: true })
  const brute = npc("brute", { hasReplied: true, isComplete: true })
  const rat = npc("rat", { dead: true, hasReplied: true, isComplete: true })
  const started = enterCombat([lyra, silas, brute, rat], () => 10, "brute")
  const slot = (id: string) => started.characters.find((c) => c.id === id)?.isComplete
  assert.equal(slot("silas"), false)
  assert.equal(slot("brute"), true)
  assert.equal(slot("lyra"), true)
  assert.equal(slot("rat"), true)
})

test("in parallel exploration an answered or expired reaction resumes its NPC's turn though heroes are still to act", () => {
  const poppen = pc("poppen", { initiative: 14 })
  const lyra = pc("lyra", { initiative: 8, hasReplied: true, isComplete: true })
  const mira = pc("mira", { initiative: 6 })
  const bandit = npc("bandit", { side: "none", initiative: 12 })
  const offer = { npc: "bandit", offer: { to: "lyra" }, expiresAt: Date.now() + 60_000 }
  const characters = [poppen, bandit, lyra, mira]
  for (const [reaction, status] of [
    [{ ...offer, status: "answered" as const, answer: true }, "answered"],
    [{ ...offer, expiresAt: Date.now() - 1 }, "expired"],
    [{ ...offer, status: "offered" as const }, "offered"],
  ] as const) {
    const turn = { mode: "exploration" as const, characters, reaction }
    assert.deepEqual(turnPhase(turn, "open", { scoped: true }), { kind: "awaiting_reaction", npcId: "bandit", status })
    assert.equal(spotlightActor(turn, "open", { scoped: true })?.id, "bandit")
  }
  // A reaction whose NPC's turn is over holds nothing.
  const over = { mode: "exploration" as const, characters: [poppen, { ...bandit, hasReplied: true, isComplete: true }, lyra, mira], reaction: { ...offer, status: "answered" as const } }
  assert.equal(turnPhase(over, "open", { scoped: true }).kind, "exploration_open")
  // While a reaction holds the turn, no hero can start a new beat in Open Spotlight either.
  assert.equal(canActInTurn({ mode: "exploration", characters, reaction: { ...offer, status: "offered" } }, "poppen", "open"), undefined)
})

test("activeHotspots filters multi-destination exits against legal transitions and flattens to a single string", () => {
  const spots = [
    { id: "frontDoor", kind: "exit" as const, label: "Front Door", prompt: "Step outside", to: ["library", "tavern"] },
    { id: "hearth", kind: "prop" as const, label: "Hearth", prompt: "Inspect hearth" },
  ]
  const both = activeHotspots(spots, [{ toEncounterId: "library" }, { toEncounterId: "tavern" }])
  assert.deepEqual(both.map((h) => [h.id, h.to]), [
    ["frontDoor", "library or tavern"],
    ["hearth", undefined],
  ])

  const onlyOne = activeHotspots(spots, [{ toEncounterId: "tavern" }])
  assert.deepEqual(onlyOne.map((h) => [h.id, h.to]), [
    ["frontDoor", "tavern"],
    ["hearth", undefined],
  ])

  const noneAllowed = activeHotspots(spots, [{ toEncounterId: "docks" }])
  assert.deepEqual(noneAllowed.map((h) => h.id), ["hearth"])
})

test("hadCombatBeat treats hostile spell saving throws as combat openers, but not Calm Emotions or self/hazard saves", () => {
  const commandSave: BeatLike[] = [
    { kind: "feature", by: { step: "npc", character: "joran-antonov" }, character: "joran-antonov", name: "Command" },
    { kind: "roll", by: { step: "npc", character: "joran-antonov" }, character: "1749307435667", check: "Wisdom Saving Throw" },
  ]
  assert.equal(hadCombatBeat(commandSave), true)

  const calmSave: BeatLike[] = [
    { kind: "feature", by: { step: "reply", character: "milos-radan" }, character: "milos-radan", name: "Calm Emotions" },
    { kind: "roll", by: { step: "reply", character: "milos-radan" }, character: "joran-antonov", check: "Charisma Saving Throw" },
  ]
  assert.equal(hadCombatBeat(calmSave), false)

  const hazardSave: BeatLike[] = [
    { kind: "roll", by: { step: "roll", character: "1749307435667" }, character: "1749307435667", check: "Dexterity Saving Throw" },
  ]
  assert.equal(hadCombatBeat(hazardSave), false)
})

test("foes who have found nobody start no fight while every hero is hidden and no blow has landed", () => {
  const hero = (id: string, hidden: boolean) => ({ id, type: "pc", hitPoints: 8, ...(hidden ? { conditions: [{ id: "invisible", dc: 17 }] } : {}) })
  const foe = { id: "thug", type: "npc", side: "foe" as const, hitPoints: 20 }
  const next = (mode: "exploration" | "combat", hidden: boolean[], story: object[] = []) => {
    const characters = [...hidden.map((each, i) => hero(`hero-${i}`, each)), foe]
    return nextModeContinuing({ mode, characters, story } as never, characters as never)
  }
  assert.equal(next("exploration", [true, true]), "exploration")
  assert.equal(next("exploration", [true, false]), "combat")
  assert.equal(next("combat", [true, true]), "combat")
  assert.equal(next("exploration", [true], [{ kind: "roll", by: { step: "roll" }, attack: { target: "thug" } }]), "combat")
})
