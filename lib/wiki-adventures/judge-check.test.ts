import assert from "node:assert/strict"
import test from "node:test"
import { compileAdventureSourceTree } from "./compiler"
import type { SourceFile } from "./types"

const file = (path: string, content: string): SourceFile => ({ path, content, hash: `h-${path}` })
const sheet = (id: string, name: string) =>
  file(`npcs/${id}.json`, JSON.stringify({ id, type: "npc", name, image: "", archetype: "Fighter", race: "Human", gender: "Male", appearance: "A buyer.", statBlock: "scout" }))

const encounter = (id: string, front: string, body: string) => file(`encounters/${id}.md`, `---\nid: ${id}\ntype: encounter\ntitle: ${id}\nsettingId: realm-of-myr\nadventureId: test-judge\nmode: exploration\n${front}---\n${body}`)
const QUESTION = `    - id: verdict
      ask: "What has Lyra told the buyer the crate is?"
      from: "Lyra tells the buyer whether the crate is magical or a fake."
      choices: { magic: "She has said it is magical.", fake: "She has said it is a fake." }
`
const RULES = `  - to: fight
    takenWhen: { any: [{ attacked: [silas] }, { all: [{ flag: stolen }, { judged: { id: verdict, equals: magic } }] }] }
  - to: deal
    takenWhen: { judged: { id: verdict, equals: magic } }
  - to: leave
    takenWhen: { judged: { id: verdict, equals: fake } }
`
const BODY = `## Intro
A pier.

## GM Notes
Lyra tells the buyer whether
the crate is magical or a fake.

## Transitions
- To [[encounter:deal]] when Lyra says the crate is magical.
- To [[encounter:leave]] when she says it is a fake.
- To [[encounter:fight]] when a fight starts.
`
function compile({ judge = `judge:\n  questions:\n${QUESTION}`, rules = RULES, extra = "", body = BODY, goesOn = "", rescue = "" } = {}) {
  const artifacts = compileAdventureSourceTree(
    [
      file("adventure.md", `---\nid: test-judge\ntype: adventure\ntitle: Test\nsettingId: realm-of-myr\nstartEncounter: pier\n${rescue ? `rescue:\n  encounter: ${rescue}\n` : ""}worldFlags:\n  stolen: { type: boolean }\n---\n`),
      encounter("pier", `npcs:\n  - id: silas\n${extra}transitionRules:\n${rules}${judge}`, body),
      ...["deal", "leave", "fight", ...(rescue ? [rescue] : [])].map((id) => encounter(id, "", id === goesOn ? "## Intro\nOn.\n\n## Transitions\n- To [[encounter:fight]] when a fight starts.\n" : "## Intro\nOn.\n")),
      sheet("silas", "Silas"),
    ],
    { mode: "publish", contentVersion: "1" }
  )
  const findings = artifacts.validationReport.findings.filter((found) => found.code.startsWith("judge.") || found.code === "worldState.invalid")
  return { judge: artifacts.encounters.pier.judge, found: findings.map((found) => `${found.severity}: ${found.message}`) }
}
const only = (found: string[], pattern: RegExp) => {
  assert.equal(found.length, 1, found.join("\n"))
  assert.match(found[0], pattern)
}

test("a judged encounter compiles its questions, and its ways out in the order its rules give them", () => {
  const { judge, found } = compile()
  assert.deepEqual(found, [])
  assert.deepEqual(judge?.ways.map((way) => way.to), ["fight", "deal", "leave"], "the rules' order, not the prose's")
  assert.equal(judge?.questions[0].choices?.fake, "She has said it is a fake.")
})

test("an encounter without one compiles without one", () => {
  assert.deepEqual(compile({ judge: "", rules: "  - to: deal\n    requires: { notFlag: stolen }\n" }), { judge: undefined, found: [] })
  only(compile({ judge: "", rules: "  - to: deal\n    takenWhen: { flag: stolen }\n" }).found, /error: .*read only beside a judge block/)
})

