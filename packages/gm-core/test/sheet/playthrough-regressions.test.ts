import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts, Llm } from "../../src/ports"
import { recentHeroMoves, suggestActions, suggestionNarrative, visibleForStanding } from "../../src/services/ai-pc-turn-service"
import { createNarrativeGenerationService } from "../../src/services/narrative-generation-service"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import type { EncounterHazards } from "../../src/sheet/hazards-state"
import { takeMove } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { authoredStory } from "../../src/story/authored"
import type { StoryBeat } from "../../src/story/beats"
import { storyRules } from "../../src/story/prompt"
import { waitsOnAnswer } from "../../src/story/turn"
import type { TurnCharacter } from "../../src/types/adventure"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt } from "../../src/wiki-adventures/runtime-context"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"

const lyraSheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet

const pc = (id: string, name: string, extra: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({ id, name, type: "pc", hitPoints: 10, healthPercent: 100, sheet: lyraSheet, ...extra }) as TurnCharacter

test("readAction refuses 1-minute and ritual spells in urgent roundBudget <= 2 exploration standoffs", async () => {
  let pick: Record<string, unknown> = { check: "cast", spell: "identify", ritual: true, fight: false }
  const ports = {
    llm: {
      generateObject: async () => ({ object: pick }),
    },
  } as unknown as GmPorts
  const { readAction } = createRollRequirementService(ports)
  const lyra = pc("lyra", "Lyra Silvanus")
  const urgentIdentify = await readAction("Lyra begins the Identify ritual over the crate.", lyra, {
    encounterMode: "exploration",
    roundBudget: 1,
    present: [lyra],
  })
  assert.equal(urgentIdentify.ruling?.name, "Not Enough Time")
  assert.equal(urgentIdentify.ruling?.revise, true)
  assert.equal(urgentIdentify.cast, undefined)

  // A 1-action spell cast slowly as a ritual (10 minutes) is also refused in a tight standoff, but allowed when relaxed.
  pick = { check: "cast", spell: "detect-magic", ritual: true, fight: false }
  const urgentRitual = await readAction("Lyra casts Detect Magic as a ritual.", lyra, {
    encounterMode: "exploration",
    roundBudget: 1,
    present: [lyra],
  })
  assert.equal(urgentRitual.ruling?.name, "Not Enough Time")
  assert.equal(urgentRitual.ruling?.revise, true)
  assert.equal(urgentRitual.cast, undefined)

  const relaxedRitual = await readAction("Lyra casts Detect Magic as a ritual.", lyra, {
    encounterMode: "exploration",
    present: [lyra],
  })
  assert.equal(relaxedRitual.ruling, undefined)
  assert.equal(relaxedRitual.cast?.cast.spell, "detect-magic")
  assert.equal(relaxedRitual.cast?.cast.ritual, true)
})

test("a charm cast on someone in the crowd is refused aloud, not dropped", async () => {
  const pick: Record<string, unknown> = { check: "cast", spell: "charm-person", targets: [], fight: false }
  const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as unknown as GmPorts)
  const lyra = pc("lyra", "Lyra Silvanus")
  const read = await readAction("Lyra casts Charm Person on the pot-seller.", lyra, { encounterMode: "exploration", present: [lyra] })
  assert.equal(read.cast, undefined)
  assert.equal(read.ruling?.name, "No Target")
  assert.equal(read.ruling?.revise, true)
})

test("a spell a hero cannot cast hands the turn back instead of spending it", async () => {
  const lyra = pc("lyra", "Lyra Silvanus")
  const readFor = async (spellNamed: string, hero: TurnCharacter) => {
    const pick: Record<string, unknown> = { check: "none", spellNamed, fight: true }
    const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as unknown as GmPorts)
    return (await readAction("Lyra casts it.", hero, { encounterMode: "combat", present: [hero] })).ruling
  }
  const unknown = await readFor("cure-wounds", lyra)
  assert.equal(unknown?.name, "Not Their Spell")
  assert.equal(unknown?.revise, true)
  // "I hurl a ball of fire" was read as a spell by a name no spell has, and nothing was said of it.
  const loose = await readFor("Ball of Fire", lyra)
  assert.deepEqual([loose?.name, loose?.text, loose?.revise], ["Not Their Spell", "Lyra Silvanus does not know Ball of Fire. The spell is not cast.", true])
  assert.equal(await readFor("none", lyra), undefined)
  const npc = await readFor("cure-wounds", { ...lyra, type: "npc" } as TurnCharacter)
  assert.equal(npc?.revise, undefined)
})

