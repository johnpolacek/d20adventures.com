// A probe run's answer as the bench shows it: the structured ruling the engine read from the model, line by line, with
// each top-level field marked graded and right, graded and wrong, or kept and not graded. The faults this reads are
// text check-probe.ts writes ("bonus action none, wanted …"), so their openings are ours to match.

/** The fields of a check probe that grade a ruling. The rest of a probe sets the scene. */
export const gradedProbeKeys = [
  "checks",
  "dcs",
  "mode",
  "reasons",
  "attack",
  "cover",
  "cast",
  "casts",
  "feature",
  "takes",
  "bonus",
  "choice",
  "choices",
  "surge",
  "cunning",
  "stakes",
  "gives",
  "moved",
  "ruling",
  "loud",
  "fight",
  "expectExit",
  "expectNext",
  "expectPayments",
  "expectCondition",
  "lightAction",
  "expectActionTypes",
  "expectMoveTo",
  "forbidMoveTo",
  "expectNpcTarget",
  "forbidNpcTargets",
  "forbidNpcLines",
  "forbidPcSpeech",
  "forbidStageDrop",
  "forbidMechanics",
  "forbidWords",
  "forbidSpoken",
  "requireWords",
  "requireDeed",
  "requireNpcLine",
  "forbidEffects",
  "steps",
  "modelChecks", "lightItem", "hazard", "damage",
  "modelCheck",
  "modelBonus",
  "modelOffHand",
  "forbidModelSlots",
  "namedSpell",
  "offHand",
  "movedAfter",
  "expectLineTo",
  "expectPrivate",
  "expectImprovised",
] as const

/** What a case asks the GM for: to read a hero's action, or one of the game's own decisions, each with its own call. */
export type Asked = "action" | "exit" | "round-end" | "npc-turn"
export function askedOf(check: Record<string, unknown>): Asked {
  if ("expectExit" in check) return "exit"
  if ("expectNext" in check) return "round-end"
  return String(check.checks) === "npc-turn" ? "npc-turn" : "action"
}

/** A probe's grading fields alone, in the order the probe gives them. */
export function checkOf(probe: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(probe).filter(([key]) => (gradedProbeKeys as readonly string[]).includes(key)))
}

export type Answer = Record<string, unknown>

/** What a run kept, as one object: the roll, cast or action the engine read, its Bonus Action, any move, and any off-floor ruling. */
export function answerOf(run: { got?: unknown; bonus?: string | null; space?: string | null; stoppedBy?: string | null; error?: boolean }): Answer | null {
  if (run.error || (run.got == null && run.bonus == null)) return null
  return {
    ...((run.got as Answer | null) ?? {}),
    bonus: run.bonus ?? "none",
    ...(run.space ? { space: run.space } : {}),
    ...(!run.space && run.stoppedBy !== undefined ? { ruling: run.stoppedBy } : {}),
  }
}

const first = (answer: Answer, keys: string[]) => keys.find((k) => k in answer)

/**
 * Shape a run's answer as `@d20/gm-core` produces it: show `roll: null` explicitly when no roll, cast or action was
 * ruled, and omit `bonus: "none"` when the test neither expected a Bonus Action nor received one.
 */
function shownAnswer(check: Record<string, unknown>, answer: Answer): Answer {
  const base = first(answer, ["rollType", "cast", "action", "roll", "exitMet", "next", "lightAction", "npcTurn", "narration", "sequence"]) ? answer : { roll: null, ...answer }
  if ("bonus" in check || base.bonus !== "none") return base
  const { bonus: _, ...rest } = base
  return rest
}

