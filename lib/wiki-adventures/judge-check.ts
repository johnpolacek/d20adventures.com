import { answersOf, judgeBlockSchema, NOT_YET, type RuntimeJudge, type SceneCondition, sceneConditionRefs, sceneConditionSchema, YES } from "@d20/gm-core/story/judged"
import { conditionIds } from "@d20/srd"
import type { ParsedMarkdownFile, RuntimeEncounter, ValidationFinding } from "./types"

// A judged encounter's frontmatter (plans/judged-encounters.md): its `judge` block and each `transitionRules` entry's
// `takenWhen`. Read here rather than in the frontmatter's own schema, so a slip is a finding that names it.

// Past this many, a scene asks about more than decides it.
const MANY_QUESTIONS = 6

const report = (findings: ValidationFinding[], file: { path: string }, id: string, message: string, more: Partial<ValidationFinding> = {}) =>
  findings.push({ code: "judge.invalid", severity: "error", sourcePath: file.path, sourceId: id, sourceType: "encounter", message, aiFixable: true, ...more })

/** An encounter's judge block with its ways out, in the order `transitionRules` lists them. None where it has no block. */
export function compileJudge(
  file: ParsedMarkdownFile,
  source: { id: string; judge?: unknown; transitionRules?: readonly { to: string; takenWhen?: unknown }[] },
  findings: ValidationFinding[]
): RuntimeJudge | undefined {
  const rules = (source.transitionRules ?? []).filter((rule) => rule.takenWhen !== undefined)
  if (source.judge === undefined) {
    for (const rule of rules) report(findings, file, source.id, `transitionRules(${rule.to}).takenWhen is read only beside a judge block. Add one, or drop it.`)
    return undefined
  }
  const block = judgeBlockSchema.safeParse(source.judge)
  if (!block.success) {
    for (const issue of block.error.issues) report(findings, file, source.id, `judge.${issue.path.join(".") || "block"}: ${issue.message}.`)
    return undefined
  }
  const ways = rules.flatMap((rule) => {
    const when = sceneConditionSchema.safeParse(rule.takenWhen)
    if (when.success) return [{ to: rule.to, when: when.data }]
    report(findings, file, source.id, `transitionRules(${rule.to}).takenWhen is not a condition the game knows: ${JSON.stringify(rule.takenWhen)}.`)
    return []
  })
  return { ...block.data, ways }
}

const squeezed = (text: string) => text.replace(/\s+/g, " ").trim()

/** Each condition an NPC's own turns wait on in an encounter, with what to call it in a finding. */
export const npcConditions = ({ id, searches, throwsOverboard, castsOff }: RuntimeEncounter["npcRefs"][number]): [label: string, condition: SceneCondition][] => [
  ...Object.values(searches ?? {}).map((condition): [string, SceneCondition] => [`npc(${id}).searches`, condition]),
  ...(throwsOverboard ? [[`npc(${id}).throwsOverboard`, throwsOverboard.when] as [string, SceneCondition]] : []),
  ...(castsOff ? [[`npc(${id}).castsOff`, castsOff.when] as [string, SceneCondition]] : []),
]