test("a hero with no dagger left is told so, and keeps the turn", async () => {
  // Thalbern threw his only dagger, and it lies 60 feet off. The next throw was read as no check, and nothing was said.
  const thalbern = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet; equipment: TurnCharacter["equipment"] }
  const armed = pc("thalbern", "Thalbern", { sheet: thalbern.sheet, equipment: thalbern.equipment, position: { x: 0, y: 0 } })
  const out = { ...armed, sheet: { ...thalbern.sheet, stock: { carried: { dagger: 0 }, loose: [{ id: "dagger", at: { x: 0, y: 60 } }] } } } as TurnCharacter
  const owlbear = { id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, healthPercent: 100, position: { x: 0, y: 5 } } as unknown as TurnCharacter
  const floor = { places: [], solids: [], doors: [], water: [], walls: [] } as unknown as EncounterFloor
  const prompts: string[] = []
  const throwBy = async (hero: TurnCharacter) => {
    const pick: Record<string, unknown> = { check: "attack", weapon: "dagger", target: "owlbear", thrown: true, fight: true }
    const llm = {
      generateObject: async ({ prompt }: { prompt: string }) => {
        prompts.push(prompt)
        return { object: pick }
      },
    }
    const { readAction } = createRollRequirementService({ llm } as unknown as GmPorts)
    return await readAction("Thalbern throws his dagger at the Owlbear.", hero, { encounterMode: "combat", present: [hero, owlbear], floor })
  }
  const first = await throwBy(armed)
  assert.ok(first.roll)
  const second = await throwBy(out)
  assert.equal(second.roll, null)
  assert.equal(second.ruling?.name, "Out Of Daggers")
  assert.equal(second.ruling?.revise, true)
  // The game master is told to name the attack all the same, and only when a weapon is out.
  assert.doesNotMatch(prompts[0], /though none is left/)
  assert.match(prompts[1], /An attack with dagger is still "check": "attack"/)
  // One lying within 5 feet is picked up and thrown.
  const beside = { ...out, sheet: { ...out.sheet, stock: { carried: { dagger: 0 }, loose: [{ id: "dagger", at: { x: 3, y: 0 } }] } } } as TurnCharacter
  assert.ok((await throwBy(beside)).roll)
})

test("a hero who steps to a friend and strikes another goes on to the one struck", async () => {
  // Branka steps in front of Ilya, 9 feet off, and swings at Barok, who stands 10 feet past where that walk ends.
  const branka = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", import.meta.url), "utf8")) as { sheet: Sheet }
  const hero = pc("branka", "Branka", { sheet: branka.sheet, position: { x: 0, y: 0 } })
  const ilya = pc("ilya", "Ilya", { position: { x: 0, y: 14 } })
  const barok = { id: "barok", name: "Barok", type: "npc", statBlock: "tough", hitPoints: 32, healthPercent: 100, position: { x: 1, y: 19 } } as unknown as TurnCharacter
  const floor = { places: [], solids: [], doors: [], water: [], walls: [] } as unknown as EncounterFloor
  const strike = async (foe: TurnCharacter) => {
    const pick: Record<string, unknown> = { check: "attack", weapon: "warhammer", target: "barok", moveTo: "ilya", fight: true }
    const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as unknown as GmPorts)
    return readAction("Branka steps in front of Ilya and swings at Barok.", hero, { encounterMode: "combat", floor, present: [hero, ilya, foe] })
  }
  const near = await strike(barok)
  assert.equal(near.ruling, undefined)
  assert.equal(near.roll?.rollType, "Warhammer")
  // Out of her Speed altogether, she stops beside Ilya as she said, and the swing is refused.
  const far = await strike({ ...barok, position: { x: 1, y: 60 } } as TurnCharacter)
  assert.equal(far.ruling?.name, "Out Of Reach")
  assert.equal(far.move?.feet, 9)
})

