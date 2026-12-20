#!/usr/bin/env tsx
/**
 * Automated environmental traversal & authoring validator for all built-in and v2 adventure packages.
 *
 * Checks:
 *   1. SetPlan link geometry: unique ids, ground endpoints clear of full-height solids, elevated
 *      endpoints supported by a matching FloorLevel, no orphaned vertical connectors without a level,
 *      no isolated elevated levels without any connector or traversal link.
 *   2. EncounterPlan cast & party elevation: every `raised` cast/party member stands on a valid
 *      FloorLevel matching their elevation, and party slots mirror their cast member's `raised` height.
 *   3. Encounter markdown `traversal:` rules: valid schema, every `linkId` / `from` / `to` place
 *      reference resolves on the encounter's floor plan, every `lockId`/`propId`/`secretId` exists,
 *      and no encounter declares a locked door/cell on a floor plan with zero doorway/link openings.
 *   4. Character prose sanity: catches level-1 Rogue sheets erroneously claiming level-2 Cunning Action.
 *
 * Run with:
 *   pnpm exec tsx scripts/traversal-check.ts
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { floorFromMetres } from "@d20/gm-core/sheet/placement"
import { effectiveFloor, normalizeFloorLinks } from "@d20/gm-core/sheet/traversal"
import { FLOOR_PLAN_IDS, floorPlanFor, setPlanFor } from "@d20/stage/plans/index"
import { type FloorLevel, type FloorPlan, joinPlan, parseEncounterPlan, parseSetPlan, type SetPlan, type Solid } from "@d20/stage/spec/plan"
import { onFootprint } from "@d20/stage/spec/walk"
import { compileAdventureSourceTree } from "../lib/wiki-adventures/compiler"
import type { SourceFile } from "../lib/wiki-adventures/types"

const errors: string[] = []
const warnings: string[] = []

function pointInPoly(poly: readonly { x: number; z: number }[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const zi = poly[i].z
    const xj = poly[j].x
    const zj = poly[j].z
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-12) return Math.hypot(px - ax, pz - az)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq))
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

function distToPoly(poly: readonly { x: number; z: number }[], x: number, z: number): number {
  if (pointInPoly(poly, x, z)) return 0
  let best = Number.POSITIVE_INFINITY
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    best = Math.min(best, distToSegment(x, z, poly[j].x, poly[j].z, poly[i].x, poly[i].z))
  }
  return best
}

function polysTouch(a: readonly { x: number; z: number }[], b: readonly { x: number; z: number }[], tol = 0.75): boolean {
  for (const p of a) if (distToPoly(b, p.x, p.z) <= tol) return true
  for (const p of b) if (distToPoly(a, p.x, p.z) <= tol) return true
  return false
}

function levelSupporting(levels: readonly FloorLevel[] | undefined, x: number, z: number, y: number): FloorLevel | undefined {
  if (!levels?.length) return undefined
  for (const lvl of levels) {
    if (Math.abs(lvl.elevation - y) > 0.6) continue
    if (distToPoly(lvl.polygon, x, z) <= 0.6) return lvl
  }
  return undefined
}

function fullHeightSolids(solids: readonly Solid[]) {
  return solids.filter((s) => !s.illusory && (s.kind === "circle" ? (s.height === undefined || s.height > 1.8) : s.top === undefined && (s.height === undefined || s.height > 1.8)))
}

function checkSetPlan(plan: SetPlan, source: string) {
  const full = fullHeightSolids(plan.solids)
  const seenLinkIds = new Set<string>()
  for (const link of plan.links ?? []) {
    if (seenLinkIds.has(link.id)) errors.push(`${source}: duplicate link id "${link.id}"`)
    seenLinkIds.add(link.id)
    for (const [side, pt] of [["from", link.from], ["to", link.to]] as const) {
      const y = pt.y ?? 0
      if (Math.abs(y) <= 0.25) {
        if (onFootprint(full, pt.x, pt.z)) {
          errors.push(`${source}: link "${link.id}" ${side} (${pt.x}, ${pt.z}) stands inside a full-height solid`)
        }
      } else if (y > 0.5) {
        if (!levelSupporting(plan.levels, pt.x, pt.z, y)) {
          errors.push(`${source}: link "${link.id}" ${side} (${pt.x}, ${pt.z}, y=${y}m) has no matching FloorLevel`)
        }
      }
    }
  }

  for (const conn of plan.connectors ?? []) {
    for (const [side, pt] of [["from", conn.from], ["to", conn.to]] as const) {
      if (pt.y >= 1.0 && !levelSupporting(plan.levels, pt.x, pt.z, pt.y)) {
        errors.push(`${source}: connector "${conn.id}" ${side} (${pt.x}, ${pt.z}, y=${pt.y}m) is orphaned (no matching FloorLevel)`)
      }
    }
  }

  // Propagate reachability across contiguous same-elevation levels (e.g. wraparound library galleries).
  const levels = plan.levels ?? []
  const reachableLevels = new Set<string>()
  for (const lvl of levels) {
    const touchedByConn = (plan.connectors ?? []).some(
      (c) => levelSupporting([lvl], c.from.x, c.from.z, c.from.y) || levelSupporting([lvl], c.to.x, c.to.z, c.to.y)
    )
    const touchedByLink = (plan.links ?? []).some(
      (l) =>
        ((l.from.y ?? 0) > 0.5 && levelSupporting([lvl], l.from.x, l.from.z, l.from.y ?? 0)) ||
        ((l.to.y ?? 0) > 0.5 && levelSupporting([lvl], l.to.x, l.to.z, l.to.y ?? 0))
    )
    if (touchedByConn || touchedByLink) reachableLevels.add(lvl.id)
  }
  let grew = true
  while (grew) {
    grew = false
    for (const lvl of levels) {
      if (reachableLevels.has(lvl.id)) continue
      const touchesReachable = levels.some(
        (other) => reachableLevels.has(other.id) && Math.abs(other.elevation - lvl.elevation) <= 0.4 && polysTouch(lvl.polygon, other.polygon)
      )
      if (touchesReachable) {
        reachableLevels.add(lvl.id)
        grew = true
      }
    }
  }
  for (const lvl of levels) {
    if (!reachableLevels.has(lvl.id)) {
      warnings.push(`${source}: elevated level "${lvl.id}" (${lvl.elevation}m) has no connector or traversal link reaching it`)
    }
  }
}

function checkEncounterPlan(plan: FloorPlan, source: string) {
  for (const c of plan.cast) {
    if (c.raised && c.raised >= 0.5) {
      if (!levelSupporting(plan.levels, c.x, c.z, c.raised)) {
        errors.push(`${source}: raised cast member "${c.id}" (${c.x}, ${c.z}, raised=${c.raised}m) has no supporting FloorLevel`)
      }
    }
  }
  for (const p of plan.party) {
    const cast = plan.cast.find((c) => c.id === p.id)
    if (cast?.raised && (!p.raised || Math.abs(p.raised - cast.raised) > 0.05)) {
      errors.push(`${source}: party slot "${p.id}" omits or mismatches cast raised elevation (${cast.raised}m vs ${p.raised ?? 0}m)`)
    }
  }
}

function readTree(dir: string, base = dir): SourceFile[] {
  const out: SourceFile[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "stage") continue
      out.push(...readTree(full, base))
    } else if (entry.name.endsWith(".md") || entry.name.endsWith(".json")) {
      const content = readFileSync(full, "utf8")
      out.push({ path: full.slice(base.length + 1), content, hash: `${content.length}` })
    }
  }
  return out
}

async function main() {
  // 1. Check all built-in sets & encounters
  const checkedSets = new Set<string>()
  const floorByEncounter = new Map<string, FloorPlan>()

  for (const encId of FLOOR_PLAN_IDS) {
    const plan = await floorPlanFor(encId)
    if (!plan) continue
    floorByEncounter.set(encId, plan)
    if (!checkedSets.has(plan.set)) {
      checkedSets.add(plan.set)
      const sp = await setPlanFor(plan.set)
      if (sp) checkSetPlan(sp, `set:${plan.set}`)
    }
    checkEncounterPlan(plan, `encounter:${encId}`)
  }

  // 2. Discover & check all v2 adventure-local plans (e.g. rules-lab/tactical-sandbox)
  const settingsRoot = join(process.cwd(), "content", "settings")
  if (existsSync(settingsRoot)) {
    for (const setting of readdirSync(settingsRoot)) {
      const advRoot = join(settingsRoot, setting, "adventures")
      if (!existsSync(advRoot)) continue
      for (const adv of readdirSync(advRoot)) {
        const advDir = join(advRoot, adv)
        const plansDir = join(advDir, "stage", "plans")
        if (existsSync(join(plansDir, "sets"))) {
          for (const f of readdirSync(join(plansDir, "sets"))) {
            if (!f.endsWith(".json")) continue
            const sp = parseSetPlan(JSON.parse(readFileSync(join(plansDir, "sets", f), "utf8")))
            checkSetPlan(sp, `v2-set:${adv}/${sp.id}`)
          }
        }
        if (existsSync(join(plansDir, "encounters"))) {
          for (const f of readdirSync(join(plansDir, "encounters"))) {
            if (!f.endsWith(".json")) continue
            const ep = parseEncounterPlan(JSON.parse(readFileSync(join(plansDir, "encounters", f), "utf8")))
            const spPath = join(plansDir, "sets", `${ep.set.replaceAll("/", "-")}.json`)
            const sp = existsSync(spPath) ? parseSetPlan(JSON.parse(readFileSync(spPath, "utf8"))) : await setPlanFor(ep.set)
            if (!sp) {
              errors.push(`v2-encounter:${adv}/${ep.encounterId}: missing set plan ${ep.set}`)
              continue
            }
            const joined = joinPlan(ep, sp)
            floorByEncounter.set(ep.encounterId, joined)
            checkEncounterPlan(joined, `v2-encounter:${adv}/${ep.encounterId}`)
          }
        }

        // 3. Compile adventure markdown and validate traversal rules + door/lock consistency + character prose
        const files = readTree(advDir)
        if (!files.some((f) => f.path === "adventure.md")) continue
        const compiled = compileAdventureSourceTree(files, { mode: "draftPreview", contentVersion: "check" })
        for (const finding of compiled.validationReport.findings) {
          if (finding.code === "traversal.invalid") {
            errors.push(`${setting}/${adv}/${finding.sourcePath}: ${finding.message}`)
          }
        }
        for (const enc of Object.values(compiled.encounters)) {
          const plan = floorByEncounter.get(enc.id)
          if (!plan) continue
          const rawFloor = floorFromMetres(plan)
          const baseLinks = normalizeFloorLinks(rawFloor)
          const baseLinkIds = new Set(baseLinks.map((l) => l.id))
          const placeIds = new Set(rawFloor.places.map((p) => p.id))

          for (const rule of enc.traversal ?? []) {
            if (rule.linkId && !baseLinkIds.has(rule.linkId)) {
              errors.push(`${setting}/${adv}/${enc.id}: traversal rule targets unknown linkId "${rule.linkId}" (available: ${[...baseLinkIds].join(", ") || "none"})`)
            }
            if (typeof rule.from === "string" && !placeIds.has(rule.from)) {
              errors.push(`${setting}/${adv}/${enc.id}: traversal rule "${rule.id ?? rule.label}" references unknown place from="${rule.from}"`)
            }
            if (typeof rule.to === "string" && !placeIds.has(rule.to)) {
              errors.push(`${setting}/${adv}/${enc.id}: traversal rule "${rule.id ?? rule.label}" references unknown place to="${rule.to}"`)
            }
          }

          // Contradiction check: if an encounter defines a locked door/cell lock, ensure effectiveFloor has at least one link/door opening.
          const eff = effectiveFloor(rawFloor, { encounterId: enc.id, encounter: enc })
          const hasDoorLock = (enc.locks ?? []).some((lk) => /door|cell|gate/i.test(lk.id) || /door|cell|gate/i.test(lk.label))
          if (hasDoorLock && !(eff.links?.length || eff.doors.length)) {
            errors.push(`${setting}/${adv}/${enc.id}: declares a door/cell/gate lock but floor plan has 0 doors or traversal links`)
          }
        }

        // 4. Character prose sanity: level-1 Rogue must not advertise level-2 Cunning Action.
        for (const [id, rec] of Object.entries(compiled.characterSheets.premadeCharacters)) {
          const sheet = rec.sheet as { sheet?: { class?: string; level?: number }; specialAbilities?: string[] }
          if (sheet.sheet?.class === "rogue" && (sheet.sheet?.level ?? 1) < 2) {
            if ((sheet.specialAbilities ?? []).some((line) => /cunning action/i.test(line))) {
              errors.push(`${setting}/${adv}/characters/${id}: level-1 Rogue lists level-2 Cunning Action in specialAbilities`)
            }
          }
        }
      }
    }
  }

  for (const w of warnings) console.log(`WARN ${w}`)
  if (errors.length) {
    for (const e of errors) console.error(`FAIL ${e}`)
    process.exit(1)
  }
  console.log(`PASS traversal-check: ${checkedSets.size} built-in sets + ${floorByEncounter.size} total encounter floor plans validated (${warnings.length} warnings)`)
}

main().catch((err) => {
  console.error(`FAIL ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
