import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createAdventureRollResultService } from "../../src/services/adventure-roll-result-service"
import { buildNpcActionContext, buildNpcActionPrompt, unansweredNote } from "../../src/services/npc-turn-generation-service"
import { npcSceneSoFar, saidBefore } from "../../src/services/npc-turn-service"
import type { Sheet } from "../../src/sheet/sheet"
import type { StoryBeat } from "../../src/story/beats"
import { withoutSaidAgain } from "../../src/story/clean"
import type { KnownFact } from "../../src/story/knowledge"
import { npcStory, storyNames, storyText } from "../../src/story/render"
import { heroReplay, npcReplay, placesOf } from "../../src/story/replay"
import type { Turn, TurnCharacter } from "../../src/types/adventure"

const someone = (type: "pc" | "npc", id: string, name: string, extra: object = {}) =>
  ({ id, name, type, initiative: 10, hitPoints: 20, healthPercent: 100, hasReplied: false, isComplete: false, ...extra }) as TurnCharacter
const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet
const lyra = someone("pc", "lyra", "Lyra")
const thalbern = someone("pc", "thalbern", "Thalbern", { controlledBy: "ai" })
const astrid = someone("npc", "astrid", "Astrid", { side: "none" })
const cast = [lyra, thalbern, astrid]

const line = (speaker: string, to: string | undefined, text: string, extra: object = {}): StoryBeat =>
  ({ kind: "line", by: { step: speaker === "astrid" ? "npc" : "reply", character: speaker }, speaker, ...(to ? { to } : {}), text, ...extra }) as StoryBeat
const deed = (actor: string, target: string, text: string, extra: object = {}): StoryBeat => ({ kind: "action", by: { step: "reply", character: actor }, actor, target, text, ...extra }) as StoryBeat

const artifacts = {
  encounters: { quay: { locationId: "the-quay" }, "quay-later": { locationId: "the-quay" }, mansion: { locationId: "the-mansion" }, catacombs: { locationId: "the-catacombs" } },
  entities: { locations: { "the-quay": { title: "The Quay" }, "the-mansion": { title: "The Mansion" }, "the-catacombs": { title: "The Catacombs" } } },
}
const placeOf = placesOf(artifacts)
const round = (order: number, encounterId: string, story: StoryBeat[], characters = cast) => ({ _id: `t${order}`, order, encounterId, title: encounterId, story, characters })
const now = round(9, "catacombs", [])
const remembers = (turns: ReturnType<typeof round>[], characters = cast) => npcReplay(astrid, characters, { turns, turn: now, placeOf })