test("emptying a drawer and then creeping past a guard still asks for the Stealth roll", async () => {
  const hero = pc("branka", "Branka")
  const encounter = { props: [{ id: "drawer", label: "Desk Drawer", kind: "chest", loot: [{ id: "purse", copper: 100 }] }] } as unknown as EncounterHazards
  const readFor = async (extra: Record<string, unknown>) => {
    const pick: Record<string, unknown> = { hazardId: "drawer", hazardAction: "loot", fight: false, ...extra }
    const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as unknown as GmPorts)
    return readAction("Branka empties the drawer.", hero, { encounterMode: "exploration", present: [hero], encounterId: "study", encounter })
  }
  const both = await readFor({ check: "stealth", difficulty: "medium" })
  assert.equal(both.propAttempt?.action, "loot")
  assert.equal(both.roll?.rollType, "Stealth")
  const alone = await readFor({ check: "none" })
  assert.equal(alone.propAttempt?.action, "loot")
  assert.equal(alone.roll, null)
})

test("a hero's question to a stallkeeper with no turn is left for the round's end to answer", () => {
  const ask = (by: StoryBeat["by"], to?: string) => [{ kind: "line", by, speaker: by.character ?? "yeva", text: "Fair wheel, fair trade, aye?", ...(to ? { to } : {}) } as StoryBeat]
  assert.equal(waitsOnAnswer(ask({ step: "reply", character: "yeva" })), false)
  assert.equal(waitsOnAnswer(ask({ step: "reply", character: "yeva" }, "milos")), true)
  assert.equal(waitsOnAnswer(ask({ step: "npc", character: "dmitri" })), true)
})

