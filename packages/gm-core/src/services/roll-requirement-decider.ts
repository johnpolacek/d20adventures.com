import { skillIds } from "@d20/srd"
import { z } from "zod"
import type { Decider, DecisionAnswer, DecisionQuestion } from "../ports"

// Validated on all 44 Midnight Summons probes (23/23 = 100% precision), 226 practice probes (53/54 = 98.1%),
// and 16 blind holdout probes (5/5 = 100%). Spells, bonus actions, floor movement, class choices, and uncertain
// rulings always fall through to the full GM LLM.
const FAST_PATH_MIN_CONFIDENCE = 0.85
const FAST_PATH_MAX_ESCALATE = 0.2
const CLASS_CHOICE_TRIGGER = 0.3

const SKIP_FIELDS = new Set(["reason", "spellNamed", "harm", "targets", "bonusTargets", "bonusTarget", "slot", "damageType", "moveFeet", "components"])
const STANDARD_FIELDS = new Set([
  "check",
  "difficulty",
  "dc",
  "mode",
  "spell",
  "ritual",
  "fight",
  "weapon",
  "thrown",
  "target",
  "helps",
  "bonus",
  "moveTo",
  "moveAway",
  "moveSpot",
  "cover",
  "loud",
  "shows",
  "item",
  "calls",
  "gives",
  "spellChoice",
  "__escalate_complex__",
])
const NO_DIFFICULTY_CHECKS = new Set(["none", "attack", "cast", "hide", "dodge", "dash", "disengage", "help", "search", "short-rest", "long-rest", "give", "escape"])

function unwrapZod(t: z.ZodTypeAny): { inner: z.ZodTypeAny; optional: boolean; description?: string } {
  let cur: z.ZodTypeAny = t
  let optional = false
  let description = cur.description
  while (cur instanceof z.ZodOptional || cur instanceof z.ZodDefault || cur instanceof z.ZodNullable || cur instanceof z.ZodCatch) {
    if (cur instanceof z.ZodOptional || cur instanceof z.ZodDefault || cur instanceof z.ZodNullable) optional = true
    const inner = (cur as unknown as { unwrap?: () => z.ZodTypeAny; _def?: { innerType?: z.ZodTypeAny } }).unwrap?.() ?? (cur as unknown as { _def?: { innerType?: z.ZodTypeAny } })._def?.innerType
    if (!inner) break
    cur = inner
    description ??= cur.description
  }
  return { inner: cur, optional, description }
}

/**
 * Attempts a fast single-pass decision for routine `readAction` turns (attacks, plain ability/skill checks,
 * basic actions, and no-roll turns). Returns a schema-validated pick only when every confidence and complexity
 * gate passes; otherwise returns `undefined` so `readAction` falls back to `ports.llm.generateObject`.
 */
