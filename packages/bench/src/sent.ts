import { z } from "zod"
import { probeIds, suites } from "./suite"

// What the GM is sent for a check probe, as the bench shows it: the prompt in outline, the scene's own lists whole, the
// player's action and the reply schema whole. The prompt is text the GM core writes (roll-requirement-service.ts) and
// the schema line is runtime/llm.ts's, so their headings and labels are ours to match.

const schemaLine = "\nReturn only a JSON value matching this schema:\n"
// The characters' saved state, which the app adds after every prompt (runtime/characters.ts), and how a round's end changes it.
const stateLine = "\n\nCURRENT SAVED CHARACTER STATE (authoritative, after already resolved actions):\n"
const stateRules = "\nUse exact character IDs and existing item/effect/spell names."
// The scene's own sections of a call that reads an action.
const heads = ["Encounter Intro", "Encounter Instructions", "Active World Objects", "Recent Narrative Context", "Character Context", "Actor Menus & Current Scene Details"]
// The lists the prompt builds for this scene and this hero, inside its rules.
const listLabels = ["Their attacks", "Who Is Here", "Away", "Their Bonus Actions", "Their Spells", "Spell Choices", "Places", "Everyone here"]

export const sentSectionSchema = z.object({
  title: z.string(),
  /** Whether the section is this scene's own (its intro, notes, story so far and hero) or a standing rule. */
  scene: z.boolean(),
  chars: z.number().int().nonnegative(),
  excerpt: z.string(),
  /** The lists in it this scene and hero fill in, whole. */
  lists: z.array(z.object({ label: z.string(), text: z.string() })),
})
export const sentSchema = z.object({
  /** Every character of the call: the prompt, the action and the schema line. */
  chars: z.number().int().positive(),
  sections: z.array(sentSectionSchema).min(1),
  action: z.string(),
  schema: z.record(z.string(), z.unknown()),
})
/** data/sent.json: what the GM is sent for each probe of a suite, at the commit its results ran on. */
export const sentFileSchema = z
  .object({
    format: z.literal(1),
    suite: z.string(),
    gitSha: z.string(),
    gameVersion: z.string().optional(),
    /** The system prompt every call goes with. */
    system: z.string(),
    probes: z.record(z.string(), sentSchema),
  })
  .superRefine((s, ctx) => {
    const suite = suites[s.suite]
    if (!suite) return ctx.addIssue({ code: "custom", path: ["suite"], message: `unknown suite ${s.suite}` })
    const want = probeIds(suite)
    const have = Object.keys(s.probes)
    if (have.length !== want.length || !want.every((id) => have.includes(id))) ctx.addIssue({ code: "custom", path: ["probes"], message: `not ${suite.id}'s probes` })
  })

export type SentSection = z.infer<typeof sentSectionSchema>
export type Sent = z.infer<typeof sentSchema>
export type SentFile = z.infer<typeof sentFileSchema>

const titled = (label: string) => label.replace(/\b[a-z]/g, (c) => c.toUpperCase())

