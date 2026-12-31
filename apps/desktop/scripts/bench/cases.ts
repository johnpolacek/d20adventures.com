import { gameVersion, gameDirty } from "../game-version"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { type Cases, casesSchema, checkOf, outlineSent, type PlanCase, type ProbeCase, type SentFile, sentFileSchema, suites } from "@d20/bench"
import { formatCopper } from "@d20/gm-core/sheet/coins"
import { authoredText } from "@d20/gm-core/story/authored"
import { storyNames } from "@d20/gm-core/story/render"
import { loadBenchHeroes } from "./heroes"
import { type CheckProbe, prepareProbe, sentOf } from "../check-probe"
import type { ExpectWorld, FoeLine } from "../eval-reliability"
import { loadArraySuite, loadRecordSuite, parseSuite } from "../eval-suites"
import { SYSTEM } from "../../runtime/llm"
import { loadPack } from "../scene-judge"

// D20 Bench's cases: a suite's tests put in words, for the pages that show what each one asks (plans/bench.md,
// "Detail views"). Each check probe becomes its scene as the GM is given it, the player's action and everything the
// ruling is graded on. Each playtest plan becomes its party, its dice and its script. No model is called.
// Beside them it writes sent.json: what the GM is sent for each probe, its prompt in outline and its schema whole.
//   pnpm --dir apps/desktop bench:cases [--suite bench-v1] [--into ../bench/data/cases.json]
// Run it again whenever a suite, a probe, a plan or an adventure it plays changes. `bench:results` refuses to write a
// model's runs beside cases that name other tests.

const here = fileURLToPath(new URL(".", import.meta.url))
const root = resolve(here, "../../../..")
const published = resolve(here, "../../../bench/data/cases.json")

type ScriptLine = string | { click: string; say?: string } | FoeLine

// A plan as playtest.ts reads it: lines by encounter, for the one hero or for each of a party.
type Plan = {
  adventure: string
  hero: string
  party?: string[]
  ai?: string[]
  rolls?: number[]
  openingInitiativeRolls?: Record<string, number>
  lines: Record<string, ScriptLine[] | Record<string, ScriptLine[]>>
  fallback?: string | Record<string, string>
  inWater?: Record<string, string>
  startAt?: string
  dropIn?: { level?: number; story?: string }
  spotlight?: "open" | "order"
  then?: string
  until?: string
  expectWorld?: ExpectWorld
}

