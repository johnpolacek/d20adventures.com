import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { journeyOrder, kordavosJourney } from "@d20/ui/adventure/kordavos-journey"
import { getLocalWikiAdventuresForSetting } from "@/lib/wiki-adventures/local-runtime"
import { loadLocalWikiAdventurePlanView } from "@/lib/wiki-adventures/plan-view"

const SETTING_ID = "realm-of-myr"

// The public play-flow pages must resolve registered wiki adventures through the wiki runtime
// (the plan-view adapter), not the legacy S3 AdventurePlan JSON.
function assertPagesBranchOnWiki() {
  const pages = [
    ["app/settings/[settingId]/[adventurePlanId]/page.tsx", "getCachedSettingAdventures"],
    ["app/settings/[settingId]/[adventurePlanId]/character-select/page.tsx", "loadWikiAdventurePlanView"],
  ]
  for (const [page, loader] of pages) {
    const source = readFileSync(page, "utf8")
    assert.ok(source.includes("isLocalWikiAdventure"), `${page} does not branch on isLocalWikiAdventure`)
    assert.ok(source.includes(loader), `${page} does not load the wiki plan view`)
  }
  // The hero creator's page reads the adventure's races, classes and hooks through `heroCreation`, which does both.
  assert.ok(
    readFileSync("app/settings/[settingId]/[adventurePlanId]/character-create/page.tsx", "utf8").includes("heroCreation("),
    "the hero creator's page does not read the adventure through heroCreation"
  )
  const creation = readFileSync("lib/heroes/creation.ts", "utf8")
  assert.ok(creation.includes("isLocalWikiAdventure") && creation.includes("loadWikiAdventureRuntime"), "heroCreation does not read the wiki runtime")
}


type Expectation = {
  planId: string
  party: [number, number]
  start: string
  premadeIds: string[]
  hasOptions: boolean
}

const EXPECTATIONS: Expectation[] = [
  { planId: "the-midnight-summons", party: [1, 1], start: "broken-silence", premadeIds: ["thalbern"], hasOptions: false },
  { planId: "covert-cargo", party: [3, 3], start: "the-shipment", premadeIds: ["1749159962941", "1749307435667", "thalbern"], hasOptions: false },
  { planId: "the-road-to-kordavos", party: [1, 4], start: "well-met", premadeIds: ["thalbern", "1749159962941", "1749307435667"], hasOptions: true },
  {
    planId: "welcome-to-kordavos",
    party: [3, 5],
    start: "the-gates-of-kordavos",
    // Both premades AND custom-character options: premades serve as AI companions.
    premadeIds: ["thalbern", "1749159962941", "1749307435667", "branka-stoneveil", "milos-radan"],
    hasOptions: true,
  },
]

function assertPlanViewShape() {
  for (const expected of EXPECTATIONS) {
    const plan = loadLocalWikiAdventurePlanView(SETTING_ID, expected.planId)
    const firstEncounter = plan.sections[0]?.scenes[0]?.encounters[0]

    assert.deepEqual(plan.party, expected.party, `${expected.planId} party mismatch`)
    assert.equal(plan.start, expected.start, `${expected.planId} start mismatch`)
    assert.equal(firstEncounter?.id, expected.start, `${expected.planId} first encounter is not the start encounter`)
    assert.ok(firstEncounter?.intro, `${expected.planId} first encounter has no intro`)
    assert.ok(plan.teaser, `${expected.planId} has no teaser`)
    assert.ok(plan.image, `${expected.planId} has no image`)

    assert.deepEqual(
      plan.premadePlayerCharacters.map((character) => character.id),
      expected.premadeIds,
      `${expected.planId} premade ids mismatch`
    )
    for (const character of plan.premadePlayerCharacters) {
      assert.ok(character.name && character.race && character.archetype && character.attributes, `${expected.planId} premade ${character.id} missing sheet fields`)
    }

    if (expected.hasOptions) {
      assert.ok((plan.availableCharacterOptions?.races.length ?? 0) > 0, `${expected.planId} should expose races`)
      assert.ok((plan.availableCharacterOptions?.archetypes.length ?? 0) > 0, `${expected.planId} should expose archetypes`)
    } else {
      assert.equal(plan.availableCharacterOptions, undefined, `${expected.planId} should be premade-only`)
    }
  }
}

// The adventure-listing grid (`/settings/[settingId]/play`) must source registered settings
// from the wiki runtime without relying on positional intro/full curation.
function assertGridSourceAndOrder() {
  const playPage = readFileSync("app/settings/[settingId]/play/page.tsx", "utf8")
  assert.ok(playPage.includes("getCachedSettingAdventures"), "play grid does not use the setting cache")
  const cache = readFileSync("lib/setting-cache.ts", "utf8")
  assert.ok(cache.includes("settingHasLocalWikiAdventures") && cache.includes("loadWikiAdventurePlanViewsForSetting"), "setting cache does not load wiki plan views")
  assert.ok(playPage.includes("journeyOrder"), "play grid does not use the story order")
  assert.ok(!playPage.includes("publishedAdventures["), "play grid still curates adventures by array position")

  const planView = readFileSync("lib/wiki-adventures/plan-view.ts", "utf8")
  assert.ok(planView.includes("Promise.allSettled"), "one failed wiki plan can still reject the full adventure listing")

  const nextConfig = readFileSync("next.config.ts", "utf8")
  assert.ok(nextConfig.includes("outputFileTracingIncludes"), "Next.js does not explicitly trace dynamically-read wiki content")
  assert.ok(nextConfig.includes("./content/settings/realm-of-myr/**/*"), "Realm of Myr wiki source is missing from the server trace configuration")

  const plans = getLocalWikiAdventuresForSetting(SETTING_ID).map(({ planId }) => loadLocalWikiAdventurePlanView(SETTING_ID, planId))
  const intros = plans.filter((plan) => kordavosJourney.chapter(plan.id)).reverse().sort(journeyOrder)
  assert.deepEqual(intros.map((plan) => plan.id), EXPECTATIONS.slice(0, 3).map((e) => e.planId))
  assert.ok(plans.some((plan) => plan.id === kordavosJourney.featuredId))
  for (const [index, plan] of intros.entries()) {
    assert.equal(kordavosJourney.chapter(plan.id)?.number, index + 1)
    assert.equal(plan.nextAdventure, intros[index + 1]?.id ?? kordavosJourney.featuredId, `${plan.id} leads to a different adventure in play`)
  }
}

function main() {
  assertPagesBranchOnWiki()
  assertPlanViewShape()
  assertGridSourceAndOrder()
  console.log("Public play-flow wiki cutover checks passed")
}

main()