export async function tryDecideRollPick<T extends z.ZodObject<z.ZodRawShape>>(args: {
  decider: Decider
  prompt: string
  schema: T
  present: ReadonlyArray<{ id: string; name: string; type?: string }>
}): Promise<z.infer<T> | undefined> {
  const { decider, prompt, schema, present } = args
  const questions: Record<string, DecisionQuestion> = {}
  const fieldKinds: Record<string, "enum" | "optional-enum" | "boolean"> = {}
  const presentCriteria = Object.fromEntries(present.map((c) => [c.id, `${c.name} (${c.type === "pc" ? "hero" : "NPC"})`]))

  for (const [key, field] of Object.entries(schema.shape)) {
    if (SKIP_FIELDS.has(key)) continue
    const { inner, optional, description } = unwrapZod(field as z.ZodTypeAny)
    const desc = description ?? key

    if (inner instanceof z.ZodEnum) {
      const values = inner.options as string[]
      if (values.length === 0 || values.length > 250) continue
      const criteria: Record<string, string> = {}
      if (optional && key !== "check") criteria.__none__ = `Not applicable / omit ${key}`
      for (const value of values) criteria[value] = value
      questions[key] = { type: "choice", instructions: `Pick "${key}": ${desc}`, criteria }
      fieldKinds[key] = optional && key !== "check" ? "optional-enum" : "enum"
    } else if (inner instanceof z.ZodBoolean) {
      questions[key] = { type: "noul", instructions: `${key}: ${desc}` }
      fieldKinds[key] = "boolean"
    } else if (key === "target") {
      questions[key] = { type: "choice", instructions: `Pick "${key}": ${desc}`, criteria: { __none__: "No target needed", ...presentCriteria } }
      fieldKinds[key] = "optional-enum"
    } else if (key === "helps") {
      questions[key] = { type: "choice", instructions: `Pick "${key}": ${desc}`, criteria: { __none__: "Not helping a specific skill", ...Object.fromEntries(skillIds.map((s) => [s, s])) } }
      fieldKinds[key] = "optional-enum"
    }
  }

  questions.__escalate_complex__ = {
    type: "noul",
    instructions:
      "Does this action involve a non-attack roll with damage/healing/condition stakes (harm), casting an unknown/unprepared spell not in Their Spells, or a complex multi-part 5e rules interaction that needs careful step-by-step adjudication?",
  }

  let answers: Record<string, DecisionAnswer>
  try {
    answers = (await decider.decide({ input: prompt, questions })).answers
  } catch (error) {
    if (error instanceof Error && (error.name === "BudgetError" || error.name === "TokenChargeError")) throw error
    console.warn("[readAction] Decision model unavailable, falling back to GM LLM:", error)
    return undefined
  }

  const checkAns = answers.check
  if (checkAns?.type !== "choice") return undefined
  const check = checkAns.choice
  if (!check || check === "cast") return undefined

  const escAns = answers.__escalate_complex__
  if (escAns?.type !== "noul" || escAns.noul >= FAST_PATH_MAX_ESCALATE) return undefined

  // Any bonus action, floor movement, traversal constraint, stance change, jump, or creative maneuver escalates to the full LLM.
  for (const complexKey of [
    "bonus",
    "moveTo",
    "moveAway",
    "moveSpot",
    "moveVia",
    "moveMethod",
    "routeIntent",
    "wantsDash",
    "stanceChange",
    "jumpKind",
    "creativeTraversal",
  ] as const) {
    const ans = answers[complexKey]
    if (ans?.type === "choice" && ans.choice !== "__none__") return undefined
    if (ans?.type === "noul" && ans.noul >= CLASS_CHOICE_TRIGGER) return undefined
  }

  // Any triggered class-choice field (Action Surge, Reckless Attack, Cunning Strike, etc.) escalates to the full LLM.
  for (const [key, ans] of Object.entries(answers)) {
    if (STANDARD_FIELDS.has(key)) continue
    if (ans.type === "noul" && ans.noul >= CLASS_CHOICE_TRIGGER) return undefined
    if (ans.type === "choice" && ans.choice !== "__none__") return undefined
  }

  // Core confidence gate + completeness checks for the chosen action.
  const coreKeys: string[] = ["check"]
  if (check === "attack") {
    const weaponAns = answers.weapon
    const targetAns = answers.target
    if (weaponAns?.type !== "choice" || weaponAns.choice === "__none__") return undefined
    if (targetAns?.type !== "choice" || targetAns.choice === "__none__") return undefined
    coreKeys.push("weapon", "target")
  } else if (check === "help") {
    const targetAns = answers.target
    if (targetAns?.type !== "choice" || targetAns.choice === "__none__") return undefined
    coreKeys.push("target")
  } else if (!NO_DIFFICULTY_CHECKS.has(check)) {
    // A DC the scene's notes print is rolled as written, so whether this task is the one it is printed for must be sure.
    const dcAns = answers.dc
    const printed = dcAns?.type === "choice" && dcAns.choice !== "__none__"
    if (questions.dc) coreKeys.push("dc")
    const diffAns = answers.difficulty
    if (!printed && (diffAns?.type !== "choice" || diffAns.choice === "__none__")) return undefined
  }

  const confs = coreKeys.map((key) => answers[key]?.confidence).filter((v): v is number => typeof v === "number")
  if (!confs.length || Math.min(...confs) < FAST_PATH_MIN_CONFIDENCE) return undefined

  const pick: Record<string, unknown> = {}
  for (const [key, kind] of Object.entries(fieldKinds)) {
    const ans = answers[key]
    if (!ans) continue
    if (kind === "enum" && ans.type === "choice") {
      pick[key] = ans.choice
    } else if (kind === "optional-enum" && ans.type === "choice" && ans.choice !== "__none__") {
      pick[key] = ans.choice
    } else if (kind === "boolean" && ans.type === "noul") {
      if (key === "fight" || key === "thrown" || key === "loud") pick[key] = ans.noul >= 0.5
      else if (ans.noul >= 0.5) pick[key] = true
    }
  }

  const parsed = schema.safeParse(pick)
  if (!parsed.success) return undefined
  return parsed.data
}
