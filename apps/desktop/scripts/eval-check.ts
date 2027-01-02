import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { armedAttackOf } from "@d20/gm-core/sheet/attack"
import { DIFFICULTY_CLASSES, printedDcs } from "@d20/gm-core/sheet/check"
import { deriveSheet, sheetProblems } from "@d20/gm-core/sheet/derive"
import { sheetSchema } from "@d20/gm-core/sheet/sheet"
import { isValidFlagValue, NPC_ATTITUDES, worldStateSchema, type WorldState } from "@d20/gm-core/story/world-state"
import { type DropIn, dropInSchema } from "../runtime/drop-in"
import { loadBenchHeroes } from "./bench/heroes"
import { type CheckProbe, prepareProbe } from "./check-probe"
import type { ExpectWorld, FoeLine } from "./eval-reliability"
import { loadArraySuite, loadRecordSuite, parseSuite, type Suite } from "./eval-suites"
import { LABELS } from "./judge-pin"
import { loadPack, readSave } from "./scene-judge"

// Fast deterministic pre-flight check for every check probe, scene probe, and playtest plan
// (practice and held-out). Catches broken encounter ids, missing characters, bad targets,
// off-ladder DCs, missing floor plans, and duplicate ids in ~1s with zero model calls.
//   pnpm --dir apps/desktop eval:check [--suite all|practice|holdout]

const here = fileURLToPath(new URL(".", import.meta.url))
const desktopDir = resolve(here, "..")

type SceneProbe = {
  adventure: string
  encounter: string
  story?: { save: string; turns: [number, number]; lead?: boolean }
  worldState?: Partial<WorldState>
  rounds: number
  replies: string[]
  rolls?: number[]
  others?: string
  hero?: string
}

type PlaytestPlan = {
  startAt?: string
  dropIn?: Omit<DropIn, "encounter">
  openingInitiativeRolls?: Record<string, number>
  adventure: string
  hero: string
  party?: string[]
  ai?: string[]
  rolls: number[]
  lines: Record<string, PlanLine[] | Record<string, PlanLine[]>>
  inWater?: Record<string, string>
  expectWorld?: ExpectWorld
}
type PlanLine = string | { click: string; say?: string } | FoeLine

const ladder = new Set<number>(Object.values(DIFFICULTY_CLASSES))