test("suggestionNarrative falls back to the previous turn when waitsOnAnswer opens an empty turn", () => {
  const lyra = pc("lyra", "Lyra Silvanus")
  const thalbern = pc("thalbern", "Thalbern")
  const t7 = {
    order: 7,
    encounterId: "overboard",
    characters: [lyra, thalbern],
    story: [
      { kind: "line", by: { step: "reply", character: "thalbern" }, speaker: "thalbern", to: "lyra", text: "Well met. I am Thalbern of the Valkarr woods. Are you unharmed?" } as StoryBeat,
    ],
  }
  const t8 = { order: 8, encounterId: "overboard", characters: [lyra, thalbern], story: [] as StoryBeat[] }
  const narrative = suggestionNarrative([t7, t8], t8, "lyra")
  assert.match(narrative, /Are you unharmed\?/)

  const lately = recentHeroMoves(
    [
      {
        order: 6,
        story: [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra pushes her spectacles up and calls out." } as StoryBeat],
      },
    ],
    8,
    "lyra"
  )
  assert.deepEqual(lately, ["Lyra pushes her spectacles up and calls out."])
})

test("suggestActions includes standing, sceneState, lately, anti-repetition, and urgent ritual guards", async () => {
  const prompts: string[] = []
  const llm: Llm = {
    generateText: async () => ({ text: "" }),
    generateObject: async ({ prompt }) => {
      prompts.push(prompt)
      return { object: { suggestions: [{ label: "Answer Thalbern", text: 'Lyra nods. "I am unharmed."' }] } } as never
    },
  }
  const lyra = pc("lyra", "Lyra Silvanus")
  const thalbern = pc("thalbern", "Thalbern")
  await suggestActions(llm, lyra, 'Thalbern: "Are you unharmed?"', [lyra, thalbern], "", undefined, [], undefined, {
    standing: "The pier after the tug has gone.\n- Lyra Silvanus, at the reeds by the gangway: Thalbern 5.",
    sceneState: "SETTLED IN THIS SCENE:\n- The boat and crate are gone downstream.",
    lately: ["Lyra pushes her spectacles up and turns to Thalbern."],
    urgent: true,
  })
  assert.equal(prompts.length, 1)
  assert.match(prompts[0], /The pier after the tug has gone/)
  assert.match(prompts[0], /The boat and crate are gone downstream/)
  assert.match(prompts[0], /Do not repeat the same phrasing, gesture, or question/)
  assert.match(prompts[0], /Do NOT suggest spells or rituals that take 1 minute or longer/)
  assert.match(prompts[0], /ranged attacks and ranged spell attacks roll with Disadvantage/)
})

test("visibleForStanding hides unseen strangers until they appear publicly or share knowledge", () => {
  const lyra = pc("lyra", "Lyra Silvanus")
  const poppen = pc("poppen", "Poppen Quickfoot")
  const reinhard = { id: "reinhard", name: "Reinhard", type: "npc", hitPoints: 20, healthPercent: 100 } as TurnCharacter
  const unseen = visibleForStanding([lyra, poppen, reinhard], "lyra", {
    strangers: true,
    story: [{ kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", text: "Poppen creeps closer.", private: true } as StoryBeat],
    knowledge: [],
  })
  assert.deepEqual(
    unseen.map((c) => c.id),
    ["lyra", "reinhard"]
  )
  const met = visibleForStanding([lyra, poppen, reinhard], "lyra", {
    strangers: true,
    story: [{ kind: "action", by: { step: "reply", character: "poppen" }, actor: "poppen", target: "lyra", text: "Poppen hurries down to help." } as StoryBeat],
    knowledge: [],
  })
  assert.deepEqual(
    met.map((c) => c.id),
    ["lyra", "poppen", "reinhard"]
  )
})

test("writeReply prompt blocks stranger name leaks and allows natural lines for indirect speech, and storyRules avoids huddle over-privacy", async () => {
  const prompts: string[] = []
  const ports = {
    content: {},
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        prompts.push(prompt)
        return { object: { beats: [{ kind: "line", who: "poppen", to: "lyra", text: "I'm Poppen Quickfoot. What was in that crate?" }] } }
      },
    },
  } as unknown as GmPorts
  const { writeReply } = createNarrativeGenerationService(ports)
  const poppen = pc("poppen", "Poppen Quickfoot")
  const lyra = pc("lyra", "Lyra Silvanus")
  await writeReply({
    character: poppen,
    playerInput: "Introduce myself and ask about the relic",
    turn: { encounterId: "overboard", story: [], characters: [poppen, lyra] },
  })
  assert.equal(prompts.length, 1)
  assert.match(prompts[0], /NEVER replace a stranger description/)
  assert.match(prompts[0], /describes speech indirectly without quotes/)
  assert.match(storyRules({ cast: [{ id: "lyra", name: "Lyra Silvanus", type: "pc" }] }), /speaking quietly or low while standing together in the same huddle/)
})

test("round-end progression prompt renders openThreads with exact ids so resolvedThreadIds can close them", () => {
  const artifacts = {
    manifest: { title: "Covert Cargo", startEncounterId: "overboard", summary: "" },
    encounters: {
      overboard: {
        id: "overboard",
        title: "Overboard",
        sections: { intro: "Lyra hauls herself out.", gmNotes: "" },
        typedLinks: [],
        npcRefs: [],
        assetIds: [],
        transitions: [],
      },
    },
    entities: { locations: {}, npcProfiles: {}, premadeCharacterProfiles: {}, factions: {}, items: {}, assets: {} },
    characterSheets: { premadeCharacters: {}, npcs: {} },
    graph: { startEncounterId: "overboard", encounterTransitions: [], typedLinks: [] },
  } as unknown as RuntimeArtifacts
  const packet = assembleGameplayContextPacket({
    artifacts,
    contentRef: { source: "localWiki", settingId: "realm-of-myr", adventureId: "covert-cargo", planId: "covert-cargo", contentVersion: "1", contentHash: "h" },
    session: {
      adventureInstanceId: "adv-1",
      currentTurnOrder: 10,
      currentTurn: {
        id: "t10",
        adventureId: "adv-1",
        encounterId: "overboard",
        title: "Overboard",
        order: 10,
        story: [],
        characters: [pc("lyra", "Lyra Silvanus")],
      },
      allTurns: [],
      openThreads: [{ id: "relic-fate-pact", title: "Whose relic?", text: "Their bargain is not yet sealed." }],
    },
  })
  const prompt = buildWikiEncounterProgressionPrompt(packet)
  assert.match(prompt, /Open Story Threads/)
  assert.match(prompt, /- relic-fate-pact \(Whose relic\?\): Their bargain is not yet sealed\./)
  assert.match(prompt, /approvalPatch/)
  const quietPrompt = buildWikiEncounterProgressionPrompt(packet, undefined, { quiet: true })
  assert.doesNotMatch(quietPrompt, /approvalPatch/)
})

test("storyRules preserves beast and role titles instead of truncating Giant Wolf Spider to Giant", () => {
  const rules = storyRules({
    cast: [
      { id: "thalbern", name: "Thalbern", type: "pc" },
      { id: "giant-wolf-spider", name: "Giant Wolf Spider", type: "npc" },
      { id: "cowl-archer", name: "Cowled Rogue", type: "npc" },
    ],
  })
  assert.doesNotMatch(rules, /as Giant, not Giant Wolf Spider/)
  assert.doesNotMatch(rules, /as Cowled, not Cowled Rogue/)
  assert.match(rules, /never shorten a monster or role to its first word/i)
})

test("authoredStory drops intro beats spoken or aimed directly at an NPC recorded dead in deadIds", () => {
  const intro = [
    "The dust settles over shattered crates.",
    "{actor: astrid-blackthorn} Astrid wipes her blade.",
    "{actor: petra-velan} Petra calls from the ship's deck.",
    "{speaker: petra-velan, to: astrid-blackthorn} Astrid! Look at the cage!",
  ].join("\n\n")
  const beats = authoredStory(intro, undefined, new Set(["astrid-blackthorn"]))
  assert.equal(beats.length, 2)
  assert.equal(beats[0].text, "The dust settles over shattered crates.")
  assert.equal(beats[1].text, "Petra calls from the ship's deck.")
})

test("writeReply warns against naming hidden characters, unheard strangers, and unintroduced clicked NPCs", async () => {
  const prompts: string[] = []
  const ports = {
    content: {},
    llm: {
      async generateObject({ prompt }: { prompt: string }) {
        prompts.push(prompt)
        return { object: { beats: [{ kind: "action", who: "poppen", text: "Poppen stays hidden and watches." }] } }
      },
    },
  } as unknown as GmPorts
  const { writeReply } = createNarrativeGenerationService(ports)
  const poppen = pc("poppen", "Poppen Quickfoot")
  const thalbern = { ...pc("thalbern", "Thalbern"), conditions: [{ id: "invisible" as const }] }
  const dmitri = { id: "dmitri", name: "Dmitri Volkov", type: "npc" as const } as TurnCharacter
  await writeReply({
    character: poppen,
    playerInput: "Poppen stays hidden and watches.",
    turn: { encounterId: "the-shipment", story: [], characters: [poppen, thalbern, dmitri] },
    target: { id: "dmitri", kind: "npc", label: "Dmitri Volkov" },
    unheard: "NAMES POPPEN QUICKFOOT HAS NOT HEARD: Thalbern.",
  })
  assert.equal(prompts.length, 1)
  assert.match(prompts[0], /Hidden from Poppen Quickfoot: Thalbern/)
  assert.match(prompts[0], /NAMES POPPEN QUICKFOOT HAS NOT HEARD: Thalbern/)
  assert.match(prompts[0], /Do NOT put "Dmitri Volkov"/)
})

test("a damaging spell aimed at a lock or object with no creature target still records the cast and spends its slot", async () => {
  const pick: Record<string, unknown> = { check: "cast", spell: "ray-of-frost", targets: [], fight: false }
  const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: pick }) } } as unknown as GmPorts)
  const lyra = pc("lyra", "Lyra Silvanus")
  const read = await readAction("Lyra casts Ray of Frost at the iron lockplate.", lyra, { encounterMode: "exploration", present: [lyra] })
  assert.equal(read.ruling, undefined)
  assert.equal(read.roll, null)
  assert.equal(read.cast?.cast.spell, "ray-of-frost")
  assert.deepEqual(read.cast?.cast.targets, [])
})