describe("what an NPC remembers of earlier scenes", () => {
  it("shows what passed between them, by place and oldest first, and nothing from this scene", () => {
    const note = remembers([
      round(3, "mansion", [line("lyra", "astrid", "A fine hall.")]),
      round(1, "quay", [line("astrid", "lyra", "Keep the page for now."), line("lyra", "thalbern", "Do you trust her?")]),
      round(2, "quay-later", [deed("lyra", "astrid", "Lyra hands Astrid the manifest.")]),
      round(8, "catacombs", [line("astrid", "lyra", "Mind the stair.")]),
    ])
    assert.match(note, /The Quay:\nAstrid to Lyra: "Keep the page for now\."\nLyra hands Astrid the manifest\.\n\nThe Mansion:\nLyra to Astrid: "A fine hall\."$/)
    assert.doesNotMatch(note, /Do you trust her|Mind the stair|\.\.\./)
  })

  it("is nothing when they have not met, and when the one they met is not here or hides", () => {
    const met = [round(1, "quay", [line("astrid", "lyra", "Keep the page for now.")])]
    assert.equal(remembers([round(1, "quay", [line("lyra", "thalbern", "Quiet here.")])]), "")
    assert.equal(remembers(met, [thalbern, astrid]), "")
    assert.equal(remembers(met, [{ ...lyra, conditions: [{ id: "invisible", source: "hide" }] } as TurnCharacter, thalbern, astrid]), "")
  })

  it("keeps how every meeting began and ended, what was said before what was done, and marks what is left out", () => {
    const long = (place: string, order: number) =>
      round(order, place, [
        line("lyra", "astrid", `${place} first.`),
        ...Array.from({ length: 40 }, (_, i) => deed("lyra", "astrid", `${place} deed ${i}.`)),
        line("astrid", "lyra", `${place} promise.`),
        ...Array.from({ length: 40 }, (_, i) => deed("lyra", "astrid", `${place} later deed ${i}.`)),
        deed("lyra", "astrid", `${place} last.`),
      ])
    const note = remembers([long("quay", 1), long("mansion", 2), round(3, "catacombs", []), long("quay-later", 4)].map((t, i) => (i === 2 ? { ...t, encounterId: "mansion" } : t)))
    for (const place of ["quay", "mansion", "quay-later"]) for (const words of ["first", "promise", "last"]) assert.match(note, new RegExp(`${place} ${words}\\.`))
    assert.match(note, /\n\.\.\.\n/)
    assert.equal(note.split("\n").filter((l) => /quay|mansion/.test(l)).length, 48)
  })

  it("never shows a whisper the NPC did not hear, or a theft it did not see", () => {
    const hidden = { ...lyra, conditions: [{ id: "invisible", source: "hide" }] } as TurnCharacter
    const note = remembers([
      round(1, "quay", [line("lyra", "thalbern", "She is lying.", { private: true }), deed("thalbern", "lyra", "Thalbern passes Lyra the seal.", { private: true }), line("astrid", "lyra", "Well met.")]),
      round(2, "quay", [deed("lyra", "astrid", "Lyra lifts the key from Astrid's belt."), line("lyra", "astrid", "Over here.")], [hidden, thalbern, astrid]),
    ])
    assert.match(note, /Well met/)
    assert.match(note, /Over here/)
    assert.doesNotMatch(note, /lying|seal|lifts the key/)
  })

  it("never shows the dice, so a believed lie is not given away", () => {
    const roll = { kind: "roll", by: { step: "roll", character: "lyra" }, character: "lyra", name: "Lyra", check: "Deception", natural: 15, total: 18, dc: 14, success: true } as unknown as StoryBeat
    const note = remembers([round(1, "quay", [line("lyra", "astrid", "The guard sent me."), roll])])
    assert.match(note, /The guard sent me/)
    assert.doesNotMatch(note, /Deception|18|14/)
  })

  it("gives an AI hero what an NPC said to the company in their hearing, and no whisper to another", () => {
    const turns = [round(1, "quay", [line("astrid", "lyra", "Ten gold for the page."), line("astrid", "lyra", "Trust no one, him least.", { private: true }), line("lyra", "thalbern", "Ten is fair.")])]
    const note = heroReplay(thalbern, cast, { turns, turn: now, placeOf })
    assert.match(note, /^WHAT THALBERN KNOWS of earlier scenes/)
    assert.match(note, /Ten gold for the page/)
    assert.doesNotMatch(note, /Trust no one|Ten is fair/)
  })
})