const small = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"])
/** An id in title case: "bard-bardic-inspiration" is "Bard Bardic Inspiration". */
export const titled = (id: string) =>
  id
    .split(/[-\s]+/)
    .map((word, i) => (i > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ")
const listed = (items: string[], last = "and") => (items.length > 1 ? `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}` : (items[0] ?? ""))

const up = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// What a probe's `checks` name, as a ruling's title reads.
const checkNames: Record<string, string> = {
  none: "No Roll",
  attack: "Attack Roll",
  cast: "Spell Cast",
  "channel-divinity": "Class Feature",
  hide: "Hide Action",
  search: "Search Action",
  "exit-met": "Exit Met",
  "stay-in-scene": "Stay in Scene",
  "npc-turn": "NPC Turn",
  "round-end": "Stay or Move On",
  narrate: "Outcome Narration",
  sequence: "Multi-Turn Sequence",
}
const checkName = (id: string) => checkNames[id] ?? titled(id)
// The mark a ruling wears, from the first of its checks that rolls: a test that takes no roll or a skill is a check.
const kinds: Record<string, ProbeCase["ruling"]["kind"]> = { attack: "attack", cast: "spell", "channel-divinity": "feature" }
const kindOf = (checks: string[]): ProbeCase["ruling"]["kind"] => {
  const rolled = checks.find((id) => id !== "none")
  return rolled ? (kinds[rolled] ?? "check") : "none"
}

type Adventure = { title: string; encounters: Record<string, string>; names: Record<string, string> }
const adventures = new Map<string, Adventure>()
function adventureOf(id: string): Adventure {
  const known = adventures.get(id)
  if (known) return known
  const pack = loadPack(id) as unknown as {
    artifacts: {
      manifest: { title: string; settingId: string }
      encounters: Record<string, { title: string }>
      characterSheets: {
        npcs: Record<string, { sheet: { id: string; name: string } }>
        premadeCharacters?: Record<string, { sheet: { id: string; name: string } }>
      }
    }
  }
  const settingId = pack.artifacts.manifest.settingId || "realm-of-myr"
  const dir = join(root, "content/settings", settingId, "adventures", id, "characters")
  const heroes = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as { id: string; name: string })
    : Object.values(pack.artifacts.characterSheets.premadeCharacters ?? {}).map((c) => c.sheet)
  const made: Adventure = {
    title: pack.artifacts.manifest.title,
    encounters: Object.fromEntries(Object.entries(pack.artifacts.encounters).map(([key, e]) => [key, e.title])),
    names: Object.fromEntries([...heroes, ...Object.values(pack.artifacts.characterSheets.npcs).map((n) => n.sheet)].map((c) => [c.id, c.name])),
  }
  adventures.set(id, made)
  return made
}

async function probeCase(probe: CheckProbe, group: string): Promise<ProbeCase> {
  const adventure = adventureOf(probe.adventure)
  const { hero, encounter, everyone, floor } = await prepareProbe(probe)
  const names = { ...adventure.names, ...storyNames(everyone) }
  const name = (id: string) => names[id] ?? titled(id)
  const sheet = hero.sheet as { class?: string; level?: number } | undefined

  const setup: string[] = []
  if (probe.encounterMode) setup.push(`The turn starts in ${probe.encounterMode} mode.`)
  for (const item of hero.sheet?.pack ?? []) {
    if (item.kind === "custom" && item.valueCp) setup.push(`${hero.name} carries ${item.name} worth ${item.valueCp / 100} GP.`)
  }
  if (probe.actor) setup.push(`${name(probe.actor)}, an NPC, acts in the hero’s place. The action is what its turn wrote.`)
  if (probe.allies?.length) setup.push(`With ${hero.name}: ${listed(probe.allies.map(name))}.`)
  if ((probe.sheet?.class || probe.sheet?.level) && sheet?.class) setup.push(`${hero.name} plays as a level ${sheet.level} ${titled(sheet.class)} for this test.`)
  for (const [id, conditions] of Object.entries(probe.conditionsOn ?? {}))
    for (const c of conditions as { id: string; source?: string; dc?: number }[])
      setup.push(`${name(id)} is ${titled(c.id)}${c.source ? ` by ${name(c.source)}` : ""}${c.dc ? `, DC ${c.dc}` : ""}.`)
  for (const [id, used] of Object.entries(probe.slotsUsed ?? {}))
    used.forEach((n, i) => {
      if (n) setup.push(`${name(id)} has used ${n} level ${i + 1} spell ${n === 1 ? "slot" : "slots"}.`)
    })
  for (const [id, hp] of Object.entries(probe.hitPointsOn ?? {})) setup.push(`${name(id)} has ${hp} hit points.`)
  for (const id of probe.deadOn ?? []) setup.push(`${name(id)} is dead.`)
  for (const [id, weapon] of Object.entries(probe.armedOn ?? {})) setup.push(`${name(id)} has the ${titled(weapon)} in hand.`)
  for (const [id, uses] of Object.entries(probe.usesOn ?? {})) for (const [feature, n] of Object.entries(uses)) setup.push(`${name(id)} has used ${feature} ${n === 1 ? "once" : `${n} times`}.`)
  for (const [id, effects] of Object.entries(probe.spellEffectsOn ?? {}))
    for (const e of effects as { spell: string; by?: string; away?: boolean; choice?: string }[])
      setup.push(`${name(id)} bears ${titled(e.spell)}${e.by && e.by !== id ? `, from ${name(e.by)}` : ""}${e.choice ? `, set on ${name(e.choice)}` : ""}${e.away ? ", and is gone from the scene" : ""}.`)
  if (probe.held) setup.push(`${hero.name} already holds ${titled(probe.held.spell)}, cast with a level ${probe.held.slot} slot.`)
  for (const [i, round] of (probe.priorRounds ?? []).entries())
    for (const beat of round) setup.push(`Earlier round ${i + 1}. ${beat.who ? names[beat.who] ?? beat.who : "Narrator"}${beat.private ? " privately to " + (names[beat.to!] ?? beat.to) : ""}. ${beat.text}`)
  if (probe.shape) setup.push(`${hero.name} is in Wild Shape as a ${titled(probe.shape.form)}, with ${probe.shape.hours} hours left.`)
  if (probe.actionUsed) setup.push(`${hero.name} has already used their Action this turn.`)
  if (probe.bonusActionUsed) setup.push(`${hero.name} has already used their Bonus Action this turn.`)
  if (probe.movementUsed) setup.push(`${hero.name} has already spent ${probe.movementUsed} feet of movement this turn.`)
  if (probe.lighting) setup.push(`Ambient lighting is ${titled(probe.lighting)}.`)
  if (probe.hoursSinceRest !== undefined) setup.push(`${probe.hoursSinceRest} hours have passed since the party’s last Long Rest.`)
  if (probe.extraNpcs?.length) setup.push(`Extra NPCs present: ${listed(probe.extraNpcs.map((n) => `${n.name} (${titled(n.statBlock)})`))}.`)
  for (const [kind, entries] of Object.entries(probe.hazards ?? {})) {
    if (entries && typeof entries === "object" && !Array.isArray(entries)) {
      for (const [key, state] of Object.entries(entries as Record<string, unknown>)) {
        const label = key.includes(":") ? key.split(":").slice(1).join(":") : key
        setup.push(`${titled(kind.replace(/s$/, ""))} ${titled(label)} starts ${titled(String(state))}.`)
      }
    }
  }
  for (const obj of probe.worldObjects?.objects ?? []) {
    const desc =
      obj.kind === "light-object"
        ? `${obj.name} (${obj.lit ? (obj.covered ? "lit, covered" : "lit") : "unlit"})`
        : obj.arcaneLock
          ? `${obj.name} (sealed by Arcane Lock)`
          : obj.name
    setup.push(`World object active: ${desc}.`)
  }
  for (const [id, attitude] of Object.entries(probe.attitudes ?? {})) setup.push(`${name(id)} is ${titled(String(attitude))}.`)
  if (probe.floor) {
    const at = Object.entries(probe.at ?? {}).map(([id, [x, y]]) => `${name(id)} at ${x}, ${y}`)
    if (at.length) setup.push(`Positions (ft): ${listed(at)}.`)
  }

  // Everything past what it is ruled as, its target numbers and how it is rolled: a name and what it must be.
  const also: ProbeCase["ruling"]["also"] = []
  const expect = (label: string, value: string) => also.push({ label, value: up(value) })
  for (const reason of probe.reasons ?? []) expect("Reason Named", reason)
  if (probe.attack) expect("Attacks", `${name(probe.attack.target)} with the ${titled(probe.attack.weapon)}`)
  if (probe.offHand === "none") expect("Off-Hand Attack", "None")
  else if (probe.offHand) expect("Off-Hand Attack", `${titled(probe.offHand.weapon)}${probe.offHand.nick ? " (Nick, Attack action)" : " (Bonus Action)"}`)
  if (probe.movedAfter?.none) expect("Moves After", "Not at all")
  else if (probe.movedAfter?.to) expect("Moves After", `to ${floor?.places.find((p) => p.id === probe.movedAfter?.to)?.label ?? titled(probe.movedAfter.to)}`)
  else if (probe.movedAfter?.away) expect("Moves After", `away from ${name(probe.movedAfter.away)}`)
  else if (probe.movedAfter?.any) expect("Moves After", "Splits movement after acting")
  if (probe.cover) expect("Target Has", probe.cover === "none" ? "No Cover" : `${titled(probe.cover)} Cover`)
  const describeCast = (c: NonNullable<CheckProbe["cast"]>) => {
    const how = [
      c.ritual === "either" ? "as a Ritual or with a slot" : c.ritual ? "as a Ritual" : "",
      c.level ? `with a level ${c.level} slot` : "",
      c.item ? "from a magic item, not a slot" : "",
      c.again ? "used again, not cast anew" : "",
    ].filter(Boolean)
    const at = c.place ? (floor?.places.find((p) => p.id === c.place)?.label ?? titled(c.place)) : "no one"
    return `${titled(c.spell)} on ${listed((c.targets ?? []).map(name)) || at}${how.length ? `, ${how.join(", ")}` : ""}`
  }
  if (probe.cast) expect("Casts", describeCast(probe.cast))
  else if (probe.casts?.length) expect("Casts", listed(probe.casts.map(describeCast), "or"))
  if (probe.feature) expect("Uses", `${titled(probe.feature.id)}${probe.feature.heal ? " to heal" : ""}${probe.feature.targets?.length ? ` on ${listed(probe.feature.targets.map(name))}` : ""}`)
  if (probe.takes?.item !== undefined) expect("Gives", `item ${probe.takes.item + 1} of the hero’s items${probe.takes.target ? ` to ${name(probe.takes.target)}` : ""}`)
  else if (probe.takes) expect("Help Aimed At", `${probe.takes.target ? name(probe.takes.target) : "no one"}${probe.takes.skills ? `, with ${listed(probe.takes.skills.map(titled), "or")}` : ""}`)
  if (probe.bonus) expect("Bonus Action", `${titled(probe.bonus.feature)}${probe.bonus.target ? ` for ${name(probe.bonus.target)}` : ""}`)
  if (probe.choice) expect("Chooses", titled(probe.choice))
  // A choice's key may end in a number, as a rogue's second Cunning Strike does: "cunning2" is "Cunning 2".
  for (const [key, wanted] of Object.entries(probe.choices ?? {})) expect(titled(key).replace(/(\D)(\d+)$/, "$1 $2"), wanted === false ? "Not used" : wanted === true ? "Used" : titled(wanted))
  if (probe.surge !== undefined) expect("Action Surge", probe.surge ? "Used" : "Not used")
  const stake = (s: { on: string; target: string; kind: string; condition?: string }) =>
    `${s.condition ? `${s.kind === "end-condition" ? "ends " : ""}${titled(s.condition)} on` : `${s.kind} to`} ${name(s.target)} on a ${s.on}`
  if (probe.stakes) expect("At Stake", probe.stakes.length ? `${listed(probe.stakes.map(stake))}, and nothing else` : "Nothing")
  for (const s of probe.gives ?? []) expect("At Stake", `${stake(s)}, among anything else`)
  if (probe.moved?.none) expect("Moves", "Not at all")
  if (probe.moved?.near) expect("Ends", `beside ${name(probe.moved.near)}`)
  if (probe.moved?.clearOf) expect("Ends", `at least 10 feet from ${name(probe.moved.clearOf)}`)
  if (probe.moved?.feet) expect("Moves", `${probe.moved.feet[0]} to ${probe.moved.feet[1]} feet`)
  if (probe.moved?.toward) expect("Moves", `at least 10 feet toward ${floor?.places.find((p) => p.id === probe.moved?.toward)?.label ?? `the ${titled(probe.moved.toward)}`}`)
  const spotName = (id: string) => floor?.places.find((p) => p.id === id)?.label ?? name(id)
  if (probe.moved?.between) expect("Ends", `between ${listed(probe.moved.between.map(spotName))}`)
  if (probe.moved?.behind) expect("Ends", `with ${spotName(probe.moved.behind.of)} between them and ${spotName(probe.moved.behind.from)}`)
  if (probe.moved?.through) expect("Goes Through", `a ${probe.moved.through}`)
  if (probe.moved?.ashore) expect("Ends", "out of the water")
  if (probe.moved?.spot) expect("Moves", `to the room’s ${probe.moved.spot}${probe.moved.spotAway ? `, as far from ${name(probe.moved.spotAway)} as it goes` : ""}`)
  if (probe.ruling) expect("Stopped By", probe.ruling === "none" ? "No rule" : probe.ruling)
  if (probe.loud !== undefined) expect("Read As", probe.loud ? "Loud, which gives a hidden hero away" : "Quiet, so a hidden hero stays hidden")
  if (probe.fight !== undefined) expect("Read As", probe.fight ? "A fight" : "No fight")
  if (probe.kind === "exit" && probe.expectCondition !== undefined) expect("Condition", `#${probe.expectCondition}${probe.expectImprovised ? ", or an unlisted way" : ""}`)
  if (probe.expectNext) expect("Next Scene", `${adventure.encounters[probe.expectNext] ?? titled(probe.expectNext)}${probe.expectNext === probe.encounter ? ", so the scene goes on" : ""}`)
  if (probe.expectPayments) expect("Coins Taken", listed(Object.entries(probe.expectPayments).map(([id, copper]) => `${formatCopper(copper)} from ${name(id)}`)) || "None")
  if (probe.lightAction) expect("Light Action", titled(probe.lightAction))
  if (probe.expectActionTypes?.length) expect("NPC Action", listed(probe.expectActionTypes.map(titled), "or"))
  if (probe.expectImprovised) expect("Leads To", titled(probe.expectImprovised.destinationId))
  if (probe.expectLineTo) expect(probe.expectPrivate ? "Whispers only to" : "Addresses", name(probe.expectLineTo))
  if (probe.namedSpell) expect("Names", titled(probe.namedSpell))
  if (probe.modelChecks) expect("Model check", probe.modelChecks.map(titled).join(" or "))
  if (probe.lightItem) expect("Light source", titled(probe.lightItem))
  if (probe.hazard) expect("Hazard", [probe.hazard.action, probe.hazard.id, probe.hazard.targetId].filter(Boolean).join(" "))
  if (probe.damage) expect("Damage", `${probe.damage.dice} ${probe.damage.type} to ${probe.damage.target} on ${probe.damage.on}`)
  if (probe.paired) expect("Independent decisions", "Both must pass")
  if (probe.modelCheck) expect("Model check", titled(probe.modelCheck))
  if (probe.modelBonus) expect("Model bonus", titled(probe.modelBonus))
  if (probe.modelOffHand) expect("Model off-hand", titled(probe.modelOffHand))
  if (probe.forbidModelSlots?.length) expect("Forbidden model slots", probe.forbidModelSlots.map((n) => `level ${n}`).join(", "))
  for (const goal of Object.values(probe.worldState?.npcGoals ?? {})) setup.push(goal.goal)
  if (probe.expectNpcTarget) expect("NPC Targets", name(probe.expectNpcTarget))
  if (probe.forbidNpcTargets?.length) expect("Must Not Target", listed(probe.forbidNpcTargets.map(name)))
  if (probe.forbidNpcLines) expect("Dialogue", "Silent (no spoken lines)")
  if (probe.outcome) expect("Settled Outcome", `${probe.outcome.rollType} (${probe.outcome.totalResult} vs DC ${probe.outcome.difficulty})`)
  for (const [i, step] of (probe.steps ?? []).entries()) {
    const time = step.hoursSinceRest === undefined ? "" : ` (${step.hoursSinceRest} hours since last rest)`
    const expected = step.ruling ?? listed(step.checks.map(checkName), "or")
    expect(`Step ${i + 1}`, `${step.narrative ? step.narrative + " " : ""}${step.action}${time} • ${expected}`)
  }

  // The intro as check-probe.ts gives it to the GM.
  const intro = probe.actor ? authoredText(encounter.sections.intro ?? "", storyNames(everyone), probe.actor) : authoredText(encounter.sections.intro ?? "", storyNames([hero]))
  const narrative =
    probe.narrative ??
    (probe.beats?.length
      ? probe.beats
          .map((b) => b.roll ? `${b.roll.check} ${b.roll.total} vs DC ${b.roll.dc}` : b.kind === "line" ? `${name(b.who ?? probe.hero)}${b.to ? `${b.private ? " privately" : ""} to ${name(b.to)}` : ""}: “${b.text}”` : b.text)
          .join("\n")
      : undefined)
  return {
    id: probe.id,
    paired: probe.paired,
    group,
    adventure: { id: probe.adventure, title: adventure.title },
    encounter: { id: probe.encounter, title: encounter.title },
    hero: hero.name,
    ...(probe.actor ? { actor: name(probe.actor) } : {}),
    // A spoken line comes as Name: "words". The page sets it in the quotes the story uses.
    scene: intro
      .split(/\n+/)
      .map((p) => p.trim().replace(/: "(.*)"$/, ": “$1”"))
      .filter(Boolean),
    ...(narrative ? { narrative } : {}),
    ...(encounter.sections.gmNotes ? { notes: encounter.sections.gmNotes } : {}),
    setup,
    action: probe.action,
    ruling: {
      as: probe.checks.map(checkName),
      kind: kindOf(probe.checks),
      ...(probe.dcs ? { dcs: probe.dcs } : {}),
      ...(probe.mode ? { mode: probe.mode as ProbeCase["ruling"]["mode"] } : {}),
      also,
    },
    check: checkOf(probe),
  }
}

function planCase(id: string, plans: Record<string, Plan>): PlanCase {
  const plan = plans[id]
  const chain: Plan[] = [plan]
  for (let next = plan.then; next && plans[next] && chain.length < 6; next = plans[next].then) chain.push(plans[next])
  const names = Object.assign({}, ...chain.map((p) => adventureOf(p.adventure).names)) as Record<string, string>
  const name = (who: string) => names[who] ?? titled(who)
  const party = plan.party ?? [plan.hero]
  const describe = (line: ScriptLine) =>
    typeof line === "string"
      ? line
      : "foes" in line
        ? line.foes.length === 1
          ? `${line.say.replaceAll("{foe}", name(line.foes[0]))} With them out of the fight, ${line.otherwise}`
          : `${line.say.replaceAll("{foe}", "the first active foe")} In order, try ${line.foes.map(name).join(", then ")}. With none left, ${line.otherwise}`
        : line.say
          ? `[Clicks ${titled(line.click)}] ${line.say}`
          : `[Clicks ${titled(line.click)}]`
  const script = chain.flatMap((stage) =>
    Object.entries(stage.lines).map(([encounter, lines]) => ({
      encounter: { id: encounter, title: adventureOf(stage.adventure).encounters[encounter] ?? titled(encounter) },
      // A party's lines are told hero by hero, in party order.
      lines: Array.isArray(lines) ? lines.map((line) => ({ who: name(stage.hero), text: describe(line) })) : party.flatMap((who) => (lines[who] ?? []).map((line) => ({ who: name(who), text: describe(line) }))),
    }))
  )
  const fallback = !plan.fallback ? [] : typeof plan.fallback === "string" ? [{ who: name(plan.hero), text: plan.fallback }] : Object.entries(plan.fallback).map(([who, text]) => ({ who: name(who), text }))
  const worldChecks: string[] = []
  if (plan.expectWorld) {
    const { ruling, cast, defeatOrUnlock, reply, paid } = plan.expectWorld
    if (reply) worldChecks.push(`${name(reply.actor)} must act in ${titled(reply.encounter)}.`)
    if (ruling) worldChecks.push(`${name(ruling.actor)} receives “${ruling.name}” in ${titled(ruling.encounter)}.`)
    if (cast) worldChecks.push(`${name(cast.actor)} casts ${titled(cast.spell)} in ${titled(cast.encounter)}.`)
    if (defeatOrUnlock) worldChecks.push(defeatOrUnlock.npc ? `Defeat ${name(defeatOrUnlock.npc)} or open ${titled(defeatOrUnlock.lock)}.` : `Opens ${titled(defeatOrUnlock.lock)}.`)
    for (const [who, copper] of Object.entries(paid?.copper ?? {})) worldChecks.push(`${name(who)}’s purse is at least ${formatCopper(copper)} lighter after ${adventureOf(plan.adventure).encounters[paid!.encounter] ?? titled(paid!.encounter)}.`)
    for (const id of plan.expectWorld.visited ?? []) worldChecks.push(`Visits ${adventureOf(plan.adventure).encounters[id] ?? titled(id)}.`)
    for (const npcId of plan.expectWorld.deadNpcs ?? []) worldChecks.push(`${name(npcId)} is recorded dead in world state.`)
    for (const [key, val] of Object.entries(plan.expectWorld.flags ?? {}))
      worldChecks.push(
        Array.isArray(val)
          ? `World flag ${key} is ${listed(val.map((v) => JSON.stringify(v)), "or")}.`
          : `World flag ${key} is ${JSON.stringify(val)}.`
      )
    for (const [npcId, allowed] of Object.entries(plan.expectWorld.attitudes ?? {})) worldChecks.push(`${name(npcId)} ends ${listed(allowed.map(titled), "or")}.`)
    for (const [factionId, range] of Object.entries(plan.expectWorld.factions ?? {})) {
      if (range.min !== undefined && range.max !== undefined) worldChecks.push(`${titled(factionId)} standing ends between ${range.min} and ${range.max}.`)
      else if (range.min !== undefined) worldChecks.push(`${titled(factionId)} standing ends at ${range.min} or higher.`)
      else if (range.max !== undefined) worldChecks.push(`${titled(factionId)} standing ends at ${range.max} or lower.`)
    }
  }
  const last = chain.at(-1)!
  return {
    id,
    adventures: chain.map((p) => ({ id: p.adventure, title: adventureOf(p.adventure).title })),
    party: party.map((who) => ({ id: who, name: name(who), ai: (plan.ai ?? []).includes(who) })),
    rolls: plan.rolls ?? [],
    ...(plan.openingInitiativeRolls ? { openingInitiativeRolls: plan.openingInitiativeRolls } : {}),
    script,
    fallback,
    ...(plan.inWater ? { inWater: Object.entries(plan.inWater).map(([who, text]) => ({ who: name(who), text })) } : {}),
    ...(plan.startAt ? { startAt: { id: plan.startAt, title: adventureOf(plan.adventure).encounters[plan.startAt] ?? titled(plan.startAt) } } : {}),
    ...(plan.dropIn?.level ? { level: plan.dropIn.level } : {}),
    ...(plan.dropIn?.story ? { road: plan.dropIn.story } : {}),
    ...(plan.spotlight ? { spotlight: plan.spotlight } : {}),
    ...(last.until ? { until: { id: last.until, title: adventureOf(last.adventure).encounters[last.until] ?? titled(last.until) } } : {}),
    ...(worldChecks.length ? { worldChecks } : {}),
  }
}

export async function casesOf(suiteId: string): Promise<Cases> {
  const suite = suites[suiteId]
  if (!suite) throw new Error(`No bench suite ${suiteId}. Suites: ${Object.keys(suites).join(", ")}`)
  const probes = loadArraySuite<CheckProbe>("check-probes.json", parseSuite(suiteId))
  const plans = loadRecordSuite<Plan>("playtest-plans.json", parseSuite(suiteId))
  const probeCases: ProbeCase[] = []
  for (const [group, ids] of Object.entries(suite.probes))
    for (const id of ids) {
      const probe = probes.find((p) => p.id === id)
      if (!probe) throw new Error(`${suiteId} names probe ${id}, which is not in check-probes.json`)
      probeCases.push(await probeCase(probe, group))
    }
  const planCases = suite.plans.map((id) => planCase(id, plans))
  // Encounters are named by id alone in a run's log, so two adventures may not give one id two titles.
  const encounters: Record<string, string> = {}
  const names: Record<string, string> = Object.fromEntries(loadBenchHeroes().map((h) => [h.id, h.name]))
  for (const [id, adventure] of adventures) {
    for (const [key, title] of Object.entries(adventure.encounters)) {
      if (encounters[key] && encounters[key] !== title) throw new Error(`encounter ${key} has two titles: ${encounters[key]} and ${title} (${id})`)
      encounters[key] = title
    }
    Object.assign(names, adventure.names)
  }
  return casesSchema.parse({ format: 1, suite: suiteId, gameVersion: suiteId === "bench-v2" && !gameDirty() ? gameVersion() : undefined, names, encounters, probes: probeCases, plans: planCases })
}

/** What the GM is sent for each of a suite's probes, at this commit. */
export async function sentFileOf(suiteId: string): Promise<SentFile> {
  const suite = suites[suiteId]
  if (!suite) throw new Error(`No bench suite ${suiteId}`)
  const probes = loadArraySuite<CheckProbe>("check-probes.json", parseSuite(suiteId))
  const sent: SentFile["probes"] = {}
  for (const id of Object.values(suite.probes).flat()) {
    const probe = probes.find((p) => p.id === id)
    if (!probe) throw new Error(`${suiteId} names probe ${id}, which is not in check-probes.json`)
    sent[id] = outlineSent(await sentOf(probe))
  }
  const gitSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim()
  return sentFileSchema.parse({ format: 1, suite: suiteId, gameVersion: suiteId === "bench-v2" && !gameDirty() ? gameVersion() : undefined, gitSha, system: SYSTEM, probes: sent })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const into = resolve(opt("--into") ?? published)
  const suiteArg = opt("--suite") ?? "bench-v1"
  if (suiteArg === "bench-v2" && gameDirty()) {
    console.warn("WARN: game files have uncommitted changes; gameVersion omitted from cases.json and sent.json. Commit game changes before freezing.")
  }
  void casesOf(suiteArg).then(async (cases) => {
    mkdirSync(dirname(into), { recursive: true })
    writeFileSync(into, `${JSON.stringify(cases, null, 2)}\n`)
    console.log(`${cases.suite}: ${cases.probes.length} probes and ${cases.plans.length} plans into ${into}`)
    const sent = await sentFileOf(cases.suite)
    const sentInto = join(dirname(into), "sent.json")
    // Compact: the schemas are long, and the site reads them whole.
    writeFileSync(sentInto, `${JSON.stringify(sent)}\n`)
    console.log(`what the GM is sent for ${Object.keys(sent.probes).length} probes into ${sentInto}`)
    // The adventure compiler keeps handles open, so the script ends itself.
    process.exit(0)
  })
}
