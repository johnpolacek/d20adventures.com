/**
 * The daily shipped post: what changed in one Chicago day, from that day's commits, as a draft on /updates and an
 * X thread in the content queue, plus one unscheduled player post when there's a story to show.
 *
 *   pnpm content:daily                    today
 *   pnpm content:daily --day 2026-11-28   that day
 *   pnpm content:daily --dry              print the draft, write nothing
 *
 * Writes content/updates/shipped-<day>.md with draft: true, and content/queue/shipped-<day>.md with its X thread.
 * Names the thread mentions that lib/content-queue/handles.json lacks, to check and add by hand. Posts nothing.
 */
import fs from "node:fs"
import path from "node:path"
import { HANDLES, missingHandles, tagHandle } from "../lib/content-queue/brief"
import { writeItem, type QueueItem } from "../lib/content-queue/store"
import { syncQueue } from "../lib/content-queue/sync"
import { CONTEXT, claude, scrub, titleGuide } from "./content-mine"
import { chicago, commitsBetween, voiceGuide } from "./content-video"

const REPO = path.resolve(__dirname, "..")
const UPDATES = path.join(REPO, "content/updates")

type Draft = {
  description: string
  intro: string
  changes: { group: string; items: string[] }[]
  thread: string[]
  player?: { text: string; picture: number | null } | null
  skipReason?: string
  unlisted: string[]
}

type Picture = { image: string; alt: string }

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? undefined : process.argv[i + 1]
}
const DRY = process.argv.includes("--dry")

function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" })
}

function nextDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// 2026-11-29 reads as 11-29-2026, like the gameplay posts.
function us(day: string): string {
  const [y, m, d] = day.split("-")
  return `${m}-${d}-${y}`
}

// If the illustrated update already exists, only offer its real screenshots. The model picks by number.
export function pictures(markdown: string): Picture[] {
  const result: Picture[] = []
  for (const [tag] of markdown.matchAll(/<img\s[^>]+>/g)) {
    const image = tag.match(/\bsrc="(https:\/\/(?:d1dkwd3w4hheqw\.cloudfront\.net|d20-public\.s3\.us-east-1\.amazonaws\.com)\/images\/updates\/[^"]+)"/)?.[1]
    const alt = tag.match(/\balt="([^"]+)"/)?.[1].trim()
    if (image && alt) result.push({ image, alt })
  }
  return result
}

function prompt(day: string, commits: string, images: Picture[]): string {
  return `${CONTEXT}

Here are John's commits on ${day}. Write the day's shipped post for /updates, its X thread and one separate player post using the standalone rules below.

Rules:
- Changes people outside the project notice: how the game looks, sounds, plays, reads, how the game master behaves, the website, the desktop app, and the tools and assets other builders could use. Skip tests, refactors, renames, docs and agent notes, deploy plumbing, and the content pipeline itself.
- Never invent a change, number or reason. Every item comes from the commits.
- Plain words a player understands. No file names, function names or internal terms.
- Group the changes. Each item is one short sentence. Leave out a group with nothing in it.

Return only a JSON object:
{
  "description": one short sentence naming only the 2 to 4 biggest changes (100 to 145 characters, hard max 155 so it fits cleanly in two lines inside the header engraving),
  "intro": one or two sentences opening the post: the day's biggest change and why it matters,
  "changes": [{"group": "Stage and Camera" | "Sound" | "GM and Rules" | "Play" | "Website" | "Tools" | another short group name, "items": [...]}],
  "thread": [2 to 7 X posts, each under 260 characters: the first carries the day's best change on its own with no link, each post after the first adds a specific relevant live link (such as an Asset Library view, /ui, /assets or d20bench.com) only when one directly fits and never a bare top-level d20adventures.com link or another /updates post, and the last ends with the link https://d20adventures.com/updates/shipped-${day}],
  "player": {"text": standalone X copy under 260 characters, "picture": matching screenshot number or null} or null if nothing for players,
  "skipReason": one short reason if player is null,
  "unlisted": [names of tools, products, companies or people the thread names that are not in this list: ${HANDLES.map((h) => h.name).join(", ")}]
}

Write the thread with plain names, such as Claude Code or Blender. The handles are added after.

How to title, from John's voice guide:
${titleGuide()}

How John writes short posts:
${voiceGuide()}

Available screenshots for the player post:
${images.map(({ alt }, i) => `${i + 1}. ${alt}`).join("\n") || "None. Use null for picture."}

Commits:
${scrub(commits)}`
}