describe("an NPC's prompt", () => {
  const turn = { id: "t9", adventureId: "a1", encounterId: "catacombs", title: "The Catacombs", story: [line("lyra", "astrid", "What did you tell me to do with the page?")], characters: cast, order: 9 } as Turn & { order: number }
  const turns = [round(1, "quay", [line("astrid", "lyra", "Keep the page for now.")])]
  const promptOf = (knowledge: KnownFact[] = [], strangers = false) => {
    const { contextString, npcDetails } = buildNpcActionContext({ turn, npc: astrid, knowledge, strangers, ...npcSceneSoFar(turns, turn, astrid, cast, { placeOf }) })
    return buildNpcActionPrompt({ contextString, npcDetails, npc: astrid, alivePlayerCharacters: [lyra, thalbern], deadPlayerCharacters: [], scene: { cast: [], places: [] } })
  }

  it("holds what it said in an earlier scene, and the rule to speak of it as past", () => {
    const prompt = promptOf()
    assert.match(prompt, /The Quay:\nAstrid to Lyra: "Keep the page for now\."/)
    assert.match(prompt, /When a player is wrong about what this NPC did, said, asked or promised, it says so plainly/)
  })

  it("marks a hero's name it has not heard, though the replay is written with it", () => {
    assert.match(promptOf([], true), /NAMES ASTRID HAS NOT HEARD: [^\n]*Lyra/)
  })

  it("reads its newest 40 facts", () => {
    const prompt = promptOf(Array.from({ length: 45 }, (_, i) => ({ id: `fact-${i}`, text: `Fact ${i}.`, knownBy: ["astrid"] })))
    assert.match(prompt, /- Fact 5\./)
    assert.doesNotMatch(prompt, /- Fact 4\./)
  })

  it("gives no line again that it said in an earlier scene, but may give a short answer twice", () => {
    const earlier = [round(1, "quay", [line("astrid", "lyra", "Keep the page for now."), line("astrid", "lyra", "Not yet.")])]
    const said = [line("astrid", "lyra", "Keep the page for now."), line("astrid", "lyra", "Not yet.")]
    assert.deepEqual(
      withoutSaidAgain(said, saidBefore(earlier, now)).map((b) => b.kind === "line" && b.text),
      ["Not yet."]
    )
    const thisScene = [round(8, "catacombs", [line("astrid", "lyra", "Not yet.")])]
    assert.deepEqual(withoutSaidAgain([said[1]], saidBefore(thisScene, now)), [])
  })
})

describe("a roll that talks to an NPC", () => {
  const promptOf = async (skill: "persuasion" | "perception", to?: string) => {
    let asked = ""
    const ports = {
      llm: {
        generateObject: async ({ prompt }: { prompt: string }) => {
          asked = prompt
          return { object: { beats: [] } }
        },
      },
      content: { floor: async () => undefined },
      sleep: async () => {},
    } as unknown as GmPorts
    const character = { ...lyra, sheet, hasReplied: true, rollRequired: { check: { kind: "skill", skill }, rollType: skill, difficulty: 10, modifier: 0, mode: "normal" } } as unknown as TurnCharacter & { rollRequired: never }
    await createAdventureRollResultService(ports).resolvePlayerRollNarrativeAndCharacters({
      turn: { _id: "turn", encounterId: "catacombs", title: "The Catacombs", story: [line("lyra", to, "You owe me an answer.")], characters: [character, thalbern, astrid], adventureId: "a1" },
      character,
      characterId: "lyra",
      dice: [15],
      encounterInstructions: "",
      replayFor: (npc) => `WHAT ${npc.name} REMEMBERS`,
    })
    return asked
  }

  it("is told with what that NPC remembers, since they may answer in it", async () => {
    assert.match(await promptOf("persuasion", "astrid"), /WHAT Astrid REMEMBERS/)
  })

  it("is told without it when the words are to no NPC, or when no NPC speaks in the outcome", async () => {
    assert.doesNotMatch(await promptOf("persuasion"), /REMEMBERS/)
    assert.doesNotMatch(await promptOf("persuasion", "thalbern"), /REMEMBERS/)
    assert.doesNotMatch(await promptOf("perception", "astrid"), /REMEMBERS/)
  })
})

