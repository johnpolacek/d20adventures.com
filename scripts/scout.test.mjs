import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import test from "node:test"
import assert from "node:assert/strict"
import { parseRun, brief, recentUpdates, recentCredits, failure } from "./scout.mjs"

const now = Date.UTC(2026, 11, 19, 15)
const day = 86400000
const url = (name, age) => `https://x.com/${name}/status/${BigInt(now - age - 1288834974657) << 22n}`
const lead = { kind: "reply", url: url("Maker", day), followers: 1000, replies: 4, likes: 10, why: "Question", draft: "Answer" }
const tool = (name, query) => ({
  type: "tool_call", subtype: "completed",
  tool_call: { function: { result: { success: { name, input: JSON.stringify({ query }) } } } }
})
const log = (leads, profiles = ["maker"], searches = ["solo RPG"]) => [
  { type: "system", model: "grok-4.7-build-fast" },
  ...searches.map(q => tool("x_keyword_search", q)),
  ...profiles.map(q => tool("x_user_search", q)),
  { type: "result", result: "Summary\n" + JSON.stringify({ leads, limits: "" }, null, 2) }
].map(e => JSON.stringify(e)).join("\n")

test("requires real calls and exact profiles, counts, fresh URLs and one pick per person", () => {
  assert.throws(() => parseRun(log([lead], []), [], now), /Missing native/)
  const bad = [
    { followers: 999 }, { replies: null }, { url: url("Else", day) },
    { url: url("Maker", day * 4) }, { url: url("Maker", -day) }, { url: "file:///tmp" }, { draft: "" }
  ]
  const scan = parseRun(log([...bad.map(fields => ({ ...lead, ...fields })), lead, lead]), [], now)
  assert.equal(scan.leads.length, 1)
  assert.equal(scan.leads[0].url, lead.url)
  assert.deepEqual(scan.dropped.map(d => d.reason), [
    "low_followers_or_bad_counts", "low_followers_or_bad_counts", "unverified_profile",
    "too_old_or_future", "too_old_or_future", "invalid_url_or_kind", "bad_why_or_draft", "duplicate_post"
  ])
  assert.match(brief(scan, [], now), /Answer/)
  assert.doesNotMatch(brief(scan, [], now + day * 3), /Answer/)
})

test("watches allow older posts, without drafts", () => {
  const watch = { ...lead, kind: "watch", url: url("Maker", 10 * day) }
  const scan = parseRun(log([watch]), [], now)
  assert.equal(scan.leads[0].draft, "")
  assert.doesNotMatch(brief(scan, [], now + 5 * day), /Maker/)
})

test("RPG builders qualify with 100 followers and a post from the last 14 days", () => {
  const maker = { ...lead, builder: true, followers: 100, url: url("Maker", 10 * day) }
  const scan = parseRun(log([maker]), [], now)
  assert.equal(scan.leads[0].builder, true)
  assert.match(brief(scan, [], now + 3 * day), /Answer/)
  assert.doesNotMatch(brief(scan, [], now + 5 * day), /Answer/)
  for (const fields of [{ followers: 99 }, { url: url("Maker", 15 * day) }, { builder: false }, { builder: "true" }])
    assert.equal(parseRun(log([{ ...maker, ...fields }]), [], now).leads.length, 0)
})

test("prior suggestions, skips and confirmed replies use distinct cooldowns", () => {
  const scan = parseRun(log([lead]), [], now)
  const action = { action: "replied", url: lead.url, time: now }
  const fresh = log([{ ...lead, url: url("MAKER", 1) }])
  assert.doesNotMatch(brief(scan, [action], now), /Answer/)
  assert.equal(parseRun(fresh, [scan], now).leads.length, 0)
  const prior = { ...action, time: now - 8 * day }
  assert.equal(parseRun(fresh, [prior], now).leads.length, 0)
  assert.equal(parseRun(fresh, [{ ...prior, action: "skipped" }], now).leads.length, 1)
  assert.equal(parseRun(log([lead]), [{ ...prior, time: now - 16 * day }], now).leads.length, 0)
})