test("a way out nothing takes, or one the prose does not have, is found", () => {
  only(compile({ rules: RULES.replace(/ {2}- to: leave[\s\S]*/, "  - to: leave\n"), judge: `judge:\n  questions:\n${QUESTION}` }).found.filter((each) => each.startsWith("error")), /Nothing takes the way to "leave"/)
  only(compile({ rules: `${RULES}  - to: moon\n    takenWhen: { flag: stolen }\n` }).found, /leads to "moon", which the Transitions do not name/)
})

test("a question, an answer, a name or a flag that does not exist is found", () => {
  const swap = (from: string, to: string) => compile({ rules: RULES.replace(from, to) }).found.filter((each) => each.startsWith("error"))
  only(swap("id: verdict, equals: fake", "id: verdikt, equals: fake"), /reads the answer to "verdikt", which the judge is not asked/)
  only(swap("equals: fake", "equals: phony"), /waits for "phony", which is no answer to "verdict". Its answers: magic, fake/)
  only(swap("attacked: [silas]", "attacked: [silus]"), /names "silus", who is neither/)
  only(swap("attacked: [silas]", "has: { id: silas, condition: smitten }"), /the condition "smitten"/)
  only(swap("flag: stolen", "flag: stollen"), /undeclared world flag "stollen"/)
  only(swap("attacked: [silas]", "lookedAt: silas").filter((each) => /not a condition/.test(each)), /transitionRules\(fight\)\.takenWhen is not a condition the game knows/)
})

test("a question nothing reads, and one whose sentence is gone, are found", () => {
  const spare = `    - id: spare\n      ask: "Is it raining?"\n      from: "A pier."\n`
  only(compile({ judge: `judge:\n  questions:\n${QUESTION}${spare}` }).found, /error: Nothing reads the answer to "spare"/)
  only(compile({ body: BODY.replace("whether", "if") }).found, /warning: .*came from a sentence the encounter no longer has/)
})

test("a question asked of each hero names the hero, and no other does", () => {
  const asked = (from: string, to: string) => compile({ judge: `judge:\n  questions:\n${QUESTION.replace(from, to)}` }).found
  const ask = QUESTION.match(/ask: "([^"]*)"/)![1]!
  only(asked(ask, "What has {hero} said?"), /names \{hero\} if it is asked of each hero/)
  only(asked("      ask:", "      eachHero: true\n      ask:"), /names \{hero\} if it is asked of each hero/)
  assert.deepEqual(asked(`      ask: "${ask}"`, `      eachHero: true\n      ask: "What has {hero} said?"`), [])
})

test("a scene with stowaways asks when each has left the boat, yes or no", () => {
  const STOWED = `stowaways: { flag: stolen, opens: "{hero} waits.", ashore: bank }\n`
  const rider = (more = "") => `judge:\n  questions:\n${QUESTION}    - id: off\n      ask: "Has {hero} left the boat?"\n      from: "A pier."\n      eachRider: true\n${more}`
  assert.deepEqual(compile({ extra: STOWED, judge: rider(), rules: RULES }).found, [])
  only(compile({ extra: STOWED }).found, /Nothing tells when a stowaway has left the boat/)
  only(compile({ judge: rider() }).found, /is asked of each stowaway/)
  only(compile({ extra: STOWED, judge: rider(`      choices: { swam: "Swam.", jumped: "Jumped." }\n`) }).found, /yes or no/)
  only(compile({ extra: STOWED.replace("stolen", "stollen"), judge: rider() }).found, /stowaways sets undeclared world flag "stollen"/)
})

