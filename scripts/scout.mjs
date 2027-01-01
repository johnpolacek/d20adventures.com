import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = path.resolve(import.meta.dirname, "..")
const inbox = path.join(root, "content/queue/scout")
const file = path.join(inbox, "history.jsonl")
const model = "grok-4.7-build-fast"
const day = 86400000
// People building their own RPGs are few and small, so they get a lower floor and a longer window.
const minFollowers = lead => lead.builder ? 100 : 1000
const maxAge = lead => (lead.kind === "reply" && !lead.builder ? 3 : 14) * day
const chicago = time => new Date(time).toLocaleDateString("en-CA", { timeZone: "America/Chicago" })
const lines = raw => raw.trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
const post = /^https:\/\/x\.com\/(\w{1,15})\/status\/(\d{18,20})$/
const clean = text => typeof text === "string" ? text.replace(/[\x00-\x1f\x7f]/g, " ").trim() : ""
const xLength = text => text.replace(/https?:\/\/\S+/g, "x".repeat(23)).length

function exclusions(events, now) {
  const ids = new Set()
  const handles = new Set(["johnpolacek"])
  for (const event of events) {
    for (const { url } of event.leads ?? [event]) {
      const match = post.exec(url)
      if (!match) continue
      ids.add(match[2])
      if (now - event.time < (event.action === "replied" ? 14 : 7) * day) handles.add(match[1].toLowerCase())
    }
  }
  return { ids, handles }
}

