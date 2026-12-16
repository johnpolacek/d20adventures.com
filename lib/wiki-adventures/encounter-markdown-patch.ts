import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { encounterPatchSchema, type EncounterPatch, type PatchChange, type PatchPreview } from "@d20/gm-core/playtest"
import { isMap, isScalar, isSeq, parseDocument, type YAMLMap } from "yaml"
import { createSourceFile } from "./change-sets"
import { compileAdventureSourceTree } from "./compiler"
import { discoverLocalWikiAdventures, readDiscoveredAdventureSourceFiles } from "./discovery"
import type { RuntimeArtifacts, SourceFile, ValidationFinding } from "./types"

const FRONTMATTER_SPLIT_RE = /^---(\r?\n)([\s\S]*?)(\r?\n)---(\r?\n|$)/

interface BodySection {
  headingLine: string
  key: string
  body: string
}

function normalizeSectionName(value: string): string {
  const [first, ...rest] = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
  if (!first) return "body"
  return `${first.toLowerCase()}${rest.map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`).join("")}`
}

function splitMarkdownSections(body: string): { preamble: string; sections: BodySection[] } {
  const lines = body.split(/\r?\n/)
  const preambleLines: string[] = []
  const sections: BodySection[] = []
  let current: { headingLine: string; key: string; lines: string[] } | null = null

  for (const line of lines) {
    const match = line.match(/^##\s+(.+?)\s*$/)
    if (match) {
      if (current) {
        sections.push({ headingLine: current.headingLine, key: current.key, body: current.lines.join("\n") })
      }
      current = { headingLine: line, key: normalizeSectionName(match[1]), lines: [] }
      continue
    }
    if (current) current.lines.push(line)
    else preambleLines.push(line)
  }
  if (current) {
    sections.push({ headingLine: current.headingLine, key: current.key, body: current.lines.join("\n") })
  }

  return { preamble: preambleLines.join("\n"), sections }
}

function rebuildMarkdownBody(preamble: string, sections: readonly BodySection[], eol: string): string {
  const parts: string[] = []
  const trimmedPreamble = preamble.trim()
  if (trimmedPreamble) parts.push(trimmedPreamble)

  for (const sec of sections) {
    const cleanBody = sec.body.trim()
    parts.push(cleanBody ? `${sec.headingLine}${eol}${eol}${cleanBody}` : sec.headingLine)
  }

  return parts.join(`${eol}${eol}`)
}

/**
 * Pure source-markdown patcher for encounter `.md` files.
 * Updates only `gmNotes`, `intro`, `roundBudget`, and `npcRefs` fields while preserving
 * unrelated frontmatter (locks, traps, secrets, puzzles, props, pockets, hotspots, variants,
 * world effects, comments, formatting) and all other markdown sections untouched.
 */
export function applyEncounterPatchToMarkdown(
  markdown: string,
  rawPatch: EncounterPatch
): { markdown: string; changes: PatchChange[] } {
  const patch = encounterPatchSchema.parse(rawPatch)
  const fmMatch = markdown.match(FRONTMATTER_SPLIT_RE)
  if (!fmMatch) {
    throw new Error(`Encounter markdown for "${patch.encounterId}" is missing YAML frontmatter.`)
  }

  const eol = fmMatch[1]
  const frontmatterRaw = fmMatch[2]
  const afterDelimiter = fmMatch[4]
  const bodyRaw = markdown.slice(fmMatch[0].length)
  const hadTrailingNewline = markdown.endsWith("\n")

  const doc = parseDocument(frontmatterRaw)
  if (doc.errors.length > 0) {
    throw new Error(`Encounter frontmatter YAML parse error: ${doc.errors[0].message}`)
  }

  const docId = doc.get("id")
  if (typeof docId === "string" && docId !== patch.encounterId) {
    throw new Error(`Encounter markdown id "${docId}" does not match patch encounterId "${patch.encounterId}".`)
  }

  const changes: PatchChange[] = []
  let frontmatterChanged = false

  if (patch.roundBudget !== undefined) {
    const existingBudget = doc.get("roundBudget")
    if (existingBudget !== patch.roundBudget) {
      doc.set("roundBudget", patch.roundBudget)
      frontmatterChanged = true
      changes.push({
        field: "roundBudget",
        before: existingBudget !== undefined ? String(existingBudget) : "(unset)",
        after: String(patch.roundBudget),
      })
    }
  }

  if (patch.npcUpdates?.length) {
    const npcsNode = doc.get("npcs", true)
    if (!isSeq(npcsNode)) {
      throw new Error(`Encounter "${patch.encounterId}" has no "npcs" list in frontmatter.`)
    }

    for (const npcUpdate of patch.npcUpdates) {
      const idx = npcsNode.items.findIndex((item) => {
        if (isScalar(item) && String(item.value) === npcUpdate.id) return true
        if (isMap(item) && String(item.get("id") ?? "") === npcUpdate.id) return true
        return false
      })
      if (idx < 0) {
        throw new Error(`NPC "${npcUpdate.id}" is not cast in encounter "${patch.encounterId}".`)
      }

      const rawItem = npcsNode.items[idx]
      let npcMap: YAMLMap<unknown, unknown>
      const wasStringEntry = isScalar(rawItem)
      if (wasStringEntry) {
        npcMap = doc.createNode({ id: npcUpdate.id }) as YAMLMap<unknown, unknown>
      } else if (isMap(rawItem)) {
        npcMap = rawItem
      } else {
        throw new Error(`NPC entry "${npcUpdate.id}" in "${patch.encounterId}" has an unsupported YAML shape.`)
      }

      let npcChanged = false

      if (npcUpdate.behavior !== undefined) {
        const beforeBehavior = npcMap.get("behavior")
        const beforeStr = typeof beforeBehavior === "string" ? beforeBehavior : ""
        const nextStr = npcUpdate.behavior.trim()
        if (nextStr !== beforeStr.trim()) {
          npcMap.set("behavior", nextStr)
          npcChanged = true
          changes.push({
            field: `npc.${npcUpdate.id}.behavior`,
            before: beforeStr || "(unset)",
            after: nextStr,
          })
        }
      }

      if (npcUpdate.addLimits?.length || npcUpdate.removeLimits?.length) {
        const limitsNode = npcMap.get("limits", true)
        const beforeLimits: string[] = isSeq(limitsNode)
          ? limitsNode.items.map((item) => (isScalar(item) ? String(item.value) : String(item))).filter(Boolean)
          : []
        const removeSet = new Set((npcUpdate.removeLimits ?? []).map((s) => s.trim()))
        const merged = beforeLimits.filter((l) => !removeSet.has(l.trim()))
        for (const add of npcUpdate.addLimits ?? []) {
          const clean = add.trim()
          if (clean && !merged.includes(clean)) merged.push(clean)
        }
        if (JSON.stringify(merged) !== JSON.stringify(beforeLimits)) {
          if (merged.length) npcMap.set("limits", doc.createNode(merged))
          else npcMap.delete("limits")
          npcChanged = true
          changes.push({
            field: `npc.${npcUpdate.id}.limits`,
            before: beforeLimits.length ? beforeLimits.join(" | ") : "(none)",
            after: merged.length ? merged.join(" | ") : "(none)",
          })
        }
      }

      for (const flag of ["silent", "waits", "proactive"] as const) {
        const desired = npcUpdate[flag]
        if (desired === undefined) continue
        const had = Boolean(npcMap.get(flag))
        if (desired !== had) {
          if (desired) npcMap.set(flag, true)
          else npcMap.delete(flag)
          npcChanged = true
          changes.push({
            field: `npc.${npcUpdate.id}.${flag}`,
            before: String(had),
            after: String(desired),
          })
        }
      }

      if (npcChanged) {
        if (wasStringEntry) npcsNode.items[idx] = npcMap
        frontmatterChanged = true
      }
    }
  }

  // Patch markdown sections (`## Intro`, `## GM Notes`) without disturbing other sections
  const { preamble, sections } = splitMarkdownSections(bodyRaw)
  let bodyChanged = false

  const findSectionIndex = (key: string) => sections.findIndex((s) => s.key === key)

  const gmIdx = findSectionIndex("gmNotes")
  const oldNotes = gmIdx >= 0 ? sections[gmIdx].body.trim() : ""
  if (patch.replaceGmNotes !== undefined && patch.replaceGmNotes.trim() !== oldNotes) {
    const nextNotes = patch.replaceGmNotes.trim()
    if (gmIdx >= 0) {
      sections[gmIdx].body = nextNotes
    } else {
      const insertAt = findSectionIndex("transitions")
      const newSec: BodySection = { headingLine: "## GM Notes", key: "gmNotes", body: nextNotes }
      if (insertAt >= 0) sections.splice(insertAt, 0, newSec)
      else sections.push(newSec)
    }
    bodyChanged = true
    changes.push({ field: "gmNotes", before: oldNotes, after: nextNotes })
  } else if (patch.appendGmNotes?.trim()) {
    const addition = patch.appendGmNotes.trim()
    const merged = oldNotes ? `${oldNotes}${eol}${eol}${addition}` : addition
    if (gmIdx >= 0) {
      sections[gmIdx].body = merged
    } else {
      const insertAt = findSectionIndex("transitions")
      const newSec: BodySection = { headingLine: "## GM Notes", key: "gmNotes", body: merged }
      if (insertAt >= 0) sections.splice(insertAt, 0, newSec)
      else sections.push(newSec)
    }
    bodyChanged = true
    changes.push({ field: "gmNotes", before: oldNotes, after: merged })
  }

  if (patch.replaceIntro !== undefined) {
    const introIdx = findSectionIndex("intro")
    const oldIntro = introIdx >= 0 ? sections[introIdx].body.trim() : ""
    const nextIntro = patch.replaceIntro.trim()
    if (nextIntro !== oldIntro) {
      if (introIdx >= 0) {
        sections[introIdx].body = nextIntro
      } else {
        sections.unshift({ headingLine: "## Intro", key: "intro", body: nextIntro })
      }
      bodyChanged = true
      changes.push({ field: "intro", before: oldIntro, after: nextIntro })
    }
  }

  if (!frontmatterChanged && !bodyChanged) {
    return { markdown, changes: [] }
  }

  const nextFrontmatter = frontmatterChanged
    ? doc.toString({ lineWidth: 0 }).replace(/\r?\n$/, "").replace(/\r?\n/g, eol)
    : frontmatterRaw

  const nextBody = bodyChanged ? `${eol}${rebuildMarkdownBody(preamble, sections, eol)}` : bodyRaw
  const assembled = `---${eol}${nextFrontmatter}${eol}---${bodyChanged ? eol : afterDelimiter}${nextBody}`
  const finalMarkdown = hadTrailingNewline ? (assembled.endsWith("\n") ? assembled : `${assembled}${eol}`) : assembled.replace(/\r?\n$/, "")

  return { markdown: finalMarkdown, changes }
}

