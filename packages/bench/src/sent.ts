import { z } from "zod"
import { probeIds, suites } from "./suite"

// What the GM is sent for a check probe, as the bench shows it: the prompt in outline, the scene's own lists whole, the
// player's action and the reply schema whole. The prompt is text the GM core writes (roll-requirement-service.ts) and
// the schema line is runtime/llm.ts's, so their headings and labels are ours to match.

const schemaLine = "\nReturn only a JSON value matching this schema:\n"
// The scene's own sections, at the head of the prompt.
const heads = ["Encounter Intro", "Encounter Instructions", "Recent Narrative Context", "Character Context"]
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
  const schema = JSON.parse(text.slice(at + schemaLine.length)) as Record<string, unknown>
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
  const sections: SentSection[] = []

  // The scene: each heading's text up to the next.
  const head = body.slice(0, job)
  const starts = heads.flatMap((h) => {
    const i = head.search(new RegExp(`^${h}:$`, "m"))
    return i < 0 ? [] : [{ h, i }]
  })
  starts.sort((a, b) => a.i - b.i)
  starts.forEach(({ h, i }, n) => {
    const end = starts[n + 1]?.i ?? head.length
    sections.push(section(h, true, head.slice(i + h.length + 1, end).trim()))
  })

  // The rules: the job, then each numbered rule and note, each up to the next.
  const rules = body.slice(job)
  const marks = [...rules.matchAll(/^(\d+)\) |^IMPORTANT: /gm)].map((m) => ({ i: m.index, n: m[1] }))
  const blocks = [{ i: 0, n: undefined as string | undefined }, ...marks]
  blocks.forEach(({ i, n }, k) => {
    const end = blocks[k + 1]?.i ?? rules.length
    const text = rules.slice(i, end).trim()
    const title = k === 0 ? "The GM’s Job" : n ? `Rule ${n}` : "Note"
    sections.push(section(title, false, n ? text.slice(`${n}) `.length) : text))
  })
  return { chars: text.length, sections, action, schema }
}