/** The answer's fields a probe's check grades. A Bonus Action is always graded, and so is a roll's target number. */
export function gradedFields(check: Record<string, unknown>, answer: Answer): Set<string> {
  const fields = new Set<string>(["bonus", "difficulty"])
  const to: Record<string, (string | undefined)[]> = {
    checks: [first(answer, ["rollType", "cast", "action", "roll"])],
    dcs: ["difficulty"],
    mode: ["mode"],
    reasons: ["reasons"],
    attack: ["attack"],
    cover: ["attack"],
    cast: ["cast"],
    casts: ["cast"],
    choice: [first(answer, ["cast", "bonus"])],
    feature: ["rollType"],
    takes: ["target", "skill", "item"],
    stakes: ["stakes"],
    gives: ["stakes"],
    moved: ["space"],
    ruling: [first(answer, ["ruling", "space"])],
    expectExit: ["exitMet"],
    expectNext: ["next"],
    expectPayments: ["payments"],
    expectCondition: ["condition"],
    lightAction: ["lightAction"],
    expectActionTypes: ["npcTurn"],
    expectMoveTo: ["npcTurn"],
    forbidMoveTo: ["npcTurn"],
    expectNpcTarget: ["npcTurn"],
    forbidNpcTargets: ["npcTurn"],
    forbidNpcLines: ["npcTurn"],
    forbidPcSpeech: [first(answer, ["npcTurn", "narration"])],
    forbidStageDrop: [first(answer, ["npcTurn", "narration"])],
    forbidMechanics: ["narration"],
    forbidWords: [first(answer, ["npcTurn", "narration"])],
    forbidSpoken: ["npcTurn"],
    requireWords: ["npcTurn"],
    requireDeed: ["npcTurn"],
    requireNpcLine: [first(answer, ["npcTurn", "narration"])],
    forbidEffects: ["narration"],
    steps: ["sequence"],
    modelChecks: ["modelCheck"], lightItem: ["lightAction"], hazard: ["hazard"], damage: ["stakes"],
    modelCheck: ["modelCheck"],
    modelBonus: ["modelBonus"],
    modelOffHand: ["modelOffHand"],
    forbidModelSlots: ["modelSlot"],
    namedSpell: ["namedSpell"],
    expectLineTo: ["npcTurn"],
    expectPrivate: ["npcTurn"],
    expectImprovised: ["proposed"],
    offHand: ["after"],
    movedAfter: ["after"],
  }
  for (const key of Object.keys(check)) for (const field of to[key] ?? []) if (field) fields.add(field)
  return new Set([...fields].filter((f) => f in answer))
}

type Rule = { opens: RegExp; field: (answer: Answer) => string | undefined; label: string; whole?: true }
// Each fault check-probe.ts writes, by how it opens: the answer field it is about, and that field's name on a page. The
// opening is cut from what the run had unless the rule keeps it `whole`, as "moved 30 feet" or "advantage" read.
const rules: Rule[] = [
  { opens: /^bonus action /, field: () => "bonus", label: "Bonus Action" },
  { opens: /^cast (?=with a level |from an item|with a slot)/, field: () => "cast", label: "Slot" },
  { opens: /^(used again|cast anew)/, field: () => "cast", label: "Cast", whole: true },
  { opens: /^cast /, field: () => "cast", label: "Cast" },
  { opens: /^chose /, field: (a) => first(a, ["cast", "bonus"]), label: "Choice" },
  { opens: /^(help for |gives to )/, field: () => "target", label: "Helps" },
  { opens: /^help with /, field: () => "skill", label: "Help With" },
  { opens: /^gives item /, field: () => "item", label: "Item" },
  { opens: /^check /, field: (a) => first(a, ["rollType", "cast", "action", "roll"]), label: "Ruled As" },
  { opens: /^weapon /, field: () => "attack", label: "Weapon" },
  { opens: /^cover /, field: () => "attack", label: "Cover" },
  { opens: /^target (?=\d)/, field: () => "difficulty", label: "Target Number" },
  { opens: /^target /, field: () => "attack", label: "Target" },
  { opens: /^model check /, field: () => "modelCheck", label: "Model Check" },
  { opens: /^model bonus /, field: () => "modelBonus", label: "Model Bonus" },
  { opens: /^model off-hand /, field: () => "modelOffHand", label: "Model Off-Hand" },
  { opens: /^model slot /, field: () => "modelSlot", label: "Model Slot" },
  { opens: /^named spell /, field: () => "namedSpell", label: "Named Spell" },
  { opens: /^light item /, field: () => "lightAction", label: "Light Source" },
  { opens: /^hazard /, field: () => "hazard", label: "Hazard" },
  { opens: /^damage /, field: () => "stakes", label: "Damage" },
  { opens: /^off-hand /, field: () => "after", label: "Off-Hand" },
  { opens: /^moved after /, field: () => "after", label: "Move After" },
  { opens: /^stakes /, field: () => "stakes", label: "Stakes" },
  { opens: /^reasons /, field: () => "reasons", label: "Reasons" },
  { opens: /^(moved |ended )/, field: () => "space", label: "Move", whole: true },
  { opens: /^ruling /, field: (a) => first(a, ["ruling", "space"]), label: "Stopped By" },
  { opens: /^(advantage|disadvantage|normal), wanted/, field: () => "mode", label: "Advantage", whole: true },
  { opens: /^(loud|quiet), wanted/, field: () => undefined, label: "Read As", whole: true },
  { opens: /^(a fight|no fight), wanted/, field: () => undefined, label: "Read As", whole: true },
  { opens: /^Action Surge /, field: () => undefined, label: "Action Surge" },
  { opens: /^Cunning Strike /, field: () => undefined, label: "Cunning Strike" },
  { opens: /^choice /, field: () => undefined, label: "Choice" },
  { opens: /^feature /, field: () => undefined, label: "Feature" },
  { opens: /^exit (proposal|backing) /, field: () => "proposed", label: "Exit Proposal" },
  { opens: /^exit /, field: () => "exitMet", label: "Exit Met" },
  { opens: /^next scene /, field: () => "next", label: "Next Scene" },
  { opens: /^coins taken /, field: () => "payments", label: "Coins Taken" },
  { opens: /^condition /, field: () => "condition", label: "Condition" },
  { opens: /^light action /, field: () => "lightAction", label: "Light Action" },
  { opens: /^npc /, field: () => "npcTurn", label: "NPC Turn" },
  { opens: /^narration /, field: () => "narration", label: "Narration" },
  { opens: /^step \d+: /, field: () => "sequence", label: "Sequence", whole: true },
]