// Count real tool events, not the model's estimate of search coverage.
export function parseRun(raw, events, now) {
  const stream = lines(raw)
  const result = stream.find(e => e.type === "result")
  if (stream.find(e => e.type === "system")?.model !== model || !result || result.is_error)
    throw Error("Grok Fast did not finish. Check grok models and login.")
  const queries = new Set()
  const profiles = new Set()
  for (const e of stream) {
    if (e.type !== "tool_call" || e.subtype !== "completed") continue
    const call = e.tool_call.function?.result?.success
    if (!call?.name?.startsWith("x_")) continue
    const q = JSON.parse(call.input).query?.trim().toLowerCase()
    if (!q) continue
    if (call.name === "x_keyword_search") queries.add(q)
    if (call.name === "x_user_search") profiles.add(q.replace(/^@/, ""))
  }
  if (!queries.size || !profiles.size) throw Error("Missing native X search or profile lookups. No brief saved.")
  const answer = result.result
  const start = answer.search(/\{\s*"(limits|leads)"\s*:/)
  if (start < 0) throw Error("Grok did not return a structured brief.")
  const data = JSON.parse(answer.slice(start, answer.lastIndexOf("}") + 1))
  const { ids, handles } = exclusions(events, now)
  const leads = []
  const dropped = []
  const drop = (url, reason) => dropped.push({ url: typeof url === "string" ? url : "", reason })
  for (const item of data.leads) {
    const { kind, url, followers, likes, replies } = item
    const builder = item.builder === true
    const match = post.exec(url)
    if (!match || !["reply", "watch"].includes(kind)) { drop(url, "invalid_url_or_kind"); continue }
    const [, name, id] = match
    const handle = name.toLowerCase()
    if (ids.has(id)) { drop(url, "duplicate_post"); continue }
    if (handles.has(handle)) { drop(url, "excluded_handle"); continue }
    if (!profiles.has(handle)) { drop(url, "unverified_profile"); continue }
    if (![followers, likes, replies].every(n => Number.isSafeInteger(n) && n >= 0) || followers < minFollowers({ builder })) { drop(url, "low_followers_or_bad_counts"); continue }
    const created = Number(BigInt(id) >> 22n) + 1288834974657
    const reply = kind === "reply"
    if (created > now || now - created > maxAge({ kind, builder })) { drop(url, "too_old_or_future"); continue }
    const why = clean(item.why)
    let draft = ""
    let drafts
    if (reply) {
      if (item.drafts && typeof item.drafts === "object" && !Array.isArray(item.drafts)) {
        const question = clean(item.drafts.question)
        const tips = clean(item.drafts.tips)
        const best = clean(item.drafts.best)
        if (!question || !tips || !best || [question, tips, best].some(d => xLength(d) >= 250)) {
          drop(url, "bad_why_or_draft"); continue
        }
        drafts = { question, tips, best }
      } else {
        draft = clean(item.draft)
        if (!draft || xLength(draft) >= 250) { drop(url, "bad_why_or_draft"); continue }
      }
    }
    if (!why) { drop(url, "bad_why_or_draft"); continue }
    if (leads.filter(l => l.kind === kind).length >= (reply ? 5 : 3)) { drop(url, "over_cap"); continue }
    leads.push({
      kind, name, url, created, followers, likes, replies, why, draft,
      ...(drafts ? { drafts } : {}),
      ...(builder ? { builder } : {})
    })
    handles.add(handle)
    ids.add(id)
  }
  return {
    action: "scan", time: now, searches: queries.size, profiles: profiles.size, limits: clean(data.limits), leads,
    ...(dropped.length ? { dropped } : {})
  }
}

export function recentUpdates(now) {
  const dir = path.join(root, "content/updates")
  const { items } = JSON.parse(fs.readFileSync(path.join(root, "docs/evaluations.json"), "utf8"))
  const updates = []
  for (const name of fs.readdirSync(dir)) {
    if (!/^update-\d\d-\d\d-\d{4}\.md$/.test(name)) continue
    const raw = fs.readFileSync(path.join(dir, name), "utf8")
    const [, front = "", ...rest] = raw.split("---")
    const date = front.match(/^date: (\d{4}-\d\d-\d\d)$/m)?.[1]
    if (!date || date > chicago(now) || /^draft: true/m.test(front)) continue
    const slug = name.slice(0, -3)
    const credits = items.filter(({ credit }) => credit.handle && credit.creditedInUpdates.includes(slug))
      .map(item => [item.credit.handle, item.name])
    const body = rest.join("---").trim()
    const tail = body.split(/\n\n+/).at(-1) ?? ""
    const extract = text => (text.match(/https:\/\/(?:d20adventures\.com\/[^\s)"'>]+|d20bench\.com(?:\/[^\s)"'>]*)?)/g) ?? [])
      .map(u => u.replace(/[.,;:!?]+$/, ""))
    const links = [...new Set([`https://d20adventures.com/updates/${slug}`, ...extract(tail), ...extract(body)])].slice(0, 8)
    updates.push({ date, description: front.match(/^description: (.*)/m)?.[1], links, credits })
  }
  return updates.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2)
}

export function recentCredits(now) {
  const dir = path.join(root, "content/updates")
  const { items } = JSON.parse(fs.readFileSync(path.join(root, "docs/evaluations.json"), "utf8"))
  const cutoff = chicago(now - 14 * day)
  const slugs = []
  for (const name of fs.readdirSync(dir)) {
    if (!/^update-\d\d-\d\d-\d{4}\.md$/.test(name)) continue
    const front = fs.readFileSync(path.join(dir, name), "utf8").split("---")[1] ?? ""
    const date = front.match(/^date: (\d{4}-\d\d-\d\d)$/m)?.[1]
    if (!date || date > chicago(now) || date < cutoff || /^draft: true/m.test(front)) continue
    slugs.push([date, name.slice(0, -3)])
  }
  slugs.sort((a, b) => b[0].localeCompare(a[0]))
  const seen = new Set()
  const out = []
  for (const [, slug] of slugs) {
    for (const item of items) {
      const handle = item.credit?.handle
      if (!handle || !item.credit.creditedInUpdates.includes(slug)) continue
      const key = handle.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push([handle, item.name, `https://d20adventures.com/updates/${slug}`])
    }
  }
  return out
}

function run(events, now) {
  const prompt = fs.readFileSync(path.join(root, ".agents/skills/d20-scout/x-prompt.md"), "utf8")
  const lessonsPath = path.join(root, ".agents/skills/d20-scout/lessons.md")
  const lessons = fs.existsSync(lessonsPath) ? fs.readFileSync(lessonsPath, "utf8").trim() : ""
  const input = [prompt, ...(lessons ? ["Lessons learned building D20 Adventures and D20 Bench:\n" + lessons] : []),
    "Today in Chicago: " + chicago(now), "Recent public updates: " + JSON.stringify(recentUpdates(now)),
    "Recent credited creators (14d): " + JSON.stringify(recentCredits(now)),
    "Exclude handles: " + [...exclusions(events, now).handles].join(", ")].join("\n")
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "d20-scout-"))
  try {
    const raw = execFileSync("grok", [
      "--sandbox", "strict", "--no-memory", "--no-subagents", "--permission-mode", "dontAsk",
      "--disallowed-tools", "run_terminal_cmd,read_file,list_dir,grep,write,search_replace,search_tool,CallMcpTool",
      "--model", model, "--output-format", "stream-json", "--max-turns", "12", "-p", input
    ], { cwd, encoding: "utf8", timeout: 300000, maxBuffer: 12e6, stdio: ["ignore", "pipe", "pipe"],
      env: { HOME: os.homedir(), PATH: process.env.PATH, GROK_BACKEND_SEARCH: "1" } })
    return parseRun(raw, events, Date.now())
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true })
  }
}