function parseObject(text: string): Draft {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const raw = fenced ? fenced[1] : text
  return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1))
}

// Each listed name is tagged once, in the first post of the thread that names it.
export function tagThread(posts: string[]): string[] {
  const out = [...posts]
  for (const h of HANDLES) {
    const handle = h.as.match(/@\w+/)?.[0] ?? ""
    if (out.some((p) => p.includes(handle))) continue
    const i = out.findIndex((p) => missingHandles(p).includes(h))
    if (i !== -1) out[i] = tagHandle(out[i], h)
  }
  return out
}

function postMarkdown(day: string, draft: Draft): string {
  const changes = draft.changes.map((g) => `**${g.group}**\n\n${g.items.map((i) => `- ${i}`).join("\n")}`).join("\n\n")
  return `---
title: "Shipped ${us(day)}"
date: ${day}
description: ${JSON.stringify(draft.description)}
draft: true
---

${draft.intro}

${changes}
`
}

function queueItem(day: string, thread: string[], commits: string[], standalone = false): QueueItem {
  return {
    slug: standalone ? `player-${day}` : `shipped-${day}`,
    title: standalone ? `For players ${us(day)}` : `Shipped ${us(day)}`,
    longTitle: "",
    status: "draft",
    rank: 1,
    tier: 1,
    score: 0,
    scores: { hook: 0, payoff: 0, spread: 0 },
    audience: standalone ? "players" : "both",
    formats: ["x"],
    asset: "",
    mined: today(),
    commits,
    sessions: [],
    post: `shipped-${day}`,
    posted: {},
    schedule: standalone ? {} : { X: nextDay(day) },
    sections: [
      { name: "Point", body: standalone ? "One standalone X post for players." : `What shipped on ${day}.` },
      { name: "X", body: thread.join("\n\n---\n\n") },
    ],
  }
}

export function playerItem(day: string, player: Draft["player"], images: Picture[], hashes: string[]): QueueItem | undefined {
  if (!player || typeof player.text !== "string" || !player.text.trim()) return
  const [text] = tagThread([player.text.trim()])
  if (text.length >= 280 || /^(---|## |\[(image|alt): )/m.test(text)) return
  const picture = typeof player.picture === "number" ? images[player.picture - 1] : undefined
  const body = picture ? `${text}\n[image: ${picture.image}]\n[alt: ${picture.alt}]` : text
  return { ...queueItem(day, [body], hashes, true), asset: picture?.image ?? "" }
}

async function main() {
  const day = arg("day") ?? today()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("--day takes YYYY-MM-DD")
  const commits = commitsBetween(chicago(`${day}T00:00`), chicago(`${nextDay(day)}T00:00`))
  const hashes = [...commits.matchAll(/^- ([0-9a-f]{7,})/gm)].map((m) => m[1])
  if (!hashes.length) return console.log(`no commits on ${day}`)
  console.log(`${hashes.length} commits on ${day}`)

  const illustrated = path.join(UPDATES, `update-${us(day)}.md`)
  const images = fs.existsSync(illustrated) ? pictures(fs.readFileSync(illustrated, "utf8")) : []
  const draft = parseObject(await claude(prompt(day, commits, images)))
  const thread = tagThread(draft.thread)
  const post = postMarkdown(day, draft)
  const recap = queueItem(day, thread, hashes)
  const player = playerItem(day, draft.player, images, hashes)
  if (player && fs.existsSync(illustrated)) player.post = `update-${us(day)}`
  if (!player) console.log("Player post skipped:", draft.skipReason || "Missing or invalid standalone copy")

  if (DRY) {
    console.log(`${post}\n## X\n\n${thread.join("\n\n---\n\n")}`)
    if (player) console.log(`\n## Standalone X for players\n\n${player.sections.find((s) => s.name === "X")?.body}`)
  } else {
    fs.writeFileSync(path.join(UPDATES, `shipped-${day}.md`), post)
    writeItem(recap)
    console.log(`content/updates/shipped-${day}.md and content/queue/shipped-${day}.md`)
    if (player) {
      const file = `content/queue/${player.slug}.md`
      if (fs.existsSync(path.join(REPO, file))) console.log(`Kept existing ${file}`)
      else {
        writeItem(player)
        console.log(file)
      }
    }
    await syncQueue()
  }
  if (draft.unlisted?.length) {
    console.log(`Not in handles.json, check each on its official site and add it: ${draft.unlisted.join(", ")}`)
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message ?? e)
    process.exit(1)
  })
}