test("a death goes by two yes or no questions of each hero, a warning and what came after it, that nothing else reads", () => {
  const each = (id: string, more = "") => `    - id: ${id}\n      ask: "Is {hero} ${id}?"\n      from: "A pier."\n      eachHero: true\n${more}`
  const deadly = (death: string, questions = each("warned") + each("goesOn"), more = "") => compile({ judge: `judge:\n  questions:\n${QUESTION}${questions}${more}  deaths:\n    - ${death}\n` }).found
  const DEATH = `{ warned: warned, goesOn: goesOn, told: "{hero} falls.", heard: "{hero} is gone." }`
  assert.deepEqual(deadly(DEATH), [])
  only(deadly(DEATH.replace("goesOn: goesOn", "goesOn: goneOn"), each("warned")), /goes by "goneOn", which is not a yes or no question asked of each hero/)
  only(deadly(DEATH, each("warned") + each("goesOn", `      choices: { far: "Far.", near: "Near." }\n`)).filter((found) => found.startsWith("error")), /goes by "goesOn", which is not a yes or no/)
  only(deadly(DEATH.replace("goesOn: goesOn", "goesOn: warned"), each("warned")), /kills a hero for being warned/)
  only(deadly(DEATH.replace("{hero} is gone", "They are gone")), /judge\.deaths\.0\.heard does not name \{hero\}/)
  only(deadly(DEATH, undefined, `  sets:\n    - when: { judged: warned }\n      setFlags: { stolen: true }\n`), /"warned" is asked about a death in judge\.deaths\.0, so nothing else may read its answer/)
})

