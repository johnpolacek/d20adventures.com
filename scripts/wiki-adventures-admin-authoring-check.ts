import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { AdminAuthoringValidationError, assertAdminSourcePublishable, listAdminWikiAdventures, loadAdminWikiAdventureState } from "@/lib/wiki-adventures/admin-authoring"
import { createSourceFile } from "@/lib/wiki-adventures/change-sets"
import { getLocalWikiAdventureDefinition, readLocalWikiAdventureSourceFiles } from "@/lib/wiki-adventures/local-runtime"

async function main() {
  const summaries = await listAdminWikiAdventures()
  const planIds = summaries.map((summary) => summary.planId)
  for (const planId of ["covert-cargo", "the-midnight-summons", "welcome-to-kordavos"]) assert.ok(planIds.includes(planId), `${planId} is not listed`)
  assert.equal(planIds.includes("the-road-to-kordavos"), false, "The Road to Kordavos is internal and should not be listed")
  assert.ok(summaries.every((summary) => summary.encounterCount > 0))

  const state = await loadAdminWikiAdventureState("realm-of-myr", "covert-cargo")
  assert.equal(state.definition.planId, "covert-cargo")
  assert.equal(state.source, "local")
  assert.ok(state.files.some((file) => file.path.endsWith("/adventure.md")))
  assert.ok(state.artifacts.graph.startEncounterId)

  const definition = getLocalWikiAdventureDefinition("realm-of-myr", "welcome-to-kordavos")
  assert.ok(definition)
  const marchFiles = readLocalWikiAdventureSourceFiles(definition)
  assert.ok(
    marchFiles.some((file) => file.path.endsWith("/npcs/garlan-ironfist.md")),
    "March NPC source paths should be found from the encounters that name them"
  )
  const firstMarchEncounter = marchFiles.find((file) => file.path.endsWith("/encounters/the-gates-of-kordavos.md"))
  assert.ok(firstMarchEncounter?.content.includes('sectionTitle: "Arrival At Kordavos"'))
  assert.ok(firstMarchEncounter?.content.includes('sceneTitle: "Arrival at Kordavos"'))
  assert.ok(firstMarchEncounter?.content.includes("moduleOrder:"))
  const marchTable = marchFiles.find((file) => file.path.endsWith("/encounters/the-front-of-the-line.md"))
  assert.ok(marchTable?.content.includes('  - id: "garlan-ironfist"'))
  assert.ok(marchTable?.content.includes('behavior: "Diligent and fair'))

  const adminSidebar = readFileSync("components/admin/admin-sidebar.tsx", "utf8")
  assert.equal(adminSidebar.includes("/admin/wiki-adventures"), false)
  assert.ok(adminSidebar.includes("/admin/adventure-plans"))

  const editorPage = readFileSync("app/admin/adventure-plans/[settingId]/[planId]/page.tsx", "utf8")
  assert.ok(editorPage.includes("AdventureStudio"))
  assert.ok(editorPage.includes("loadStudioAdventureModel"))

  // Canonical admin route family is /admin/adventure-plans; the others redirect into it.
  const listPage = readFileSync("app/admin/adventure-plans/page.tsx", "utf8")
  assert.ok(listPage.includes("listStudioAdventures"), "/admin/adventure-plans must be the canonical list page")
  for (const redirectRoute of ["app/admin/wiki-adventures/page.tsx"]) {
    const source = readFileSync(redirectRoute, "utf8")
    assert.ok(source.includes('redirect("/admin/adventure-plans")'), `${redirectRoute} must redirect to the canonical /admin/adventure-plans`)
  }
  for (const redirectRoute of ["app/admin/wiki-adventures/[settingId]/[planId]/page.tsx"]) {
    const source = readFileSync(redirectRoute, "utf8")
    assert.ok(source.includes("redirect(") && source.includes("/admin/adventure-plans/"), `${redirectRoute} must redirect to the canonical editor route`)
  }
  const studioComponent = readFileSync("components/wiki-adventures/studio/adventure-studio.tsx", "utf8")
  assert.ok(studioComponent.includes("Flow Graph"))
  assert.ok(studioComponent.includes("Scene Inspector"))
  assert.ok(studioComponent.includes("Locations & Map"))
  assert.ok(studioComponent.includes("Cast & World State"))
  assert.ok(studioComponent.includes("Health & Playtest"))

  // Pre-write validation gate: valid source compiles and passes the gate.
  const covertDefinition = getLocalWikiAdventureDefinition("realm-of-myr", "covert-cargo")
  assert.ok(covertDefinition)
  const covertFiles = readLocalWikiAdventureSourceFiles(covertDefinition)
  const gated = assertAdminSourcePublishable(covertFiles, covertDefinition, [])
  assert.equal(gated.validationReport.status !== "blocked", true, "Clean covert-cargo source must pass the pre-write gate")

  // Corrupt an encounter so the proposed set has blocking errors, and confirm the gate refuses it.
  const encounterFile = covertFiles.find((file) => file.path.includes("/encounters/") && file.path.endsWith(".md"))
  assert.ok(encounterFile, "Expected a covert-cargo encounter source file")
  const brokenFiles = covertFiles.map((file) => (file.path === encounterFile.path ? createSourceFile(file.path, "no frontmatter here, just prose") : file))
  assert.throws(
    () => assertAdminSourcePublishable(brokenFiles, covertDefinition, [encounterFile.path]),
    (error: unknown) => {
      assert.ok(error instanceof AdminAuthoringValidationError, "Gate must throw AdminAuthoringValidationError")
      assert.equal(error.validation.status, "blocked")
      assert.ok(error.validation.summary.errorCount > 0)
      assert.deepEqual(error.changedPaths, [encounterFile.path])
      return true
    },
    "Broken source must be blocked before any canonical write"
  )
}

main()