function findingKey(f: ValidationFinding): string {
  return `${f.severity}|${f.code}|${f.sourcePath}|${f.message}`
}

export interface ValidatedEncounterMarkdownPatch {
  ok: boolean
  encounterId: string
  sourcePath?: string
  absPath?: string
  originalMarkdown?: string
  patchedMarkdown?: string
  changes: PatchChange[]
  preview?: PatchPreview
  artifacts?: RuntimeArtifacts
  newFindings: ValidationFinding[]
  error?: string
}

function findAdventureForPatch(rootDir: string, adventureId: string, settingId?: string) {
  const all = discoverLocalWikiAdventures(rootDir, { includeInternal: true })
  if (settingId) {
    const exact = all.find((d) => d.settingId === settingId && d.planId === adventureId)
    if (exact) return exact
  }
  return all.find((d) => d.settingId === "realm-of-myr" && d.planId === adventureId) ?? all.find((d) => d.planId === adventureId)
}

/**
 * Patches an encounter's source `.md` file in memory and validates the entire adventure source tree
 * through `compileAdventureSourceTree` in `publish` mode before any disk write.
 * Fails closed (`ok: false`) if patching throws, compilation is blocked, or any new validation finding is introduced.
 */
export function validateEncounterPatchOnSourceTree(opts: {
  rootDir: string
  adventureId: string
  settingId?: string
  patch: EncounterPatch
}): ValidatedEncounterMarkdownPatch {
  const discovered = findAdventureForPatch(opts.rootDir, opts.adventureId, opts.settingId)
  if (!discovered) {
    const label = opts.settingId ? `${opts.settingId}/${opts.adventureId}` : opts.adventureId
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      changes: [],
      newFindings: [],
      error: `Adventure "${label}" was not found under ${opts.rootDir}.`,
    }
  }

  const baseFiles: SourceFile[] = readDiscoveredAdventureSourceFiles(discovered, opts.rootDir)
  const compileOpts = {
    mode: "publish" as const,
    contentVersion: discovered.contentVersion,
    allowedAssetHosts: discovered.assetHosts,
  }
  const baseArtifacts = compileAdventureSourceTree(baseFiles, compileOpts)
  const targetEnc = baseArtifacts.encounters[opts.patch.encounterId]
  if (!targetEnc) {
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      changes: [],
      newFindings: [],
      error: `Encounter "${opts.patch.encounterId}" does not exist in "${opts.adventureId}".`,
    }
  }

  const targetFile = baseFiles.find((f) => f.path === targetEnc.sourcePath)
  if (!targetFile) {
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      sourcePath: targetEnc.sourcePath,
      changes: [],
      newFindings: [],
      error: `Source markdown file "${targetEnc.sourcePath}" could not be loaded.`,
    }
  }

  let patchedMarkdown: string
  let changes: PatchChange[]
  try {
    const applied = applyEncounterPatchToMarkdown(targetFile.content, opts.patch)
    patchedMarkdown = applied.markdown
    changes = applied.changes
  } catch (err) {
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      sourcePath: targetFile.path,
      absPath: join(opts.rootDir, targetFile.path),
      originalMarkdown: targetFile.content,
      changes: [],
      newFindings: [],
      error: err instanceof Error ? err.message : String(err),
    }
  }

  if (changes.length === 0) {
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      sourcePath: targetFile.path,
      absPath: join(opts.rootDir, targetFile.path),
      originalMarkdown: targetFile.content,
      patchedMarkdown,
      changes: [],
      newFindings: [],
      error: "Patch produced no effective changes to encounter markdown.",
    }
  }

  const patchedFiles = baseFiles.map((f) => (f.path === targetFile.path ? createSourceFile(f.path, patchedMarkdown) : f))
  const nextArtifacts = compileAdventureSourceTree(patchedFiles, compileOpts)
  const baseKeys = new Set(baseArtifacts.validationReport.findings.map(findingKey))
  const newFindings = nextArtifacts.validationReport.findings.filter((f) => !baseKeys.has(findingKey(f)))
  const errorFindings = nextArtifacts.validationReport.findings.filter((f) => f.severity === "error")

  if (nextArtifacts.validationReport.status === "blocked" || errorFindings.length > 0 || newFindings.length > 0) {
    const detail = (newFindings.length ? newFindings : errorFindings)
      .slice(0, 3)
      .map((f) => `[${f.severity}/${f.code}] ${f.message}`)
      .join("; ")
    return {
      ok: false,
      encounterId: opts.patch.encounterId,
      sourcePath: targetFile.path,
      absPath: join(opts.rootDir, targetFile.path),
      originalMarkdown: targetFile.content,
      patchedMarkdown,
      changes,
      newFindings,
      error: `Patched encounter failed wiki-adventures validation: ${detail || nextArtifacts.validationReport.status}`,
    }
  }

  return {
    ok: true,
    encounterId: opts.patch.encounterId,
    sourcePath: targetFile.path,
    absPath: join(opts.rootDir, targetFile.path),
    originalMarkdown: targetFile.content,
    patchedMarkdown,
    changes,
    preview: {
      encounterId: opts.patch.encounterId,
      encounterTitle: targetEnc.title,
      rationale: opts.patch.rationale,
      changes,
    },
    artifacts: nextArtifacts,
    newFindings: [],
  }
}