const postId = url => url.split("/").at(-1)
const decisions = ["done", "replied", "skipped"]
const refreshPending = events => decisions.includes(events.at(-1)?.action)
const partialEmpty = scan => !!scan && !scan.leads.length && (scan.searches < 8 || scan.profiles < 8)

// Keep the original numbers until the next search, even as individual picks close.
function openPicks(scan, events, now) {
  if (!scan) return []
  const current = events.lastIndexOf(scan)
  const previous = current < 0 ? [] : events.slice(0, current)
  const closedBefore = new Set(previous.filter(e => e.url).map(e => postId(e.url)))
  const closed = new Set(events.filter(e => e.url).map(e => postId(e.url)))
  const picks = new Map()
  const date = chicago(scan.time)
  for (const batch of [scan, ...previous.reverse()]) {
    if (batch.action !== "scan" || chicago(batch.time) !== date) continue
    for (const lead of batch.leads.toSorted((a, b) => a.kind.localeCompare(b.kind))) {
      const id = postId(lead.url)
      if (closedBefore.has(id) || picks.has(id)) continue
      picks.set(id, { ...lead, number: picks.size + 1, earlier: batch !== scan })
    }
  }
  return [...picks.values()].filter(l => !closed.has(postId(l.url)) && now - l.created <= maxAge(l))
}

export function brief(scan, events, now) {
  const out = [`# D20 Scout on ${chicago(scan.time)}`, `${scan.searches} X searches, ${scan.profiles} profile lookups. Drafts only.`]
  if (scan.searches < 8 || scan.profiles < 8) out.push("Partial coverage. Target is eight searches and eight profiles.")

  const open = openPicks(scan, events, now)
  if (!open.some(l => !l.earlier)) out.push("No new open leads.")
  if (refreshPending(events) || partialEmpty(scan)) out.push("Run `pnpm scout` for a fresh search.")
  let earlier = false
  for (const l of open) {
    if (l.earlier && !earlier) out.push("## Still open from earlier")
    earlier = l.earlier
    out.push(`## ${l.drafts || l.draft ? "Reply" : "Watch"} [@${l.name}](https://x.com/${l.name}), ${l.followers.toLocaleString("en-US")} followers · #${l.number}`,
      `[Post from ${chicago(l.created)}](${l.url}), ${l.likes} likes, ${l.replies} replies. ${l.why}`)
    if (l.drafts) {
      out.push(`**Question:**\n> ${l.drafts.question}`, `**Tips:**\n> ${l.drafts.tips}`, `**Best:**\n> ${l.drafts.best}`)
    } else if (l.draft) {
      out.push(`> ${l.draft}`)
    }
  }
  if (open.length) out.push(`Mark @${open[0].name} done with \`pnpm scout done\`. For a specific result use \`pnpm scout done NUMBER\`.`)
  if (scan.limits) out.push(scan.limits.length <= 200 ? scan.limits : "See history.jsonl for search details.")
  return out.join("\n\n") + "\n"
}