test("reply drafts count URLs as 23 characters on X", () => {
  const assetUrl = "https://d20adventures.com/settings/realm-of-myr/assets?spell=fireball&view=combat&scene=stones"
  const fits = `${"a".repeat(220)} ${assetUrl}`
  const tooLong = `${"a".repeat(226)} ${assetUrl}`
  assert.equal(parseRun(log([{ ...lead, draft: fits }]), [], now).leads.length, 1)
  assert.equal(parseRun(log([{ ...lead, draft: tooLong }]), [], now).leads.length, 0)
})

test("supports three reply versions (question, tips, best) and renders all three in brief", () => {
  const assetUrl = "https://d20adventures.com/updates/training-an-ai-game-master-on-5e-rules"
  const drafts = {
    question: "I keep dice and HP in code so the story stays honest. Any tips for stopping drift?",
    tips: `Splitting rules into TypeScript and narration into Claude fixed drift for me: ${assetUrl}`,
    best: "Love seeing more solo RPG engines. Keeping rules deterministic saved me a ton of headaches."
  }
  const multi = { kind: "reply", url: url("Maker", day), followers: 1000, replies: 4, likes: 10, why: "Vibe coded RPG", drafts }
  const scan = parseRun(log([multi]), [], now)
  assert.equal(scan.leads.length, 1)
  assert.deepEqual(scan.leads[0].drafts, drafts)
  const md = brief(scan, [], now)
  assert.match(md, /## Reply \[@Maker\]/)
  assert.match(md, /\*\*Question:\*\*\n> I keep dice/)
  assert.match(md, /\*\*Tips:\*\*\n> Splitting rules/)
  assert.match(md, /\*\*Best:\*\*\n> Love seeing/)
  // Missing or over-limit draft in any slot is rejected.
  const badVariants = [
    { ...drafts, best: "" },
    { ...drafts, tips: `${"a".repeat(226)} ${assetUrl}` },
    { question: drafts.question, tips: drafts.tips }
  ]
  for (const bad of badVariants) {
    assert.equal(parseRun(log([{ ...multi, drafts: bad }]), [], now).leads.length, 0)
  }
})

test("recent update context includes credited creators, verified links and 14-day credits", () => {
  const updates = recentUpdates(now)
  assert.equal(updates.length, 2)
  assert.ok(updates.every(update => update.date <= "2026-12-19"))
  assert.ok(updates[0].credits.some(([handle]) => handle === "@MengTo"))
  assert.ok(updates[0].links.includes("https://d20adventures.com/updates/update-12-19-2026"))
  assert.ok(updates[0].links.includes("https://d20adventures.com/settings/realm-of-myr/assets?spell=fireball&view=combat&scene=stones"))
  const credits = recentCredits(now)
  assert.ok(credits.some(([handle, , link]) => handle === "@scottpetrovic" && link.endsWith("/updates/update-12-14-2026")))
  assert.ok(credits.some(([handle]) => handle === "@zeuxcg"))
})

test("caps leads at five replies and three watch accounts", () => {
  const names = Array.from({ length: 10 }, (_, i) => `Maker${i}`)
  const items = [
    ...names.slice(0, 6).map((name, i) => ({ ...lead, url: url(name, day + i) })),
    ...names.slice(6).map((name, i) => ({ ...lead, kind: "watch", url: url(name, day * 5 + i) })),
  ]
  const scan = parseRun(log(items, names.map(n => n.toLowerCase())), [], now)
  assert.equal(scan.leads.filter(l => l.kind === "reply").length, 5)
  assert.equal(scan.leads.filter(l => l.kind === "watch").length, 3)
  assert.deepEqual(scan.dropped.map(d => d.reason), ["over_cap", "over_cap"])
})

test("done closes one pick and triggers exactly one fresh search, even on the same day", t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "scout-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const dir of ["scripts", "content/updates", "docs", ".agents/skills/d20-scout"]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true })
  }
  const cli = path.join(root, "scripts/scout.mjs")
  fs.copyFileSync(new URL("./scout.mjs", import.meta.url), cli)
  fs.writeFileSync(path.join(root, "docs/evaluations.json"), '{"items":[]}')
  fs.writeFileSync(path.join(root, ".agents/skills/d20-scout/x-prompt.md"), "")
  const scout = (...args) => execFileSync(process.execPath, [cli, ...args], {
    env: { PATH: root }, encoding: "utf8", stdio: "pipe"
  })
  const history = () => scout("history").match(/ scan /g)?.length ?? 0
  const fakeSearch = (...names) => {
    const results = names.map((name, i) => ({ ...lead, url: url(name, now - Date.now() + 60000 + i) }))
    fs.writeFileSync(path.join(root, "grok"), "#!/bin/sh\ncat_output='" + log(results, names.length ? names : ["NoMatch"]) + "'\nprintf '%s' \"$cat_output\"\n", { mode: 0o700 })
    return results
  }
  const [first, second] = fakeSearch("First", "Second")
  assert.match(scout(), /@First/)
  assert.match(scout("done"), /Recorded locally done .*First/)
  assert.doesNotMatch(scout("latest"), /@First/)
  assert.match(scout("latest"), /@Second.*#2/)
  assert.throws(() => scout("done", "1"), /No matching open result/)
  assert.equal(history(), 1)
  const [third] = fakeSearch("Third")
  const fresh = scout()
  assert.match(fresh, /@Third.*#1[\s\S]*Still open from earlier[\s\S]*@Second/)
  assert.doesNotMatch(fresh, /@First/)
  assert.equal(scout(), fresh)
  assert.equal(history(), 2)
  assert.match(scout("done", "2"), /Recorded locally done .*Second/)
  fs.writeFileSync(path.join(root, "grok"), "#!/bin/sh\nexit 1\n")
  assert.throws(() => scout(), /Grok Fast failed/)
  fs.writeFileSync(path.join(root, "grok"), "#!/bin/sh\necho 'Retry failed: resource-exhausted: The model is currently at capacity' >&2\nexit 1\n")
  assert.throws(() => scout(), /Grok is busy/)
  assert.equal(history(), 2)
  fakeSearch()
  assert.match(scout(), /@Third.*#1/)
  assert.match(scout("done", third.url + "?s=20"), /Recorded locally done .*Third/)
  assert.doesNotMatch(scout(), /@Third/)
  assert.equal(history(), 4)
  for (const [action, item] of [["replied", first], ["skipped", second]]) {
    scout(action, item.url)
    scout()
  }
  assert.equal(history(), 6)
  // Partial empty scan (fewer than 8 searches or profiles) retries on next run.
  const partialOut = scout()
  assert.match(partialOut, /Partial coverage/)
  assert.match(partialOut, /Run `pnpm scout` for a fresh search\./)
  assert.equal(history(), 7)
  // Full empty scan (8+ searches and 8+ profiles) is cached for the day.
  const eight = Array.from({ length: 8 }, (_, i) => `q${i}`)
  fs.writeFileSync(path.join(root, "grok"), "#!/bin/sh\ncat_output='" + log([], eight, eight) + "'\nprintf '%s' \"$cat_output\"\n", { mode: 0o700 })
  scout()
  assert.equal(history(), 8)
  scout()
  assert.equal(history(), 8)
  // Fresh forces a new scan even when today's full empty scan is cached.
  scout("fresh")
  assert.equal(history(), 9)
})

test("tells a busy model apart from a login failure", () => {
  assert.match(failure({ status: 1, stderr: "Retry failed: resource-exhausted: The model is currently at capacity" }), /Grok is busy/)
  assert.match(failure({ status: 1, stderr: "HTTP 429 Too Many Requests" }), /Grok is busy/)
  assert.match(failure({ status: 1, stderr: "not logged in" }), /Check grok login/)
  assert.equal(failure({ code: "EEXIST" }), "Scout already running.")
  assert.equal(failure(Error("No matching open result.")), "No matching open result.")
})