test("an NPC's search waits on what the game records, and on no judge", () => {
  const searching = (when: string) => compile({ extra: `    searches: { when: ${when}, never: { hiddenAboard: heroes } }\n` }).found
  assert.deepEqual(searching("{ all: [{ adriftFor: 2 }, { hiddenAboard: heroes }, { notFlag: stolen }] }"), [])
  only(searching("{ judged: { id: verdict, equals: fake } }"), /waits on the judge, who is not asked before an NPC's turn/)
  only(searching("{ flag: stollen }"), /npc\(silas\)\.searches checks undeclared world flag "stollen"/)
  only(searching("{ aboard: silus }"), /names "silus", who is neither/)
})

test("whom an NPC means to put overboard is someone here, and it waits on no judge", () => {
  const throwing = (who: string, when: string) => compile({ extra: `    throwsOverboard: { who: ${who}, when: ${when} }\n` }).found
  assert.deepEqual(throwing("silas", "{ aboard: silas }"), [])
  only(throwing("silus", "{ aboard: silas }"), /npc\(silas\)\.throwsOverboard names "silus", who is neither/)
  only(throwing("silas", "{ judged: { id: verdict, equals: fake } }"), /waits on the judge, who is not asked before an NPC's turn/)
  only(throwing("silas", "{ flag: stollen }"), /npc\(silas\)\.throwsOverboard checks undeclared world flag "stollen"/)
})

test("an NPC who cuts the boat loose needs a judged scene and a boat that drifts, and waits on no judge", () => {
  const cutting = (when: string, over = {}) => compile({ extra: `    castsOff: { at: bow, when: ${when}, stands: "He crouches.", cuts: "He cuts it." }\n`, ...over }).found
  only(cutting("{ aboard: silas }"), /npc\(silas\)\.castsOff needs a judge block, and a drift rule/)
  assert.ok(cutting("{ flag: stollen }").some((each) => /npc\(silas\)\.castsOff checks undeclared world flag "stollen"/.test(each)))
  assert.ok(cutting("{ judged: { id: verdict, equals: fake } }").some((each) => /waits on the judge, who is not asked before an NPC's turn/.test(each)))
})

test("a way offered to a player has words for every choice, on a question a hero's word settles", () => {
  const offered = (offer: string, marks = "      eachHero: true\n      byWord: true\n") =>
    compile({ judge: `judge:\n  questions:\n${QUESTION.replace(/      ask: "[^"]*"/, `${marks}      ask: "What has {hero} said?"`)}      offer: ${offer}\n` }).found
  assert.deepEqual(offered(`{ magic: "call it magical", fake: "call it a fake" }`), [])
  only(offered(`{ magic: "call it magical" }`), /offers no words for "fake"/)
  only(offered(`{ magic: "call it magical", fake: "call it a fake", sold: "sell it" }`), /offers "sold", which is no answer/)
  only(offered(`{ magic: "call it magical", fake: "call it a fake" }`, "      eachHero: true\n"), /byWord/)
})

test("most heroes may settle only where the story ends, by a way offered to them", () => {
  const settled = (marks: string, over = {}) =>
    compile({ judge: `judge:\n  questions:\n${QUESTION.replace(/      ask: "[^"]*"/, `      mostDecide: true\n${marks}`)}`, ...over }).found
  const asked = `      eachHero: true\n      byWord: true\n      offer: { magic: "call it magical", fake: "call it a fake" }\n      ask: "What has {hero} said?"`
  assert.deepEqual(settled(asked), [])
  only(settled(`      eachHero: true\n      byWord: true\n      ask: "What has {hero} said?"`), /mostDecide/)
  only(settled(asked, { goesOn: "leave" }), /"leave", where the story goes on/)
  only(settled(`      stays: { sold: leave }\n${asked}`), /stays for "sold"/)
  only(settled(`      stays: { magic: nowhere }\n${asked}`), /ends "magic" at "nowhere", which is no ending/)
})

test("a flag walks only NPCs of the encounter", () => {
  const walks = (who: string) => compile({ judge: `judge:\n  questions:\n${QUESTION}  sets:\n    - when: { judged: { id: verdict, equals: fake } }\n      setFlags: { stolen: true }\n      moves: [{ who: ${who}, to: pier }]\n` }).found
  assert.deepEqual(walks("silas"), [])
  only(walks("silus"), /judge\.sets\.0 moves "silus", who is no NPC/)
})

test("a flag the scene sets for itself is checked as any other", () => {
  const sets = (flag: string, value = "true") => compile({ judge: `judge:\n  questions:\n${QUESTION}  sets:\n    - when: { judged: { id: verdict, equals: fake } }\n      setFlags: { ${flag}: ${value} }\n` })
  assert.deepEqual(sets("stolen").found, [])
  only(sets("stole").found, /judge\.sets\.0 references undeclared world flag "stole"/)
  only(sets("stolen", "4").found, /sets flag "stolen" to invalid value 4/)
})

test("a flag reopens only an answer the judge gives", () => {
  const sets = (reopens: string) => compile({ judge: `judge:\n  questions:\n${QUESTION}  sets:\n    - when: { judged: { id: verdict, equals: fake } }\n      setFlags: { stolen: true }\n      reopens: ${reopens}\n` }).found
  assert.deepEqual(sets("{ id: verdict, equals: magic }"), [])
  only(sets("{ id: verdict, equals: sold }"), /judge\.sets\.0 reopens "sold" of "verdict", which is no answer/)
  only(sets("{ id: price, equals: magic }"), /reopens "magic" of "price"/)
})

test("a block with a slip in it is a finding, not a crash", () => {
  const { judge, found } = compile({ judge: `judge:\n  questions:\n    - id: verdict\n      ask: "What?"\n` })
  assert.equal(judge, undefined)
  only(found, /error: judge\.questions\.0\.from/)
})

test("a judged encounter leaves nothing to the GM's own call", () => {
  only(compile({ rules: RULES.replace("  - to: leave\n", "  - to: leave\n    gmCall: true\n") }).found, /is the GM's call/)
})

test("the adventure's rescue transition needs no takenWhen, and refuses one", () => {
  const withRescue = `${BODY}- To [[encounter:saved]] when a hero falls to 0 hit points.\n`
  assert.deepEqual(compile({ body: withRescue, rescue: "saved" }).found, [])
  only(
    compile({ body: withRescue, rescue: "saved", rules: `${RULES}  - to: saved\n    takenWhen: { out: silas }\n` }).found,
    /"saved" is the adventure's rescue encounter/
  )
})

test("bloodied checks a known character", () => {
  assert.deepEqual(compile({ rules: RULES.replace("attacked: [silas]", "bloodied: silas") }).found, [])
  only(compile({ rules: RULES.replace("attacked: [silas]", "bloodied: silus") }).found, /names "silus", who is neither/)
})