function main([command = "run", link, ...note]) {
  fs.mkdirSync(inbox, { recursive: true, mode: 0o700 })
  const events = fs.existsSync(file) ? lines(fs.readFileSync(file, "utf8")) : []
  const time = Date.now()
  let scan = events.findLast(e => e.action === "scan")
  function record(event) {
    fs.appendFileSync(file, JSON.stringify(event) + "\n", { mode: 0o600 })
    events.push(event)
  }
  if (command === "history") {
    for (const e of events.slice(-30)) {
      const links = e.leads?.map(l => l.url).join(" ") || e.url || "No picks"
      console.log(chicago(e.time), e.action, links, e.note ?? "")
    }
    return
  }
  if (decisions.includes(command)) {
    let url = link?.split(/[?#]/)[0]
    if (command === "done") {
      const open = openPicks(scan, events, time)
      const pick = link === undefined ? open[0] : open.find(l =>
        String(l.number) === link || (post.test(url) && postId(l.url) === postId(url)))
      if (!pick) throw Error("No matching open result. Run pnpm scout latest to see what's open.")
      url = pick.url
    }
    if (!post.test(url)) throw Error("Use the original https://x.com/handle/status/id URL.")
    record({ time, action: command, url, note: clean(note.join(" ")) })
    console.log("Recorded locally", command, url)
  } else if (command === "run" || command === "fresh" || command === "--scheduled") {
    if (command === "fresh" || !scan || chicago(scan.time) !== chicago(time) || refreshPending(events) || partialEmpty(scan)) {
      const lock = path.join(inbox, ".running")
      if (fs.existsSync(lock) && time - fs.statSync(lock).mtimeMs > 6 * 60000) fs.unlinkSync(lock)
      fs.writeFileSync(lock, "", { flag: "wx" })
      try {
        scan = run(events, time)
        record(scan)
      } finally {
        fs.unlinkSync(lock)
      }
    }
  } else if (command !== "latest") throw Error("pnpm scout [latest | history | fresh | done [NUMBER|URL] | replied URL | skipped URL]")
  if (!scan) return console.log("No X brief yet.")
  const text = brief(scan, events, Date.now())
  fs.writeFileSync(path.join(inbox, "latest.md"), text, { mode: 0o600 })
  console.log(text)
}

// xAI refuses with resource-exhausted or 429 when the model is at capacity. Login is fine then.
const busy = e => /resource.exhausted|at capacity|\b429\b/i.test(`${e?.stderr ?? ""}\n${e?.stdout ?? ""}`)

export function failure(e) {
  if (e.code === "EEXIST") return "Scout already running."
  if (e.status === undefined && !e.cmd) return e.message
  return busy(e) ? "Grok is busy right now. Retry later with pnpm scout." : "Grok Fast failed. Check grok login and retry."
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let caught
  try {
    main(process.argv.slice(2))
  } catch (e) {
    caught = e
    console.error(failure(e))
    process.exitCode = 1
  }
  if (process.argv[2] === "--scheduled") {
    const best = !process.exitCode && fs.readFileSync(path.join(inbox, "latest.md"), "utf8").match(/^## (Reply|Watch) \[(@\w+)\]/m)
    const body = process.exitCode ? (busy(caught) ? "Grok is busy. Retry later with pnpm scout." : "Search failed. Retry with pnpm scout.")
      : best ? best[1] + " " + best[2] + ". See pnpm scout." : "No new openings today."
    spawnSync("cmux", ["notify", "--title", "D20 Scout", "--body", body], { timeout: 5000 })
  }
}