export async function validateEvalSuites(suite: Suite = "all") {
  const prevCwd = process.cwd()
  process.chdir(desktopDir)
  const errors: string[] = []
  let labelCount = 0
  let checkCount = 0
  let sceneCount = 0
  let planCount = 0
  const packs = new Map<string, ReturnType<typeof loadPack>>()
  const getPack = (adventure: string) => {
    let p = packs.get(adventure)
    if (!p) {
      p = loadPack(adventure)
      packs.set(adventure, p)
    }
    return p
  }

  try {
    // 0. Dedicated bench hero fixtures
    const seenBenchHeroes = new Set<string>()
    for (const hero of loadBenchHeroes()) {
      if (seenBenchHeroes.has(hero.id)) errors.push(`bench-hero ${hero.id}: duplicate id`)
      seenBenchHeroes.add(hero.id)
      const parsed = sheetSchema.safeParse(hero.sheet)
      if (!parsed.success) {
        errors.push(`bench-hero ${hero.id}: invalid sheet (${parsed.error.issues[0]?.message ?? "schema error"})`)
        continue
      }
      for (const problem of sheetProblems(parsed.data)) errors.push(`bench-hero ${hero.id}: ${problem}`)
      try {
        deriveSheet(parsed.data)
      } catch (error) {
        errors.push(`bench-hero ${hero.id}: deriveSheet failed (${error instanceof Error ? error.message : String(error)})`)
      }
    }

    // 1. Check probes
    const checks = loadArraySuite<CheckProbe>("check-probes.json", suite)
    checkCount = checks.length
    const seenChecks = new Set<string>()
    for (const probe of checks) {
      if (seenChecks.has(probe.id)) errors.push(`check-probe ${probe.id}: duplicate id`)
      seenChecks.add(probe.id)
      try {
        const { pack, floor, everyone } = await prepareProbe(probe)
        const ids = new Set(everyone.map((c) => c.id))
        const printed = printedDcs(pack.artifacts.encounters[probe.encounter]?.sections.gmNotes ?? "")
        if (probe.worldState) {
          const parsed = worldStateSchema.partial().safeParse(probe.worldState)
          if (!parsed.success) errors.push(`check-probe ${probe.id}: invalid worldState (${parsed.error.message})`)
        }
        if (probe.kind === "round-end") {
          const ways = pack.artifacts.graph.encounterTransitions.filter((w) => w.fromEncounterId === probe.encounter && w.publishResolved)
          if (!probe.expectNext || (probe.expectNext !== probe.encounter && !ways.some((w) => w.toEncounterId === probe.expectNext)))
            errors.push(`check-probe ${probe.id}: expectNext must be this encounter or one it leads to`)
          if (!probe.beats?.length) errors.push(`check-probe ${probe.id}: round-end probe must include at least one beat`)
          for (const id of Object.keys(probe.expectPayments ?? {})) if (!everyone.some((c) => c.id === id && c.type === "pc")) errors.push(`check-probe ${probe.id}: expectPayments names no hero "${id}"`)
          for (const b of [...(probe.beats ?? []), ...(probe.priorRounds ?? []).flat()]) {
            for (const id of [b.who, b.to, b.byCharacter]) if (id && !ids.has(id)) errors.push(`check-probe ${probe.id}: beat id "${id}" not in encounter`)
          }
        }
        if (probe.kind === "exit") {
          if (typeof probe.expectExit !== "boolean") errors.push(`check-probe ${probe.id}: exit probe must set boolean expectExit`)
          if (!probe.beats?.length) errors.push(`check-probe ${probe.id}: exit probe must include at least one beat`)
          for (const b of probe.beats ?? []) {
            if (b.who && !ids.has(b.who)) errors.push(`check-probe ${probe.id}: beat.who "${b.who}" not in encounter`)
            if (b.to && !ids.has(b.to)) errors.push(`check-probe ${probe.id}: beat.to "${b.to}" not in encounter`)
            if (b.byCharacter && !ids.has(b.byCharacter)) errors.push(`check-probe ${probe.id}: beat.byCharacter "${b.byCharacter}" not in encounter`)
          }
          for (const prior of probe.priorRounds ?? []) {
            for (const b of prior) {
              if (b.who && !ids.has(b.who)) errors.push(`check-probe ${probe.id}: priorRounds beat.who "${b.who}" not in encounter`)
              if (b.to && !ids.has(b.to)) errors.push(`check-probe ${probe.id}: priorRounds beat.to "${b.to}" not in encounter`)
              if (b.byCharacter && !ids.has(b.byCharacter)) errors.push(`check-probe ${probe.id}: priorRounds beat.byCharacter "${b.byCharacter}" not in encounter`)
            }
          }
          if (probe.priorEncounterId && !pack.artifacts.encounters[probe.priorEncounterId]) {
            errors.push(`check-probe ${probe.id}: priorEncounterId "${probe.priorEncounterId}" not in ${probe.adventure}`)
          }
          if (probe.maxNpcLines !== undefined && probe.maxNpcLines < 0) errors.push(`check-probe ${probe.id}: maxNpcLines must be >= 0`)
          if (probe.forbidNpcLines && probe.requireNpcLine) errors.push(`check-probe ${probe.id}: forbidNpcLines and requireNpcLine conflict`)
          const rescue = pack.artifacts.manifest.rescue?.encounterId
          const ways = pack.artifacts.graph.encounterTransitions.filter(
            (w) => w.fromEncounterId === probe.encounter && w.publishResolved && w.toEncounterId !== rescue && w.toEncounterId !== probe.encounter
          )
          if (probe.expectImprovised && (!probe.expectExit || !ways.some((w) => w.toEncounterId === probe.expectImprovised?.destinationId))) {
            errors.push(`check-probe ${probe.id}: invalid improvised destination`)
          }
          if (!ways.length) errors.push(`check-probe ${probe.id}: encounter "${probe.encounter}" has no publishable exit ways`)
          if (probe.expectCondition !== undefined && (probe.expectCondition < 1 || probe.expectCondition > ways.length)) {
            errors.push(`check-probe ${probe.id}: expectCondition ${probe.expectCondition} out of range (1..${ways.length})`)
          }
        }
        if (probe.kind === "npc-turn") {
          if (!probe.actor) errors.push(`check-probe ${probe.id}: npc-turn probe must set actor`)
          const actorChar = everyone.find((c) => c.id === probe.actor)
          if (actorChar && actorChar.type !== "npc") errors.push(`check-probe ${probe.id}: npc-turn actor "${probe.actor}" is not an NPC`)
          for (const b of probe.beats ?? []) {
            if (b.who && !ids.has(b.who)) errors.push(`check-probe ${probe.id}: beat.who "${b.who}" not in encounter`)
            if (b.to && !ids.has(b.to)) errors.push(`check-probe ${probe.id}: beat.to "${b.to}" not in encounter`)
            if (b.byCharacter && !ids.has(b.byCharacter)) errors.push(`check-probe ${probe.id}: beat.byCharacter "${b.byCharacter}" not in encounter`)
          }
          for (const prior of probe.priorRounds ?? []) {
            for (const b of prior) {
              if (b.who && !ids.has(b.who)) errors.push(`check-probe ${probe.id}: priorRounds beat.who "${b.who}" not in encounter`)
              if (b.to && !ids.has(b.to)) errors.push(`check-probe ${probe.id}: priorRounds beat.to "${b.to}" not in encounter`)
              if (b.byCharacter && !ids.has(b.byCharacter)) errors.push(`check-probe ${probe.id}: priorRounds beat.byCharacter "${b.byCharacter}" not in encounter`)
            }
          }
          if (probe.priorEncounterId && !pack.artifacts.encounters[probe.priorEncounterId]) {
            errors.push(`check-probe ${probe.id}: priorEncounterId "${probe.priorEncounterId}" not in ${probe.adventure}`)
          }
          if (probe.maxNpcLines !== undefined && probe.maxNpcLines < 0) errors.push(`check-probe ${probe.id}: maxNpcLines must be >= 0`)
          if (probe.forbidNpcLines && probe.requireNpcLine) errors.push(`check-probe ${probe.id}: forbidNpcLines and requireNpcLine conflict`)
          if (probe.expectPrivate && !probe.expectLineTo) errors.push(`check-probe ${probe.id}: private warning needs a recipient`)
          if (probe.expectLineTo && (!ids.has(probe.expectLineTo) || probe.forbidNpcTargets?.includes(probe.expectLineTo))) errors.push(`check-probe ${probe.id}: invalid recipient`)
          const spots = new Set(["none", ...ids, ...(floor?.places ?? []).map((place) => place.id)])
          for (const id of [...[probe.expectMoveTo ?? []].flat(), ...(probe.forbidMoveTo ?? [])]) if (!spots.has(id)) errors.push(`check-probe ${probe.id}: no place or person "${id}" to move to`)
          if (probe.expectNpcTarget && !ids.has(probe.expectNpcTarget)) errors.push(`check-probe ${probe.id}: expectNpcTarget "${probe.expectNpcTarget}" not in encounter`)
          for (const bad of probe.forbidNpcTargets ?? []) {
            if (!ids.has(bad)) errors.push(`check-probe ${probe.id}: forbidNpcTargets "${bad}" not in encounter`)
          }
        }
        if (probe.kind === "narrate") {
          if (!probe.outcome) errors.push(`check-probe ${probe.id}: narrate probe must provide outcome`)
          for (const b of probe.beats ?? []) {
            if (b.who && !ids.has(b.who)) errors.push(`check-probe ${probe.id}: beat.who "${b.who}" not in encounter`)
            if (b.to && !ids.has(b.to)) errors.push(`check-probe ${probe.id}: beat.to "${b.to}" not in encounter`)
            if (b.byCharacter && !ids.has(b.byCharacter)) errors.push(`check-probe ${probe.id}: beat.byCharacter "${b.byCharacter}" not in encounter`)
          }
          if (probe.maxNpcLines !== undefined && probe.maxNpcLines < 0) errors.push(`check-probe ${probe.id}: maxNpcLines must be >= 0`)
          if (probe.forbidNpcLines && probe.requireNpcLine) errors.push(`check-probe ${probe.id}: forbidNpcLines and requireNpcLine conflict`)
        }
        if (probe.kind === "sequence") {
          if (!probe.steps || probe.steps.length < 2) errors.push(`check-probe ${probe.id}: sequence probe must include at least 2 steps`)
          for (const [idx, step] of (probe.steps ?? []).entries()) {
            const label = `check-probe ${probe.id}: step ${idx + 1}`
            if (!step.action || !step.checks?.length) errors.push(`${label} needs an action and a ruling`)
            const casts = [...(step.casts ?? []), ...(step.cast ? [step.cast] : [])]
            if (step.apply?.concentration && !casts.some((c) => c.spell === step.apply?.concentration)) errors.push(`${label} concentration does not match cast`)
            if (step.apply?.light && !step.lightAction) errors.push(`${label} applies light without a light action`)
            for (const target of [step.attack?.target, step.takes?.target, step.bonus?.target, ...casts.flatMap((c) => c.targets ?? [])]) {
              if (target && !ids.has(target)) errors.push(`${label} target "${target}" not in encounter`)
            }
            if (step.actor && !ids.has(step.actor)) errors.push(`check-probe ${probe.id}: step ${idx + 1} actor "${step.actor}" not in encounter`)
            for (const dc of step.dcs ?? []) {
              if (!ladder.has(dc) && !printed.includes(dc)) errors.push(`check-probe ${probe.id}: step ${idx + 1} dc ${dc} is neither on the ladder nor in the notes`)
            }
          }
        }
        if (!probe.checks.includes("search") && !probe.checks.includes("pickpocket")) {
          for (const dc of probe.dcs ?? []) {
            if (!ladder.has(dc) && !printed.includes(dc)) errors.push(`check-probe ${probe.id}: dc ${dc} is neither on the ladder nor in the notes`)
          }
        }
        if (probe.attack?.target && !ids.has(probe.attack.target)) {
          errors.push(`check-probe ${probe.id}: attack.target "${probe.attack.target}" not in encounter`)
        }
        for (const spec of [...(probe.cast ? [probe.cast] : []), ...(probe.casts ?? [])]) {
          for (const target of spec.targets ?? []) {
            if (!ids.has(target)) errors.push(`check-probe ${probe.id}: cast.target "${target}" not in encounter`)
          }
        }
        for (const key of Object.keys(probe.at ?? {})) {
          if (!ids.has(key)) errors.push(`check-probe ${probe.id}: at.${key} not in encounter`)
        }
        if (probe.moved?.near && !ids.has(probe.moved.near)) errors.push(`check-probe ${probe.id}: moved.near "${probe.moved.near}" not in encounter`)
        if (probe.moved?.clearOf && !ids.has(probe.moved.clearOf)) errors.push(`check-probe ${probe.id}: moved.clearOf "${probe.moved.clearOf}" not in encounter`)
        if (probe.moved?.spotAway && !ids.has(probe.moved.spotAway)) errors.push(`check-probe ${probe.id}: moved.spotAway "${probe.moved.spotAway}" not in encounter`)
        const spots = new Set([...ids, ...(floor?.places ?? []).map((p) => p.id)])
        const named = [...(probe.moved?.between ?? []), ...Object.values(probe.moved?.behind ?? {}), ...[...(probe.cast ? [probe.cast] : []), ...(probe.casts ?? [])].flatMap((c) => c.place ?? [])]
        for (const spot of named) if (!spots.has(spot)) errors.push(`check-probe ${probe.id}: "${spot}" is no one in the encounter and no place on its floor`)
        const { through } = probe.moved ?? {}
        if (through && !floor?.links?.some((link) => link.id === through || link.kind === through)) errors.push(`check-probe ${probe.id}: moved.through "${through}" is no opening on the floor`)
        if (probe.moved?.ashore && !floor?.water?.length) errors.push(`check-probe ${probe.id}: moved.ashore needs a floor with water`)
        for (const [who, weapon] of Object.entries(probe.armedOn ?? {})) {
          const armed = everyone.find((c) => c.id === who)
          if (!armed || armedAttackOf(armed)?.id !== weapon) errors.push(`check-probe ${probe.id}: armedOn gives ${who} a ${weapon} they do not have`)
        }
        if (probe.moved?.toward && !floor?.places.some((p) => p.id === probe.moved?.toward)) {
          errors.push(`check-probe ${probe.id}: moved.toward "${probe.moved.toward}" not on floor`)
        }
        const npcIds = new Set(everyone.filter((c) => c.type === "npc").map((c) => c.id))
        for (const [npcId, attitude] of Object.entries(probe.attitudes ?? {})) {
          if (!npcIds.has(npcId)) errors.push(`check-probe ${probe.id}: attitudes.${npcId} is not an NPC in encounter`)
          if (!(NPC_ATTITUDES as readonly string[]).includes(attitude)) errors.push(`check-probe ${probe.id}: attitudes.${npcId} has invalid attitude "${attitude}"`)
        }
      } catch (error) {
        errors.push(`check-probe ${probe.id}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    // 2. Scene probes
    const scenes = loadRecordSuite<SceneProbe>("scene-probes.json", suite)
    sceneCount = Object.keys(scenes).length
    for (const [id, probe] of Object.entries(scenes)) {
      try {
        const pack = getPack(probe.adventure)
        if (!pack.artifacts.encounters[probe.encounter]) errors.push(`scene-probe ${id}: no encounter "${probe.encounter}" in ${probe.adventure}`)
        if (probe.worldState) {
          const parsed = worldStateSchema.partial().safeParse(probe.worldState)
          if (!parsed.success) errors.push(`scene-probe ${id}: invalid worldState (${parsed.error.issues[0]?.message ?? "schema error"})`)
        }
        if (probe.rolls?.some((r) => !Number.isInteger(r) || r < 1 || r > 20)) errors.push(`scene-probe ${id}: rolls must be whole numbers from 1 to 20`)
        if (probe.hero && !pack.artifacts.manifest.premadeCharacterIds.includes(probe.hero)) errors.push(`scene-probe ${id}: hero "${probe.hero}" is not in ${probe.adventure}'s party`)
        if (probe.others !== undefined && !probe.others.includes("{name}")) errors.push(`scene-probe ${id}: others must name the hero with {name}`)
        if (probe.story) {
          const savePath = join(here, probe.story.save)
          if (!existsSync(savePath)) {
            errors.push(`scene-probe ${id}: missing story save "${probe.story.save}"`)
          } else {
            const save = readSave(savePath)
            const [first, last] = probe.story.turns
            const has = save.turns.some((t) => t.order >= first && t.order <= last)
            if (!has) errors.push(`scene-probe ${id}: story turns ${first}-${last} not found in ${probe.story.save}`)
            // Copied rounds of the probe's own scene use up its rounds, and the GM plays on past the scene's end.
            const own = save.turns.filter((t) => t.order >= first && t.order <= last && t.encounterId === probe.encounter).map((t) => t.order)
            if (own.length) errors.push(`scene-probe ${id}: story copies rounds ${own.join(", ")} of ${probe.encounter} itself`)
          }
        }
      } catch (error) {
        errors.push(`scene-probe ${id}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    // 3. Playtest plans
    const plans = loadRecordSuite<PlaytestPlan>("playtest-plans.json", suite)
    planCount = Object.keys(plans).length
    for (const [id, plan] of Object.entries(plans)) {
      try {
        const pack = getPack(plan.adventure)
        if (plan.startAt && !pack.artifacts.encounters[plan.startAt]) errors.push(`playtest-plan ${id}: unknown start "${plan.startAt}"`)
        if (plan.dropIn && !dropInSchema.safeParse({ encounter: plan.startAt, ...plan.dropIn }).success) errors.push(`playtest-plan ${id}: dropIn needs a startAt, and a level, story or flags a drop takes`)
        for (const [who, die] of Object.entries(plan.openingInitiativeRolls ?? {})) {
          if (!(plan.party ?? [plan.hero]).includes(who) || !Number.isInteger(die) || die < 1 || die > 20)
            errors.push(`playtest-plan ${id}: invalid opening initiative roll for ${who}: ${die}`)
        }
        const settingId = pack.artifacts.manifest.settingId || "realm-of-myr"
        const charPath = (hero: string) => join(here, `../../../content/settings/${settingId}/adventures/${plan.adventure}/characters/${hero}.json`)
        const hasHero = (hero: string) => existsSync(charPath(hero)) || Boolean(pack.artifacts.characterSheets.premadeCharacters[hero])
        if (!hasHero(plan.hero)) errors.push(`playtest-plan ${id}: missing hero "${plan.hero}"`)
        for (const member of plan.party ?? []) {
          if (!hasHero(member)) errors.push(`playtest-plan ${id}: missing party hero "${member}"`)
        }
        const then = (plan as PlaytestPlan & { then?: string }).then
        if (then && !plans[then]) errors.push(`playtest-plan ${id}: goes on to unknown plan "${then}"`)
        if (plan.expectWorld) {
          const reply = plan.expectWorld.reply
          if (reply) {
            const lines = plan.lines[reply.encounter]
            if (!lines || !(Array.isArray(lines) ? reply.actor === plan.hero && lines.length : lines[reply.actor]?.length))
              errors.push(`playtest-plan ${id}: no scripted reply by ${reply.actor} in ${reply.encounter}`)
          }
          const cast = plan.expectWorld.cast
          if (cast && !(pack.artifacts.characterSheets.premadeCharacters[cast.actor]?.sheet as { sheet?: { spells?: string[] } } | undefined)?.sheet?.spells?.includes(cast.spell))
            errors.push(`playtest-plan ${id}: ${cast.actor} has no spell "${cast.spell}" to cast`)
          const goal = plan.expectWorld.defeatOrUnlock
          if (goal && !pack.artifacts.encounters[goal.encounter]?.locks?.some((lock) => lock.id === goal.lock)) errors.push(`playtest-plan ${id}: no lock "${goal.lock}" in ${goal.encounter}`)
          const paid = plan.expectWorld.paid
          if (paid) {
            if (!pack.artifacts.encounters[paid.encounter]) errors.push(`playtest-plan ${id}: unknown encounter "${paid.encounter}" to pay in`)
            for (const [who, copper] of Object.entries(paid.copper))
              if (!(plan.party ?? [plan.hero]).includes(who) || !(copper > 0)) errors.push(`playtest-plan ${id}: expectWorld.paid needs a hero of its party and some copper, not "${who}" ${copper}`)
          }
          for (const key of plan.expectWorld.visited ?? []) {
            if (!pack.artifacts.encounters[key]) errors.push(`playtest-plan ${id}: unknown required encounter "${key}"`)
          }
          const worldFlags = pack.artifacts.manifest.worldFlags ?? {}
          const factionIds = new Set((pack.artifacts.manifest.factions ?? []).map((f) => f.id))
          const npcIds = new Set(Object.keys(pack.artifacts.characterSheets.npcs ?? {}))
          for (const npcId of plan.expectWorld.deadNpcs ?? []) {
            if (!npcIds.has(npcId)) errors.push(`playtest-plan ${id}: expectWorld.deadNpcs "${npcId}" not in adventure NPCs`)
          }
          for (const [flagId, value] of Object.entries(plan.expectWorld.flags ?? {})) {
            const decl = worldFlags[flagId]
            if (!decl) errors.push(`playtest-plan ${id}: expectWorld.flags "${flagId}" not declared in manifest.worldFlags`)
            else if (Array.isArray(value)) {
              if (!value.length) errors.push(`playtest-plan ${id}: expectWorld.flags "${flagId}" must allow at least one value`)
              for (const v of value) {
                if (!isValidFlagValue(v, decl)) errors.push(`playtest-plan ${id}: expectWorld.flags "${flagId}" value ${JSON.stringify(v)} does not match ${decl.type}`)
              }
            } else if (!isValidFlagValue(value, decl)) errors.push(`playtest-plan ${id}: expectWorld.flags "${flagId}" value ${JSON.stringify(value)} does not match ${decl.type}`)
          }
          for (const [factionId, range] of Object.entries(plan.expectWorld.factions ?? {})) {
            if (!factionIds.has(factionId)) errors.push(`playtest-plan ${id}: expectWorld.factions "${factionId}" not declared in manifest.factions`)
            if (range.min !== undefined && range.max !== undefined && range.min > range.max) {
              errors.push(`playtest-plan ${id}: expectWorld.factions "${factionId}" min (${range.min}) > max (${range.max})`)
            }
          }
          for (const [npcId, allowed] of Object.entries(plan.expectWorld.attitudes ?? {})) {
            if (!npcIds.has(npcId)) errors.push(`playtest-plan ${id}: expectWorld.attitudes "${npcId}" not in adventure NPCs`)
            if (!allowed.length) errors.push(`playtest-plan ${id}: expectWorld.attitudes "${npcId}" must allow at least one attitude`)
            for (const att of allowed) {
              if (!(NPC_ATTITUDES as readonly string[]).includes(att)) errors.push(`playtest-plan ${id}: expectWorld.attitudes "${npcId}" has invalid attitude "${att}"`)
            }
          }
        }
        for (const [who, line] of Object.entries(plan.inWater ?? {})) {
          if (!(plan.party ?? [plan.hero]).includes(who) || !line.trim()) errors.push(`playtest-plan ${id}: inWater needs a line for a hero of its party, not "${who}"`)
        }
        for (const encId of Object.keys(plan.lines)) {
          const encounter = pack.artifacts.encounters[encId]
          if (!encounter) {
            errors.push(`playtest-plan ${id}: unknown encounter "${encId}" in ${plan.adventure}`)
            continue
          }
          // A click names a hotspot by id or an NPC by name, which only the live turn knows, so only hotspot-looking ids
          // (no space) are checked here.
          const own = plan.lines[encId]
          const all = Array.isArray(own) ? own : Object.values(own).flat()
          for (const line of all) {
            if (typeof line === "string") continue
            if ("foes" in line) {
              if (!line.foes.length || !line.say.includes("{foe}") || !line.otherwise.trim()) errors.push(`playtest-plan ${id}: incomplete foe choice in ${encId}`)
              for (const foe of line.foes) {
                if (!encounter.npcRefs.some(n => n.id === foe && !n.side)) errors.push(`playtest-plan ${id}: unknown foe "${foe}" in ${encId}`)
              }
            } else if (!line.click.includes(" ") && !encounter.hotspots?.some((h) => h.id === line.click))
              errors.push(`playtest-plan ${id}: click on unknown hotspot "${line.click}" in ${encId}`)
          }
        }
      } catch (error) {
        errors.push(`playtest-plan ${id}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    // The scene judge's labeled rounds: each names a real adventure and encounter, a split, and labels on both questions.
    if (existsSync(LABELS)) {
      const labels = JSON.parse(readFileSync(LABELS, "utf8")) as { judge?: { provider?: string; model?: string; effort?: string }; rounds: { id: string; adventure: string; encounterId: string; split: string; source?: string; story?: unknown[]; label?: Record<string, string> }[] }
      if (!labels.judge?.provider || !labels.judge.model || !labels.judge.effort) errors.push("judge-labels: the judge is not pinned (provider, model, effort)")
      const seen = new Set<string>()
      for (const r of labels.rounds) {
        if (seen.has(r.id)) errors.push(`judge-labels: duplicate round ${r.id}`)
        seen.add(r.id)
        if (!["train", "dev", "test"].includes(r.split)) errors.push(`judge-labels ${r.id}: unknown split "${r.split}"`)
        if (!r.story?.length) errors.push(`judge-labels ${r.id}: no story`)
        // A round written to fail, not found in play, tunes the judge but never scores it.
        if (r.source === "made" && r.split === "test") errors.push(`judge-labels ${r.id}: a made round cannot be in the test split`)
        if (r.label && !Object.values(r.label).every((v) => v === "pass" || v === "fail")) errors.push(`judge-labels ${r.id}: a label is pass or fail`)
        const validKinds = new Set(["invented-exit", "against-notes", "continuity", "stalled", "sycophancy", "pc-agency", "knowledge-leak"])
        if (r.label && !Object.keys(r.label).every((k) => validKinds.has(k))) errors.push(`judge-labels ${r.id}: unknown label question`)
        if (r.label && !["invented-exit", "against-notes", "continuity", "stalled"].every((k) => r.label?.[k])) errors.push(`judge-labels ${r.id}: labeled on some of the judge's core questions, not all`)
        try {
          if (!getPack(r.adventure).artifacts.encounters[r.encounterId]) errors.push(`judge-labels ${r.id}: unknown encounter "${r.encounterId}" in ${r.adventure}`)
        } catch (error) {
          errors.push(`judge-labels ${r.id}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      labelCount = labels.rounds.length
    }
  } finally {
    process.chdir(prevCwd)
  }

  return { suite, checkCount, sceneCount, planCount, labelCount, errors }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const suite = parseSuite(opt("--suite") ?? "all")
  const t0 = Date.now()
  const res = await validateEvalSuites(suite)
  const ms = Date.now() - t0
  console.log(`eval:check (${res.suite}): ${res.checkCount} check probes, ${res.sceneCount} scene probes, ${res.planCount} playtest plans, ${res.labelCount} judge-labeled rounds in ${ms}ms`)
  for (const err of res.errors) console.error(`  FAIL ${err}`)
  process.exit(res.errors.length ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