test("a spell read as named and cast on no one is answered, unless it does harm and may be aimed at a thing", async () => {
  const lyra = pc("lyra", "Lyra Silvanus")
  const read = async (spellNamed: string) => {
    const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: { check: "none", spellNamed, fight: false } }) } } as unknown as GmPorts)
    return readAction("Lyra murmurs a spell at the scholar by the bar.", lyra, { encounterMode: "exploration", present: [lyra] })
  }
  const charmed = await read("Charm Person")
  assert.equal(charmed.ruling?.name, "No Target")
  assert.equal(charmed.ruling?.revise, true)
  assert.equal(charmed.cast, undefined)
  // A light or a sensing takes no one, and Ray of Frost may freeze a puddle.
  for (const name of ["Detect Magic", "Ray of Frost"]) assert.equal((await read(name)).ruling, undefined, name)
})

test("a spell attack aimed at a thing leaves the only foe beside it alone, and one aimed at nothing named still lands on them", async () => {
  const guard = { ...pc("guard", "House Guard"), type: "npc" as const } as TurnCharacter
  const lyra = pc("lyra", "Lyra Silvanus")
  const read = async (pick: Record<string, unknown>) => {
    const { readAction } = createRollRequirementService({ llm: { generateObject: async () => ({ object: { check: "cast", spell: "ray-of-frost", targets: [], fight: false, ...pick } }) } } as unknown as GmPorts)
    return readAction("Lyra casts Ray of Frost at the tapestry beside the guard.", lyra, { encounterMode: "exploration", present: [lyra, guard], hotspots: [{ id: "tapestry", label: "the tapestry" }] as never })
  }
  for (const pick of [{ spellPlace: "tapestry" }, { targets: ["tapestry"] }]) {
    const frosted = await read(pick)
    assert.equal(frosted.roll, null)
    assert.deepEqual(frosted.cast?.cast.targets, [])
    assert.equal(frosted.cast?.cast.place, "tapestry")
  }
  const shot = (await read({})).roll
  assert.ok(shot && "cast" in shot)
  assert.deepEqual((shot as { cast: { targets: string[] } }).cast.targets, ["guard"])
})

test("voluntary walk to a named place inside an open drop pit stops at the rim instead of falling in", () => {
  const hero = pc("wrenna", "Wrenna", { position: { x: 0, y: 0 } })
  const floor = {
    places: [{ id: "hatch", label: "the cargo hatch", at: { x: 15, y: 0 } }],
    solids: [],
    doors: [],
    water: [],
    walls: [],
    drops: [{ id: "ship-cargo-hatch", label: "Burst Cargo Hold Hatch", feet: 10, water: false, shape: { kind: "circle", x: 15, y: 0, radius: 3.6 } }],
  } as unknown as EncounterFloor
  const inspect = takeMove({ floor, mover: hero, others: [], ask: { to: "hatch" } })
  assert.ok(inspect)
  assert.equal(inspect.fellFeet, undefined)
  assert.ok(inspect.at.x < 11.4, `expected Wrenna to stop at the rim of the hatch, got x=${inspect.at.x}`)

  const jumpIn = takeMove({ floor, mover: hero, others: [], ask: { to: "hatch", constraint: { method: "drop" } } })
  assert.ok(jumpIn)
  assert.equal(jumpIn.fellFeet, 10)
})