/** A fault as a row of a page's table: what it is about, what the run ruled and what the test wanted. */
export type FaultRow = { label: string; field?: string; got: string; wanted: string }

/** A fault set apart into its field, what the run had and what was wanted, or null for one that is not "…, wanted …". */
export function faultRow(fault: string, answer: Answer | null): FaultRow | null {
  const at = fault.indexOf(", wanted ")
  if (at < 0) return null
  const rule = rules.find((r) => r.opens.test(fault))
  const head = fault.slice(0, at)
  const field = rule && answer ? rule.field(answer) : undefined
  return {
    label: rule?.label ?? "Ruling",
    ...(field && answer && field in answer ? { field } : {}),
    got: rule && !rule.whole ? head.replace(rule.opens, "") : head,
    wanted: fault.slice(at + ", wanted ".length),
  }
}

export type Mark = "right" | "wrong" | "kept" | "none"
export type AnswerLine = { text: string; mark: Mark }

/** The answer as indented JSON, each line marked by the top-level field it belongs to. */
export function answerLines(answer: Answer, graded: Set<string>, wrong: Set<string>): AnswerLine[] {
  const keys = Object.keys(answer).filter((k) => answer[k] !== undefined)
  const lines: AnswerLine[] = [{ text: "{", mark: "none" }]
  keys.forEach((key, i) => {
    const mark: Mark = wrong.has(key) ? "wrong" : graded.has(key) ? "right" : "kept"
    const body = JSON.stringify(answer[key], null, 2).split("\n")
    body.forEach((line, j) => {
      const text = `${j === 0 ? `  ${JSON.stringify(key)}: ` : "  "}${line}${j === body.length - 1 && i < keys.length - 1 ? "," : ""}`
      lines.push({ text, mark })
    })
  })
  lines.push({ text: "}", mark: "none" })
  return lines
}

/** A check's fields as indented JSON, for the test's side of the page. */
export const checkLines = (check: Record<string, unknown>) => JSON.stringify(check, null, 2).split("\n")

/** A run's answer, marked: the lines and the table of what it got wrong. */
export function markedAnswer(check: Record<string, unknown>, answer: Answer, faults: string[]) {
  const shown = shownAnswer(check, answer)
  const rows = faults.map((f) => faultRow(f, shown)).filter((r): r is FaultRow => r !== null)
  const wrong = new Set(rows.flatMap((r) => (r.field ? [r.field] : [])))
  // A failed assertion without a field must never paint the entire answer green.
  const graded = gradedFields(check, shown)
  if (faults.length && !wrong.size) {
    const scope = first(shown, ["npcTurn", "sequence", "narration"])
    if (scope) wrong.add(scope)
    else graded.clear()
  }
  return { lines: answerLines(shown, graded, wrong), rows }
}
