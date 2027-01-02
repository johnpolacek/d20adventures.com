import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { authoredDmContext } from "@d20/gm-core/services/npc-turn-service"
import { withCondition } from "@d20/gm-core/sheet/conditions"
import { withDamage } from "@d20/gm-core/sheet/death"
import { activeVariants, applyWorldEffects } from "@d20/gm-core/story/world-state"
import { findCurrentActor } from "@d20/gm-core/utils/turn-actors"
import { game, type Packs, suggest, transitionsOf } from "./game"
import { judgeSays, leadingTo } from "./judged-way"
import { LocalStore } from "./store"
import { type Chapter, chapterOf, storyNote, withStory } from "./story"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }
const [THALBERN, LYRA, POPPEN] = ["thalbern", "1749159962941", "1749307435667"]

// A GM that moves to `next` and records each prompt it is sent.
function gm(next: string, patch: Record<string, unknown> = {}, prompts: string[] = []): Llm {
  return {
    generateText: async () => ({ text: "The night goes on." }),
    generateObject: async ({ schema, prompt }) => {
      prompts.push(prompt)
      const parsed = schema.safeParse({ nextEncounterId: next, beats: [{ kind: "narration", text: `On to ${next}.` }], adventurePatch: patch })
      if (parsed.success) return { object: parsed.data }
      throw new Error("Unexpected model request")
    },
  }
}
async function playing(run: (store: LocalStore, step: (next: string, patch?: Record<string, unknown>, prompts?: string[]) => Promise<void>) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "d20-story-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const step = async (next: string, patch: Record<string, unknown> = {}, prompts: string[] = []) => {
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, next, gm(next, patch, prompts)))({ kind: "continue", turnId: store.current()._id })
  }
  try {
    await run(store, step)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
// The Midnight Summons played to its end, with a find along the way.
async function midnight(store: LocalStore, step: (next: string, patch?: Record<string, unknown>) => Promise<void>) {
  await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
  await step("broken-silence")
  await step("owlbear-confrontation")
  // The Owlbear drops Thalbern to 0, all 11 of his hit points, and poisons him. The round's end takes him to the rescue.
  const thalbern = store.current().characters.find((c) => c.id === THALBERN)!
  Object.assign(thalbern, withCondition(withDamage(thalbern, 11).character, { id: "poisoned" }).character)
  store.save()
  await step("owlbear-confrontation", {
    summaryDelta: "Thalbern drove off the owlbear with fire and took a feather from its nest.",
    characterUpdates: [{ characterId: THALBERN, inventoryChanges: [{ op: "add", name: "Owlbear Feather", description: "Long, barred and grey." }] }],
  })
  await step("meeting-at-the-stones", { summaryDelta: "Wollandora told Thalbern of relics taken from the elven vaults and a riverboat bound for Kordavos." })
  await step("preparing-for-the-city", {
    summaryDelta: "Thalbern accepted the errand and set out down the Mordava after the boat.",
    openThreads: [{ id: "the-boat", title: "The riverboat", text: "A Valkaran-made boat carried the relics downstream toward Kordavos." }],
  })
  assert.equal(store.state!.adventure.status, "completed")
  assert.deepEqual(
    store
      .current()
      .characters.find((c) => c.id === THALBERN)!
      .conditions?.map((entry) => entry.id),
    ["poisoned"]
  )
}

test("in the sequel an NPC's turn reads who played the last adventure, and nothing only a hero knew", () => {
  const chapter: Chapter = {
    adventureId: "covert-cargo",
    title: "Covert Cargo",
    ending: "Overboard",
    heroes: [
      { id: LYRA, name: "Lyra" },
      { id: POPPEN, name: "Poppen" },
    ],
    summary: "Poppen lifted the tally from Silas's coat.",
    open: ["The tally: Silas has not missed it."],
    known: [{ text: "The payment bore the Drakovan seal.", knownBy: [POPPEN] }],
  }
  const { artifacts } = withStory(packs["welcome-to-kordavos"], [chapter])
  const read = (flags: Record<string, unknown>) => authoredDmContext(artifacts, "mystery-cargo", {}, { world: { flags: { "cargo.outcome": "overboard", ...flags } } as never })
  const silas = read({ "cargo.lyraWet": true })
  const notes = silas.encounterContext.instructions ?? ""
  assert.match(notes, /ADVENTURES PLAYED BEFORE THIS ONE[^\n]*Covert Cargo \(Lyra, Poppen\)/)
  for (const text of [notes, silas.rules?.premise ?? ""]) assert.doesNotMatch(text, /THE STORY SO FAR|lifted the tally|has not missed it|Drakovan seal/)
  // The GM's own prompts keep it all.
  assert.match(artifacts.manifest.premise ?? "", /THE STORY SO FAR[\s\S]*lifted the tally[\s\S]*Drakovan seal/)
  // Silas speaks of the river only where Lyra went into it, which the world remembers.
  assert.match(notes, /You were supposed to drown/)
  assert.doesNotMatch(read({}).encounterContext.instructions ?? "", /supposed to drown/)
})

test("a finished adventure becomes a chapter cut from what its save holds", async () => {
  await playing(async (store, step) => {
    await midnight(store, step)
    const chapter = chapterOf(store.state!)
    assert.equal(chapter.title, "The Midnight Summons")
    assert.equal(chapter.ending, "Timely Rescue, then Meeting at the Stones, then Preparing for the City")
    assert.deepEqual(chapter.heroes, [{ id: THALBERN, name: "Thalbern" }])
    assert.match(chapter.summary, /took a feather from its nest\.[\s\S]*set out down the Mordava after the boat\.$/)
    assert.deepEqual(chapter.open, ["The riverboat: A Valkaran-made boat carried the relics downstream toward Kordavos."])

    // A long summary keeps its end, in whole paragraphs.
    const long = structuredClone(store.state!)
    long.adventure.adventureSummaryMarkdown = [...Array.from({ length: 30 }, (_, i) => `Round ${i + 1}. ${"The fight went on. ".repeat(6)}`), "The tug cast off with the crate."].join("\n\n")
    const kept = chapterOf(long).summary
    assert.ok(kept.length <= 1200)
    assert.match(kept, /^Round \d+\. /)
    assert.match(kept, /The tug cast off with the crate\.$/)
  })
})

test("continuing carries the story and a hero's gear into the next adventure, and nothing else does", async () => {
  await playing(async (store, step) => {
    await midnight(store, step)
    await game(
      store,
      packs,
      offline
    )({
      kind: "start",
      provider: "claude",
      adventure: "covert-cargo",
      replace: true,
      continues: true,
      party: [
        { id: THALBERN, ai: false },
        { id: LYRA, ai: true },
        { id: POPPEN, ai: true },
      ],
    })
    assert.deepEqual(
      store.state!.story?.map((c) => c.title),
      ["The Midnight Summons"]
    )
    // He keeps the feather, gains this adventure's herb pouch, and is whole again.
    const thalbern = store.current().characters.find((c) => c.id === THALBERN)!
    const gear = thalbern.equipment!.map((e) => e.name)
    assert.ok(gear.includes("Owlbear Feather") && gear.includes("Herb Pouch") && gear.includes("Longbow"))
    assert.equal(gear.filter((name) => name === "Longbow").length, 1)
    assert.equal(thalbern.healthPercent, 100)
    // The pier opens with him hidden on the bank. Nothing he bore before comes with him.
    assert.ok(!thalbern.dead)
    assert.deepEqual(thalbern.conditions, [{ id: "invisible" }])

    // The GM reads it with the premise, and it outranks the notes.
    const prompts: string[] = []
    await step("the-transaction", {}, prompts)
    const asked = prompts.find((p) => p.includes("THE STORY SO FAR")) ?? ""
    assert.match(asked, /ADVENTURE PREMISE[^\n]*\nLyra, Poppen and Thalbern have never met/)
    assert.match(asked, /THE STORY SO FAR\.[^\n]*what is written here wins[^\n]*A hero knows only a chapter that names them/)
    assert.match(asked, /1\. The Midnight Summons\. Its last scenes: [^\n]*Preparing for the City\. Heroes: Thalbern\.\n[\s\S]*set out down the Mordava after the boat\.\nLeft open: The riverboat: /)

    // An AI hero's own move carries only what that hero lived.
    const turn = store.current()
    turn.story.push({ kind: "line", by: { step: "reply", character: THALBERN }, speaker: THALBERN, to: LYRA, text: "What do you make of it?" })
    for (const c of turn.characters) Object.assign(c, { hasReplied: c.id !== LYRA, isComplete: c.id !== LYRA })
    store.save()
    const moves: string[] = []
    const lyraMoves: Llm = {
      generateText: unused,
      generateObject: async ({ schema, prompt }) => {
        if (prompt.includes("You are the PLAYER (not the GM) roleplaying")) moves.push(prompt)
        for (const answer of [{ met: false }, { beats: [{ kind: "action", who: LYRA, text: "Waits." }] }, { check: "none" }]) {
          const parsed = schema.safeParse(answer)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error("Unexpected model request")
      },
    }
    await game(store, packs, judgeSays({}, lyraMoves))({ kind: "continue", turnId: turn._id })
    assert.match(moves[0] ?? "", /ADVENTURE PREMISE/)
    assert.ok(!moves[0].includes("THE STORY SO FAR") && !moves[0].includes("feather from its nest"))

    // Replies offered to a player carry only what their hero lived.
    const offered = async (id: string) => {
      const turn = store.current()
      for (const c of turn.characters) Object.assign(c, { hasReplied: c.id !== id, isComplete: c.id !== id, controlledBy: undefined })
      store.save()
      assert.equal(findCurrentActor(turn.characters)?.id, id)
      let prompt = ""
      const llm: Llm = {
        generateText: unused,
        generateObject: async (args) => {
          prompt = args.prompt
          return { object: args.schema.parse({ suggestions: [{ label: "Wait", text: "Waits." }] }) }
        },
      }
      await suggest(store.state, packs, llm, { kind: "suggest", turnId: turn._id, characterId: id })
      return prompt
    }
    assert.match(await offered(THALBERN), /THE STORY SO FAR[\s\S]*The Midnight Summons/)
    const lyras = await offered(LYRA)
    assert.match(lyras, /ADVENTURE PREMISE/)
    assert.ok(!lyras.includes("THE STORY SO FAR") && !lyras.includes("feather from its nest"))
  })
})

test("chapters add up along the chain, whoever the heroes are, and only through Continue", async () => {
  await playing(async (store, step) => {
    await midnight(store, step)
    // A game started from the Adventures page is fresh.
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo", replace: true })
    assert.equal(store.state!.story, undefined)
    assert.ok(
      !store
        .current()
        .characters.find((c) => c.id === THALBERN)!
        .equipment!.some((e) => e.name === "Owlbear Feather")
    )
  })
  await playing(async (store, step) => {
    await midnight(store, step)
    // Nor does the story go to an adventure the finished one does not lead to.
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", replace: true, continues: true })
    assert.equal(store.state!.story, undefined)
  })
  await playing(async (store, step) => {
    await midnight(store, step)
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo", replace: true, continues: true })
    // An unfinished adventure hands nothing on.
    await game(
      store,
      packs,
      offline
    )({
      kind: "start",
      provider: "claude",
      adventure: "welcome-to-kordavos",
      replace: true,
      continues: true,
      party: [
        { id: await hero(store), ai: false },
        { id: "branka-stoneveil", ai: true },
        { id: "milos-radan", ai: true },
      ],
    })
    assert.equal(store.state!.story, undefined)
  })
  await playing(async (store, step) => {
    await midnight(store, step)
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo", replace: true, continues: true })
    for (const next of ["the-fake", "battle-on-the-boat"]) await step(next)
    await step("the-crate", { summaryDelta: "The heroes took the boat. The crate never left the pier." })
    await step("return-to-the-city")
    assert.equal(store.state!.adventure.status, "completed")
    const sera = await hero(store)
    await game(
      store,
      packs,
      offline
    )({
      kind: "start",
      provider: "claude",
      adventure: "welcome-to-kordavos",
      replace: true,
      continues: true,
      party: [
        { id: sera, ai: false },
        { id: "branka-stoneveil", ai: true },
        { id: "milos-radan", ai: true },
      ],
    })
    assert.deepEqual(
      store.state!.story?.map((c) => [
        c.title,
        c.heroes
          .map((h) => h.name)
          .sort()
          .join(", "),
      ]),
      [
        ["The Midnight Summons", "Thalbern"],
        ["Covert Cargo", "Lyra Silvanus, Poppen Quickfoot, Thalbern"],
      ]
    )
    // Welcome to Kordavos's GM knows the crate never left the pier, though none of these heroes were there.
    const note = storyNote(store.state!.story)
    assert.match(note, /2\. Covert Cargo\. Its last scenes: Battle on the Boat, then The Crate, then Joining the Marquis Road\./)
    assert.match(note, /The crate never left the pier\./)
    assert.equal(storyNote(store.state!.story, sera), "")
    const prompts: string[] = []
    await step("the-front-of-the-line", {}, prompts)
    assert.ok(prompts.some((p) => p.includes("The crate never left the pier.")))
  })
})

test("WorldState flags and dead NPCs carry directly from Covert Cargo into Welcome to Kordavos variants", async () => {
  await playing(async (store, step) => {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    await step("the-fake")
    await step("battle-on-the-boat")
    // Slay Silas during Battle on the Boat.
    const silas = store.current().characters.find((c) => c.type === "npc" && c.name.toLowerCase().includes("silas"))
    assert.ok(silas, "expected Silas in battle-on-the-boat")
    silas.hitPoints = 0
    silas.healthPercent = 0
    silas.dead = true
    store.save()

    // Entering the-crate deterministically sets crate.reachedKordavos = false.
    await step("the-crate")
    assert.equal(store.state!.adventure.worldState?.flags["crate.reachedKordavos"], false)
    assert.ok(store.state!.adventure.worldState?.deadNpcs[silas.id], "expected Silas recorded dead in worldState")

    await step("return-to-the-city")
    assert.equal(store.state!.adventure.status, "completed")
    assert.equal(store.state!.adventure.worldState?.flags["road.approach"], "south-gate")

    // Continue directly into Welcome to Kordavos -> worldState carries over automatically.
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", replace: true, continues: true })
    assert.equal(store.state!.adventure.worldState?.flags["crate.reachedKordavos"], false)
    assert.equal(store.state!.adventure.worldState?.flags["road.approach"], "south-gate")
    assert.ok(store.state!.adventure.worldState?.deadNpcs[silas.id])

    // Step through to an-unsolicited-opportunity and verify the round-end GM prompt gets the deterministic variant.
    await step("the-front-of-the-line")
    await step("the-harvest-festival")
    await step("clan-conflict")
    await step("the-dragonbone-inn")
    await step("an-unsolicited-opportunity")
    const prompts: string[] = []
    await step("morning-at-the-dragonbone", {}, prompts)
    assert.ok(
      prompts.some((p) => p.includes("Crate Lost Upriver (active world state)") && p.includes("crate.reachedKordavos=false")),
      "expected Welcome to Kordavos variant and WORLD STATE block in GM prompt"
    )

    // Blackthorn's men went up the river for it that night, and it is in by the morning. The journal does not say so.
    const flags = () => store.state!.adventure.worldState!.flags
    assert.deepEqual([flags()["crate.reachedKordavos"], flags()["crate.late"], flags()["crate.custody"]], [true, true, "left-at-pier"])
    for (const id of ["crate.reachedKordavos", "crate.late"]) assert.equal(packs["welcome-to-kordavos"].artifacts.manifest.worldFlags?.[id]?.journal, undefined)

    // A hero who rode in hidden on the tug knows the shed, and the man at its door, and nobody else is told.
    store.state!.adventure.worldState!.flags[`left.${LYRA}`] = "boat"
    store.save()
    const alone = () => store.current().story.flatMap((beat) => (beat.kind === "action" && beat.private ? [`${beat.actor}: ${beat.text}`] : []))
    await step("the-silver-serpent-tavern")
    await step("arrival-at-the-docks")
    assert.match(alone().join("\n"), new RegExp(`^${LYRA}: Lyra has seen this quay before.*marked 14`))
    await step("the-silver-serpent-tavern")
    await step("arrival-at-the-docks")
    assert.deepEqual(alone(), [], "once is enough")
    await step("mystery-cargo")
    assert.match(alone().join("\n"), new RegExp(`^${LYRA}: Lyra knows the tall man with the scar`))
    assert.deepEqual(store.current().characters.filter((c) => c.type === "npc").map((c) => c.id).sort(), ["scarface-alaric", "warehouse-thug"], "both men died at the pier, so the house hired thugs")
  })
})

test("hero copper, backpack gear, and shared Party Pack carry across chained adventures", async () => {
  await playing(async (store, step) => {
    await midnight(store, step)
    // Give Thalbern custom coin, pack gear, and a coating, plus a shared Party Pack on the completed adventure.
    const t = store.current().characters.find((c) => c.id === THALBERN)!
    t.sheet = {
      ...t.sheet!,
      copper: 3750,
      pack: [{ id: "basic-poison", kind: "poison", count: 2 }],
      coated: { shortsword: { poisonId: "basic-poison", hitsLeft: 1, expiresAtOrder: 10 } },
    }
    store.state!.adventure.partyPack = {
      copper: 1200,
      gear: [{ id: "thieves-tools", kind: "equipment" }],
      items: [{ id: "ring-of-protection" }],
    }
    store.save()

    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo", replace: true, continues: true })
    const nextThalbern = store.current().characters.find((c) => c.id === THALBERN)!
    assert.equal(nextThalbern.sheet?.copper, 3750)
    assert.deepEqual(nextThalbern.sheet?.pack, [{ id: "basic-poison", kind: "poison", count: 2 }])
    assert.equal(nextThalbern.sheet?.coated, undefined)
    assert.deepEqual(store.state!.adventure.partyPack, {
      copper: 1200,
      gear: [{ id: "thieves-tools", kind: "equipment" }],
      items: [{ id: "ring-of-protection" }],
    })
  })
})

// A roster hero the Road and Welcome to Kordavos both accept, with a wizard's rules sheet.
async function hero(store: LocalStore) {
  store.putHero({
    id: "hero-sera-vale",
    sheet: packs["welcome-to-kordavos"].artifacts.characterSheets.premadeCharacters["cassia-verane"].sheet.sheet,
    name: "Sera Vale",
    race: "Elf",
    archetype: "Wizard",
    gender: "Female",
    image: "",
    appearance: "A tall elf in a grey cloak.",
    personality: "Curious.",
    background: "A scholar from the coast.",
    motivation: "Old lore.",
    behavior: "Asks questions.",
    healthPercent: 100,
    type: "pc" as const,
    attributes: { strength: 9, dexterity: 13, constitution: 11, intelligence: 16, wisdom: 12, charisma: 11 },
    equipment: [{ name: "Staff", description: "Ash." }],
    skills: ["Arcana"],
    spells: [],
    specialAbilities: [],
    effects: [],
    figure: "elf-b",
  })
  return store.heroes()[0].id
}

test("Warehouse 14 has the crate however the heroes left it, and men at its door", () => {
  const { encounters } = packs["welcome-to-kordavos"].artifacts
  const [reinhard, silas] = ["npcs-1749163978757", "npcs-1749181492795"]
  const morning = (flags: Record<string, unknown>, dead: string[] = []) =>
    applyWorldEffects({ flags, deadNpcs: Object.fromEntries(dead.map((id) => [id, { atEncounterId: "battle-on-the-boat", round: 3 }])) } as never, encounters["morning-at-the-dragonbone"].onEnter)
  const notes = (world: ReturnType<typeof morning>, id: string) => activeVariants(world, encounters[id].variants).gmNotes.join("\n")
  const left = { "crate.reachedKordavos": false, "cargo.outcome": "held-boat" }
  for (const [custody, docks, shed] of [["left-at-pier", /a day late/, /still sealed/], ["hidden-sunk", /river water ran out/, /River weed/], ["hidden-ashore", /pine needles/, /one skid is split/]] as const) {
    const world = morning({ ...left, "crate.custody": custody })
    assert.equal(world.flags["crate.late"], true, custody)
    assert.match(notes(world, "arrival-at-the-docks"), docks)
    assert.match(notes(world, "mystery-cargo"), shed)
    assert.match(notes(world, "thaddeus-blackthorns-private-chambers"), /Fetched from the pier, a day late/)
    for (const id of ["arrival-at-the-docks", "mystery-cargo", "thaddeus-blackthorns-private-chambers"]) assert.doesNotMatch(notes(world, id), /Crate Lost Upriver/)
  }
  // Delivered on time, or lost for good in a game finished before, it is as it was.
  for (const [flags, arrived] of [[{ "crate.reachedKordavos": true, "crate.custody": "blackthorn-tug" }, true], [{ ...left, "crate.custody": "taken-upriver" }, false], [left, false], [{}, undefined]] as const) {
    const world = morning(flags)
    assert.deepEqual([world.flags["crate.reachedKordavos"], world.flags["crate.late"]], [arrived, undefined])
    assert.equal(/Crate Lost Upriver/.test(notes(world, "mystery-cargo")), arrived === false)
  }
  // Whoever lived stands at the door with Alaric, and the house hires thugs if neither did.
  const custody = { ...left, "crate.custody": "left-at-pier" }
  const hired = (dead: string[]) => !activeVariants(morning(custody, dead), encounters["mystery-cargo"].variants).skipNpcs.has("warehouse-thug")
  assert.deepEqual([hired([]), hired([silas]), hired([reinhard]), hired([silas, reinhard])], [false, false, false, true])
  const both = morning(custody, [silas, reinhard])
  assert.match(activeVariants(both, encounters["mystery-cargo"].variants).intro.join("\n"), /three hired blades/)
  assert.doesNotMatch(notes(both, "mystery-cargo"), /Old enemies|guard it with Alaric/)
  // An unpaid seal came home with Silas, or not at all.
  assert.match(notes(morning(custody), "thaddeus-blackthorns-private-chambers"), /returned to Blackthorn vault/)
  assert.match(notes(morning(custody, [silas]), "thaddeus-blackthorns-private-chambers"), /Silas failed to return/)
})