describe("how a hero's words went, as the NPC they were said to reads it", () => {
  const rolled = (check: string, success: boolean, by: object = { step: "roll", character: "lyra" }) =>
    ({ kind: "roll", by, character: "lyra", name: "Lyra", check, natural: 12, total: 18, dc: 14, success }) as unknown as StoryBeat
  const move = { kind: "move", by: { step: "reply", character: "lyra" }, character: "lyra", to: { x: 0, y: 0 } } as unknown as StoryBeat
  const names = storyNames(cast)
  const read = (...story: StoryBeat[]) => storyText(npcStory(story, "astrid", names), names)

  it("says who believed it, and never that it was a lie", () => {
    const lie = line("lyra", "astrid", "The guard sent me.")
    assert.match(read(lie, move, rolled("Deception", true)), /\[Astrid believes what Lyra says\.\]/)
    assert.match(read(lie, rolled("Deception", false)), /\[Astrid does not believe what Lyra says\.\]/)
    assert.match(read(lie, rolled("Persuasion — The Ley-Line Seal", true)), /\[Astrid is won over by what Lyra says\.\]/)
    assert.match(read(lie, rolled("Intimidation", false)), /\[Astrid is not cowed by Lyra\.\]/)
    assert.doesNotMatch(read(lie, rolled("Deception", true)), /Deception|18|14|success/)
  })

  it("takes the listener from the hero's own words, not from another's", () => {
    assert.match(read(line("thalbern", "astrid", "Well met."), line("lyra", undefined, "We are guests."), rolled("Deception", true)), /\[Whoever heard it believes what Lyra says\.\]/)
  })

  it("leaves every other roll as it was", () => {
    assert.match(read(rolled("Athletics", true)), /\[Lyra rolls Athletics: 18 against DC 14, success\]/)
    assert.match(read(rolled("Intimidation", true, { step: "npc", character: "astrid" })), /rolls Intimidation/)
  })

  it("reaches the NPC's prompt, this round's and the one before", () => {
    const lie = [line("lyra", "astrid", "The guard sent me."), rolled("Deception", true)]
    const turn = { id: "t9", adventureId: "a1", encounterId: "catacombs", title: "The Catacombs", story: lie, characters: cast, order: 9 } as Turn & { order: number }
    const { contextString } = buildNpcActionContext({ turn, npc: astrid, ...npcSceneSoFar([round(8, "catacombs", lie)], turn, astrid, cast) })
    assert.equal(contextString.split("[Astrid believes what Lyra says.]").length, 3)
    assert.doesNotMatch(contextString, /Deception/)
  })
})