/**
 * Atomically writes a pre-validated encounter markdown patch to disk, re-verifying the on-disk content
 * matches `originalMarkdown` and immediately reverting if anything fails during write or post-write compile.
 */
export function writeValidatedEncounterPatch(validated: ValidatedEncounterMarkdownPatch, rootDir: string, adventureId: string, settingId?: string): void {
  if (!validated.ok || !validated.absPath || !validated.patchedMarkdown || validated.originalMarkdown === undefined) {
    throw new Error(validated.error ?? "Cannot write an unvalidated encounter patch.")
  }
  const currentOnDisk = readFileSync(validated.absPath, "utf8")
  if (currentOnDisk !== validated.originalMarkdown) {
    throw new Error(`Refusing to overwrite "${validated.sourcePath}": file changed on disk since validation.`)
  }

  const tmp = `${validated.absPath}.${process.pid}.tmp`
  try {
    writeFileSync(tmp, validated.patchedMarkdown, "utf8")
    renameSync(tmp, validated.absPath)
    // Post-write fail-closed compile check
    const discovered = findAdventureForPatch(rootDir, adventureId, settingId)
    if (!discovered) throw new Error(`Adventure "${adventureId}" disappeared after write.`)
    const compiled = compileAdventureSourceTree(readDiscoveredAdventureSourceFiles(discovered, rootDir), {
      mode: "publish",
      contentVersion: discovered.contentVersion,
      allowedAssetHosts: discovered.assetHosts,
    })
    if (compiled.validationReport.status === "blocked" || compiled.validationReport.summary.errorCount > 0) {
      throw new Error(`Post-write compilation failed: ${JSON.stringify(compiled.validationReport.summary)}`)
    }
  } catch (err) {
    // Fail closed: immediately restore original markdown
    writeFileSync(validated.absPath, validated.originalMarkdown, "utf8")
    throw err
  }
}

/** Restores an encounter markdown file to its exact pre-patch bytes. */
export function revertEncounterMarkdown(absPath: string, originalMarkdown: string): void {
  const tmp = `${absPath}.${process.pid}.revert.tmp`
  writeFileSync(tmp, originalMarkdown, "utf8")
  renameSync(tmp, absPath)
}