/** The start of a section, cut at a word near `max` characters. */
export function excerptOf(text: string, max = 240): string {
  const flat = text.replace(/\s+/g, " ").trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).replace(/[,;:.]$/, "")}…`
}

const section = (title: string, scene: boolean, body: string): SentSection => {
  const lists = body
    .split("\n")
    .flatMap((line) => {
      const label = listLabels.find((l) => line.trimStart().startsWith(`${l}: `))
      return label ? [{ label: titled(label), text: line.trimStart().slice(label.length + 2).trim() }] : []
    })
  return { title, scene, chars: body.length, excerpt: excerptOf(body), lists }
}

/** A call's text, as llm.ts sends it, in outline: its sections, its action and its schema. */
export function outlineSent(text: string): Sent {
  const at = text.lastIndexOf(schemaLine)
  if (at < 0) throw new Error("no schema line in the call")
  const prompt = text.slice(0, at)
  const stateAt = prompt.lastIndexOf(stateLine)
  if (stateAt >= 0) {
    const [state, ...rules] = prompt.slice(stateAt + stateLine.length).split(stateRules)
    const rest = outlineSent(text.slice(0, stateAt) + text.slice(at))
    const sections = [...rest.sections, section("Saved Character State", true, state.trim()), ...rules.map((rule) => section("Changing Saved State", false, (stateRules + rule).trim()))]
    return { ...rest, chars: text.length, sections }
  }
  const schema = JSON.parse(text.slice(at + schemaLine.length)) as Record<string, unknown>

  // Exit-check calls (exit-check-service.ts) outline into ways out, notes, round so far, and the closing rubric.
  const paceAt = prompt.indexOf("You keep the pace of a tabletop scene")
  if (paceAt >= 0) {
    const body = prompt.slice(paceAt)
    const roundAt = body.indexOf("\nThis round so far:\n")
    const askAt = body.indexOf("\n\nHas what already happened this round fully met")
    if (roundAt < 0 || askAt < 0) throw new Error("unexpected exit-check prompt shape")
    const notesAt = body.indexOf("\nThe scene's notes:\n")
    const sections: SentSection[] = []
    const headEnd = notesAt >= 0 && notesAt < roundAt ? notesAt : roundAt
    sections.push(section("Scene & Ways Out", true, body.slice(0, headEnd).trim()))
    if (notesAt >= 0 && notesAt < roundAt) {
      sections.push(section("Encounter Instructions", true, body.slice(notesAt + "\nThe scene's notes:\n".length, roundAt).trim()))
    }
    const roundText = body.slice(roundAt + "\nThis round so far:\n".length, askAt).trim()
    sections.push(section("This Round So Far", true, roundText))
    sections.push(section("The GM’s Job", false, body.slice(askAt).trim()))
    const lastLine = roundText.split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "Has what already happened this round fully met one of the conditions?"
    return { chars: text.length, sections, action: lastLine, schema }
  }

  // Round-end calls (gm-core's runtime-context.ts) outline into the scene, its notes, the round, the ways out and the job.
  // A judged scene's is told where the story goes, in place of the ways out it might pick.
  const decidedAt = prompt.indexOf("\nWhere the Story Goes, which the game has settled:\n")
  const waysAt = decidedAt >= 0 ? decidedAt : prompt.indexOf("\nAvailable Transition Options for '")
  if (decidedAt >= 0 || (waysAt >= 0 && prompt.includes("\nAllowed nextEncounterId values:\n"))) {
    const marks = ["\nCurrent Encounter GM Notes:\n", "\nThis Round So Far:\n", "\nMost Recent Action/Event:\n", "\nYour Task:\n"]
    const [notesAt, roundAt, recentAt, jobAt] = marks.map((mark) => prompt.indexOf(mark))
    if (notesAt < 0 || roundAt < notesAt || recentAt < roundAt || waysAt < recentAt || jobAt < waysAt) throw new Error("unexpected round-end prompt shape")
    const roundText = prompt.slice(roundAt + marks[1].length, recentAt).trim()
    const sections = [
      section("Scene", true, prompt.slice(0, notesAt).trim()),
      section("Encounter Instructions", true, prompt.slice(notesAt + marks[0].length, roundAt).trim()),
      section("This Round So Far", true, roundText),
      section("Ways Out & Pace", true, prompt.slice(waysAt, jobAt).trim()),
      section("The GM’s Job", false, prompt.slice(jobAt).trim()),
    ]
    const lastLine = roundText.split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "Where does the story go next?"
    return { chars: text.length, sections, action: lastLine, schema }
  }

  // A judged scene's judge (scene-judge-service.ts) outlines into the scene, the round by beat, and its questions.
  const judgeAt = prompt.indexOf("You are the judge of a tabletop scene.")
  if (judgeAt >= 0) {
    const body = prompt.slice(judgeAt)
    const roundMark = "\nThis round so far, by beat:\n"
    const roundAt = body.indexOf(roundMark)
    const askAt = [body.indexOf("\n\nYour questions:\n"), body.indexOf('\n\nThen "improvised"')].filter((found) => found >= 0).sort((a, b) => a - b)[0]
    if (roundAt < 0 || askAt === undefined || askAt < roundAt) throw new Error("unexpected judge prompt shape")
    const roundText = body.slice(roundAt + roundMark.length, askAt).trim()
    const sections = [section("Scene", true, body.slice(0, roundAt).trim()), section("This Round So Far", true, roundText), section("The Judge’s Questions", false, body.slice(askAt).trim())]
    return { chars: text.length, sections, action: roundText.split("\n").at(-1) || "What has happened?", schema }
  }

  // NPC turn generation calls (npc-turn-generation-service.ts) outline into context, NPC details, and rules.
  const npcAt = prompt.indexOf("determine the most logical action for **")
  if (npcAt >= 0) {
    const body = prompt.trim()
    const detailsAt = body.indexOf("NPC Details:") >= 0 ? body.indexOf("NPC Details:") : body.indexOf("**NPC")
    const rulesAt = body.indexOf("CRITICAL:")
    const sections: SentSection[] = []
    const firstEnd = detailsAt > 0 ? detailsAt : rulesAt > 0 ? rulesAt : body.length
    sections.push(section("Scene & Round Context", true, body.slice(0, firstEnd).trim()))
    if (detailsAt > 0 && rulesAt > detailsAt) {
      sections.push(section("NPC Details", true, body.slice(detailsAt, rulesAt).trim()))
    }
    if (rulesAt > 0) {
      sections.push(section("The GM’s Job", false, body.slice(rulesAt).trim()))
    }
    const nameMatch = prompt.slice(npcAt).match(/determine the most logical action for \*\*([^*]+)\*\*/)
    const action = nameMatch ? `Determine ${nameMatch[1]}'s turn action.` : "Determine the NPC's turn action."
    return { chars: text.length, sections, action, schema }
  }

  // Roll outcome narration calls (adventure-roll-result-service.ts) outline into context, instructions, outcome, and rules.
  const outcomeCtxAt = prompt.indexOf("Context:\n")
  const outcomeNotesAt = prompt.indexOf("\nEncounter Instructions:\n")
  if (outcomeCtxAt >= 0 && outcomeNotesAt > outcomeCtxAt && prompt.lastIndexOf("\nAction: ") < 0) {
    const body = prompt.trim()
    const rulesAt = body.indexOf("\nCRITICAL:", outcomeNotesAt)
    const sections: SentSection[] = [
      section("Context", true, body.slice(outcomeCtxAt + "Context:\n".length, outcomeNotesAt).trim()),
      section("Encounter Instructions", true, body.slice(outcomeNotesAt + "\nEncounter Instructions:\n".length, rulesAt > outcomeNotesAt ? rulesAt : body.length).trim()),
    ]
    if (rulesAt > outcomeNotesAt) {
      sections.push(section("Settled Outcome & Rules", false, body.slice(rulesAt).trim()))
    }
    const actMatch = body.match(/Player Action:\s*([^\n]+)/)
    const action = actMatch ? actMatch[1].trim() : "Narrate the settled roll outcome."
    return { chars: text.length, sections, action, schema }
  }

  const acted = prompt.lastIndexOf("\nAction: ")
  if (acted < 0) throw new Error("no action in the call")
  const action = prompt
    .slice(acted + "\nAction: ".length)
    .trim()
    .replace(/^"([\s\S]*)"$/, "$1")
  const body = prompt.slice(0, acted)
  // The standing rules begin where the GM is told its job.
  const job = body.indexOf("You are a Dungeon Master")
  if (job < 0) throw new Error("no rules in the call")

  // The scene's headings, wherever they stand: after the rules since 2026-12-25, so a provider can cache the rules, and
  // before them in older calls.
  const scene = heads.flatMap((title) => {
    const i = body.search(new RegExp(`^${title}:$`, "m"))
    return i < 0 ? [] : [{ i, title, scene: true, from: i + title.length + 1 }]
  })
  if (!scene.length) throw new Error("no scene in the call")
  // The rules run from the job to the scene, or to the end: the job, then each numbered rule and note. A numbered line in
  // the scene's own notes is no rule.
  const rulesEnd = Math.min(body.length, ...scene.map((s) => s.i).filter((i) => i > job))
  const rules = [...body.slice(job, rulesEnd).matchAll(/^(\d+)\) |^IMPORTANT: |^Return roadAction /gm)].map((m) => ({
    i: job + m.index,
    title: m[1] ? `Rule ${m[1]}` : "Note",
    scene: false,
    from: job + m.index + (m[1] ? m[0].length : 0),
  }))
  // Each block runs up to the next.
  const blocks = [...scene, { i: job, title: "The GM’s Job", scene: false, from: job }, ...rules].sort((a, b) => a.i - b.i)
  const sections = blocks.map((block, k) => section(block.title, block.scene, body.slice(block.from, blocks[k + 1]?.i ?? body.length).trim()))
  return { chars: text.length, sections, action, schema }
}