describe("what heroes said to an NPC that has had no word back", () => {
  const rolled = (character: string, success: boolean) =>
    ({ kind: "roll", by: { step: "roll", character }, character, name: character === "lyra" ? "Lyra" : "Thalbern", check: "Deception", natural: 12, total: 18, dc: 14, success }) as unknown as StoryBeat
  const ask = line("lyra", "astrid", "Shield first?")
  const note = (story: StoryBeat[], npc = astrid, characters = cast, answering?: string) => unansweredNote({ story, characters }, npc, answering)

  it("quotes it, with how the roll made with it went, and nothing else of the round", () => {
    const said = note([line("lyra", "thalbern", "Stay close."), ask, rolled("lyra", true), rolled("thalbern", false), deed("thalbern", "astrid", "Thalbern bows to Astrid.")])
    assert.match(said, /^SAID TO ASTRID THIS ROUND, AND NOT ANSWERED YET:\nLyra to Astrid: "Shield first\?"\n+\[Astrid believes what Lyra says\.\]\nAstrid's first line/)
    assert.doesNotMatch(said, /Stay close|Thalbern|Deception/)
  })

  it("is gone once the NPC has answered that hero, and stays while it has answered only another", () => {
    assert.equal(note([ask, line("astrid", "lyra", "Yours.")]), "")
    assert.equal(note([ask, line("astrid", undefined, "Shields first, all of you.")]), "")
    assert.equal(note([ask, line("astrid", "thalbern", "Shields first.", { alsoTo: ["lyra"] })]), "")
    assert.match(note([ask, line("astrid", "thalbern", "Hush.")]), /Shield first\?/)
    assert.match(note([ask, line("astrid", "lyra", "Yours."), line("lyra", "astrid", "And Thalbern?")]), /And Thalbern\?/)
    assert.doesNotMatch(note([ask, line("astrid", "lyra", "Yours."), line("lyra", "astrid", "And Thalbern?")]), /Shield first/)
  })

  it("counts words said to the NPC beside another, and not a whisper it did not hear", () => {
    assert.match(note([line("lyra", "thalbern", "Both of you, wait.", { alsoTo: ["astrid"] })]), /Both of you, wait\./)
    assert.equal(note([line("lyra", "thalbern", "She is lying.", { private: true })]), "")
  })

  it("is settled once either of two it was said to has answered", () => {
    const eamon = someone("npc", "eamon", "Eamon")
    const both = line("lyra", "eamon", "Whose crate is it?", { alsoTo: ["astrid"] })
    const four = [...cast, eamon]
    assert.match(note([both], astrid, four), /Whose crate is it\?/)
    assert.equal(note([both, line("eamon", "lyra", "I was never told.")], astrid, four), "")
    assert.match(note([both, line("eamon", "thalbern", "Sit down.")], astrid, four), /Whose crate is it\?/)
  })

  it("has what a hero claims held against earlier scenes, where the prompt shows some", () => {
    const turn = { id: "t9", adventureId: "a1", encounterId: "catacombs", title: "The Catacombs", story: [ask], characters: cast, order: 9 } as Turn & { order: number }
    const { unanswered } = buildNpcActionContext({ turn, npc: astrid, ...npcSceneSoFar([round(1, "quay", [line("astrid", "lyra", "Keep the page for now.")])], turn, astrid, cast, { placeOf }) })
    assert.match(unanswered, /said, asked for or promised before, find it under what Astrid knows of earlier scenes/)
    assert.doesNotMatch(buildNpcActionContext({ turn, npc: astrid }).unanswered, /earlier scenes/)
  })

  it("gives way to a goal, a behavior or notes that have the NPC ignore someone", () => {
    assert.match(note([ask]), /comes before all this: where its goal, NPC Behavior or the Encounter Instructions have Astrid ignore someone, keep silent or not answer them/)
  })

  it("lets a deed answer in a fight", () => {
    assert.match(unansweredNote({ story: [ask], characters: cast, mode: "combat" }, astrid), /answers this in the fight, with what it does or with its first line/)
  })

  it("keeps to the one hero a turn answers", () => {
    const both = [ask, line("thalbern", "astrid", "Bow or blade?")]
    assert.match(note(both), /Shield first\?[\s\S]*Bow or blade\?/)
    assert.doesNotMatch(note(both, astrid, cast, "thalbern"), /Shield first/)
  })

  it("asks nothing of an NPC that never speaks here, nor for a hero who is down or hides", () => {
    assert.equal(note([ask], { ...astrid, silent: true } as TurnCharacter), "")
    assert.equal(note([ask], astrid, [{ ...lyra, hitPoints: 0, healthPercent: 0 } as TurnCharacter, astrid]), "")
    assert.equal(note([ask], astrid, [{ ...lyra, conditions: [{ id: "invisible", source: "hide" }] } as TurnCharacter, astrid]), "")
  })

  it("sits beside the NPC's task, and is left out of a turn with nothing to answer", () => {
    const promptOf = (story: StoryBeat[]) => {
      const turn = { id: "t9", adventureId: "a1", encounterId: "catacombs", title: "The Catacombs", story, characters: cast, order: 9 } as Turn
      return buildNpcActionPrompt({ ...buildNpcActionContext({ turn, npc: astrid }), npc: astrid, scene: { cast: [] } })
    }
    assert.match(promptOf([ask]), /exclusively about \*\*Astrid\*\*\.\n\nSAID TO ASTRID[\s\S]*STYLE AND FORMAT RULES/)
    assert.doesNotMatch(promptOf([line("lyra", "thalbern", "Stay close.")]), /NOT ANSWERED YET/)
  })
})