/** Every slip in a judged encounter that would leave it asking for nothing, waiting for ever, or reading a wrong name. */
export function checkJudge(
  encounter: RuntimeEncounter,
  file: ParsedMarkdownFile,
  known: { characters: ReadonlySet<string>; gmCall: readonly string[]; goesOn: ReadonlySet<string>; rescueId?: string },
  findings: ValidationFinding[]
) {
  const wrong = (message: string, more?: Partial<ValidationFinding>) => report(findings, file, encounter.id, message, more)
  const { judge } = encounter
  if (encounter.stowaways && !judge?.questions.some((question) => question.eachRider)) wrong("Nothing tells when a stowaway has left the boat. Ask the judge a question marked eachRider.")
  for (const { id, throwsOverboard } of encounter.npcRefs)
    if (throwsOverboard && !known.characters.has(throwsOverboard.who)) wrong(`npc(${id}).throwsOverboard names "${throwsOverboard.who}", who is neither in this encounter nor one of the adventure's heroes.`)
  // The judged round's end is what sets the flag the boat's drift waits on.
  for (const { id, castsOff } of encounter.npcRefs) if (castsOff && !(judge && encounter.drift)) wrong(`npc(${id}).castsOff needs a judge block, and a drift rule whose flag it sets.`)
  if (!judge) return
  if (encounter.jail) wrong("A watchhouse is not judged yet: the game adds a way out of its own to one.")
  for (const to of known.gmCall) wrong(`The way to "${to}" is the GM's call, which a judged encounter does not have. Give it a takenWhen.`)

  // The adventure's rescue transition is taken by the engine on 0 hit points, never by takenWhen.
  const targets = new Set(encounter.transitions.map((way) => way.toEncounterId).filter((to) => to !== known.rescueId))
  const taken = new Set(judge.ways.map((way) => way.to))
  for (const to of targets) if (!taken.has(to)) wrong(`Nothing takes the way to "${to}". Give its transitionRules entry a takenWhen.`)
  for (const to of taken) {
    if (to === known.rescueId) wrong(`"${to}" is the adventure's rescue encounter, which the engine takes on 0 hit points. Drop its takenWhen.`)
    else if (!targets.has(to)) wrong(`takenWhen leads to "${to}", which the Transitions do not name.`)
  }

  const reads: [label: string, condition: SceneCondition][] = [
    ...judge.ways.map(({ to, when }): [string, SceneCondition] => [`transitionRules(${to}).takenWhen`, when]),
    ...(judge.sets ?? []).map(({ when }, i): [string, SceneCondition] => [`judge.sets.${i}.when`, when]),
  ]
  for (const { id, byGame, choices, eachHero, eachRider } of judge.questions) {
    if (!byGame) continue
    reads.push([`judge.questions(${id}).byGame`, byGame])
    if (choices || eachHero || eachRider) wrong(`The game answers "${id}" by itself, so it must be a yes or no question asked once.`)
    if (sceneConditionRefs(byGame).judged.some((ref) => ref.id === id)) wrong(`judge.questions(${id}).byGame waits on its own answer.`)
  }
  const turns = encounter.npcRefs.flatMap(npcConditions)
  reads.push(...turns)
  const questions = new Map(judge.questions.map((question) => [question.id, question]))
  if (questions.size < judge.questions.length) wrong("Two questions of the judge have one id.")
  for (const [i, { reopens }] of (judge.sets ?? []).entries()) {
    const question = reopens && questions.get(reopens.id)
    if (reopens && (!question || !answersOf(question).includes(reopens.equals))) wrong(`judge.sets.${i} reopens "${reopens.equals}" of "${reopens.id}", which is no answer the judge gives.`)
  }
  const npcs = new Set(encounter.npcRefs.map((ref) => ref.id))
  for (const [i, { moves }] of (judge.sets ?? []).entries()) for (const { who } of moves ?? []) if (!npcs.has(who)) wrong(`judge.sets.${i} moves "${who}", who is no NPC of this encounter.`)
  const asked = new Map<string, Set<string>>()
  for (const [label, condition] of reads) {
    const refs = sceneConditionRefs(condition)
    if (refs.judged.length && turns.some(([turn]) => turn === label)) wrong(`${label} waits on the judge, who is not asked before an NPC's turn.`)
    for (const { id, equals } of refs.judged) {
      const question = questions.get(id)
      if (!question) wrong(`${label} reads the answer to "${id}", which the judge is not asked.`)
      else if (!answersOf(question).includes(equals)) wrong(`${label} waits for "${equals}", which is no answer to "${id}". Its answers: ${answersOf(question).join(", ")}.`)
      asked.set(id, (asked.get(id) ?? new Set()).add(equals))
    }
    for (const id of refs.characters) if (!known.characters.has(id)) wrong(`${label} names "${id}", who is neither in this encounter nor one of the adventure's heroes.`)
    for (const id of refs.conditions) if (!(conditionIds as readonly string[]).includes(id)) wrong(`${label} names the condition "${id}", which the rules do not have.`)
  }

  for (const [i, { warned, goesOn, told, heard }] of (judge.deaths ?? []).entries()) {
    for (const id of new Set([warned, goesOn])) {
      const question = questions.get(id)
      if (!question?.eachHero || question.choices) wrong(`judge.deaths.${i} goes by "${id}", which is not a yes or no question asked of each hero.`)
      if (asked.has(id)) wrong(`"${id}" is asked about a death in judge.deaths.${i}, so nothing else may read its answer.`)
    }
    if (warned === goesOn) wrong(`judge.deaths.${i} kills a hero for being warned. Ask whether they went on in a question of its own.`)
    for (const [label, text] of Object.entries({ told, heard })) if (!text.includes("{hero}")) wrong(`judge.deaths.${i}.${label} does not name {hero}.`)
  }
  for (const { warned, goesOn } of judge.deaths ?? []) for (const id of [warned, goesOn]) asked.set(id, new Set([YES]))

  const body = squeezed([file.body, ...(encounter.variants ?? []).map((variant) => variant.gmNotes ?? "")].join("\n"))
  for (const question of judge.questions) {
    if (question.choices && (Object.keys(question.choices).length < 2 || NOT_YET in question.choices))
      wrong(`The question "${question.id}" needs two choices or more, and "${NOT_YET}" is always there without being listed.`)
    if ((!!question.eachHero || !!question.eachRider) !== question.ask.includes("{hero}")) wrong(`The question "${question.id}" names {hero} if it is asked of each hero, or of each rider, and only then.`)
    if (question.eachRider && (question.choices || !encounter.stowaways)) wrong(`The question "${question.id}" is asked of each stowaway: yes or no, in an encounter with stowaways.`)
    if (question.offer) {
      if (!question.eachHero || !question.byWord) wrong(`The question "${question.id}" offers players its answers, so it needs eachHero and byWord: a click is a hero's own word.`)
      const [offered, answers] = [Object.keys(question.offer), answersOf(question)]
      for (const answer of answers) if (!offered.includes(answer)) wrong(`The question "${question.id}" offers no words for "${answer}".`)
      for (const answer of offered) if (!answers.includes(answer)) wrong(`The question "${question.id}" offers "${answer}", which is no answer to it. Its answers: ${answers.join(", ")}.`)
    }
    if (question.mostDecide) {
      if (!question.offer) wrong(`The question "${question.id}" has mostDecide, so it needs offer: the game tells the others the way most have chosen in those words.`)
      for (const { to, when } of judge.ways)
        if (known.goesOn.has(to) && sceneConditionRefs(when).judged.some(({ id, equals }) => id === question.id && !question.stays?.[equals]))
          wrong(`The question "${question.id}" has mostDecide and leads to "${to}", where the story goes on. One who parts from the others has no part in it. Name the answer in stays, with an ending.`)
    }
    for (const [answer, ending] of Object.entries(question.stays ?? {})) {
      if (!question.mostDecide || !answersOf(question).includes(answer)) wrong(`The question "${question.id}" stays for "${answer}", which needs mostDecide and an answer of that name.`)
      if (!targets.has(ending) || known.goesOn.has(ending)) wrong(`The question "${question.id}" ends "${answer}" at "${ending}", which is no ending the Transitions name.`)
    }
    if (!asked.has(question.id) && !question.eachRider) wrong(`Nothing reads the answer to "${question.id}". Drop the question.`)
    for (const answer of asked.has(question.id) ? answersOf(question) : [])
      if (!asked.get(question.id)!.has(answer)) wrong(`Nothing reads the answer "${answer}" to "${question.id}".`, { severity: "warning" })
    if (!body.includes(squeezed(question.from)))
      wrong(`The question "${question.id}" came from a sentence the encounter no longer has: "${question.from}". Check the question against the prose.`, { code: "judge.sourceMissing", severity: "warning" })
  }
  if (judge.questions.length > MANY_QUESTIONS) wrong(`The judge is asked ${judge.questions.length} questions. Keep to the ${MANY_QUESTIONS} or fewer that decide a way out.`, { severity: "warning" })
}
