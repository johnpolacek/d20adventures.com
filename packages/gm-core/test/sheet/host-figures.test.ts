import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildHostSetupPrompt,
  closeStock3DFigures,
  heroFigureFolder,
  isFigurePolicy,
  isSafeFigureFolder,
  isSafeFigureHash,
  matchStock3DFigure,
  maxPolicyForCapabilities,
  parseHeroFigureRef,
  policyAllowsSculpt,
  policyAllowsSheet,
  policyAllowsStock,
  policyAllowsVariant,
  policySupportedBy,
  rankStock3DFigures,
  resolveHeroFigureMap,
  resolveHeroFigureRef,
  resolveStock3DId,
  STOCK_3D_BY_ID,
  STOCK_3D_FIGURES,
  stockFigureRef,
} from "../../src/host/figures"
import type { Llm } from "../../src/ports"
import { defaultHeightForHero, fallbackVariantPlan, planVariantFromHero } from "../../src/host/variant-plan"

test("every stock 3D figure has a unique id, safe shelf folder, and valid ref", () => {
  const ids = new Set<string>()
  for (const fig of STOCK_3D_FIGURES) {
    assert.ok(!ids.has(fig.id), `duplicate stock id: ${fig.id}`)
    ids.add(fig.id)
    assert.equal(STOCK_3D_BY_ID[fig.id], fig)
    assert.ok(isSafeFigureFolder(fig.folder), `unsafe folder: ${fig.folder}`)
    const ref = stockFigureRef(fig)
    assert.deepEqual(parseHeroFigureRef(ref), ref)
  }
})

test("matchStock3DFigure matches species, build/gender, and class", () => {
  assert.equal(matchStock3DFigure({ race: "Dwarf", gender: "female", archetype: "Fighter" }).id, "branka-hi3d")
  assert.equal(matchStock3DFigure({ race: "Human", gender: "male", archetype: "Cleric" }).id, "milos-hi3d")
  assert.equal(matchStock3DFigure({ race: "Dwarf", gender: "female", archetype: "Wizard" }).id, "borina")
  assert.equal(matchStock3DFigure({ race: "Halfling", gender: "male", archetype: "Rogue" }).id, "poppen-hi3d-bright")
  assert.equal(matchStock3DFigure({ race: "Gnome", gender: "male", archetype: "Wizard" }).id, "poppen-hi3d-bright")
  assert.equal(matchStock3DFigure({ race: "Dwarf", gender: "male", archetype: "Fighter" }).id, "dwarf-warden")
  assert.equal(matchStock3DFigure({ race: "Halfling", gender: "female", archetype: "Rogue" }).id, "halfling-wayfarer")
  assert.equal(matchStock3DFigure({ race: "Gnome", gender: "female", archetype: "Wizard" }).id, "halfling-wayfarer")
  assert.equal(matchStock3DFigure({ race: "Half-Orc", gender: "male", archetype: "Barbarian" }).id, "half-orc-brawler")
  assert.equal(matchStock3DFigure({ race: "Half-Orc", gender: "female", archetype: "Ranger" }).id, "half-orc-ranger")
  assert.equal(matchStock3DFigure({ race: "Elf", gender: "female", archetype: "Druid" }).id, "wollandora-hi3d-polish")
  assert.equal(matchStock3DFigure({ race: "Elf", gender: "male", archetype: "Fighter" }).id, "elf-fighter")
  assert.equal(matchStock3DFigure({ race: "Human", gender: "female", archetype: "Wizard" }).id, "lyra-scholar")
  assert.equal(matchStock3DFigure({ race: "Asterian", gender: "female", archetype: "Cleric" }).id, "sister-mira")
  assert.equal(matchStock3DFigure({ race: "Human", gender: "male", archetype: "Ranger" }).id, "thalbern-hand-sculpt")
  assert.equal(matchStock3DFigure({ race: "Half-Elf", gender: "male", archetype: "Bard" }).id, "elaraen")
})

test("rankStock3DFigures puts the best-matching figure first and preserves all entries", () => {
  const ranked = rankStock3DFigures({ race: "Elf", gender: "female", archetype: "Ranger" })
  assert.equal(ranked.length, STOCK_3D_FIGURES.length)
  assert.equal(ranked[0].id, "elf-archer")
})

test("closeStock3DFigures returns a single match when obvious and all tied fits when several match", () => {
  assert.deepEqual(
    closeStock3DFigures({ race: "Human", gender: "male", archetype: "Cleric" }).map((f) => f.id),
    ["milos-hi3d"]
  )
  assert.deepEqual(
    closeStock3DFigures({ race: "Elf", gender: "female", archetype: "Ranger" }).map((f) => f.id),
    ["elf-archer"]
  )
  assert.deepEqual(
    closeStock3DFigures({ race: "Human", gender: "male", archetype: "Wizard" }).map((f) => f.id),
    ["milos-hi3d", "dmitri-kaftan"]
  )
  assert.deepEqual(
    closeStock3DFigures({ race: "Dwarf", gender: "female", archetype: "Cleric" }).map((f) => f.id),
    ["branka-hi3d", "borina"]
  )
})

test("heroFigureFolder and parseHeroFigureRef validate paths and reject traversal", () => {
  const folder = heroFigureFolder("user_2abc", "hero-1234", "a1b2c3d4e5f60000")
  assert.equal(folder, "/hero-figures/user_2abc/hero-1234/a1b2c3d4e5f60000")
  assert.ok(isSafeFigureFolder(folder))
  assert.ok(isSafeFigureFolder("/asset-library/characters/thalbern-hi3d"))
  assert.ok(isSafeFigureFolder("/shelf/creator-1/figures/knight"))
  assert.ok(!isSafeFigureFolder("/hero-figures/user/../escape/abc123"))
  assert.ok(!isSafeFigureFolder("https://evil.example/model"))
  assert.ok(!isSafeFigureHash("../bad"))

  const parsed = parseHeroFigureRef({
    kind: "custom",
    folder,
    hash: "a1b2c3d4e5f60000",
    label: "  Bramble  ",
    height: 1.42,
    generator: "Hi3D",
  })
  assert.deepEqual(parsed, {
    kind: "custom",
    folder,
    hash: "a1b2c3d4e5f60000",
    label: "Bramble",
    height: 1.42,
    generator: "Hi3D",
  })
  assert.equal(parseHeroFigureRef({ kind: "custom", folder: "/bad/path", hash: "abc123" }), null)
  assert.equal(parseHeroFigureRef({ kind: "invalid", folder, hash: "abc123" }), null)
})

test("retired stock figure refs upgrade transparently to their Hi3D replacements", () => {
  assert.equal(resolveStock3DId("milos"), "milos-hi3d")
  assert.equal(resolveStock3DId("garlan"), "garlan-hi3d")
  assert.equal(resolveStock3DId("branka"), "branka-hi3d")
  const currentLyra = stockFigureRef(STOCK_3D_BY_ID["lyra-scholar"])
  for (const id of ["lyra", "lyra-hi3d"]) {
    assert.equal(resolveStock3DId(id), currentLyra.baseId)
    assert.deepEqual(resolveHeroFigureRef({ kind: "stock", folder: `/asset-library/characters/${id}`, hash: id }), currentLyra)
  }
  const currentThalbern = stockFigureRef(STOCK_3D_BY_ID["thalbern-hand-sculpt"])
  for (const id of ["thalbern", "thalbern-hi3d", "thalbern-hi3d-polish", "thalbern-skintokens", "thalbern-scabbard", "thalbern-hand-sculpt"]) {
    assert.equal(resolveStock3DId(id), currentThalbern.baseId)
    assert.deepEqual(resolveHeroFigureRef({ ...currentThalbern, folder: `/asset-library/characters/${id}`, baseId: id, hash: id }), currentThalbern)
  }

  const legacyMilos = { kind: "stock" as const, folder: "/asset-library/characters/milos", baseId: "milos", label: "Human Cleric", height: 1.8, hash: "milos" }
  assert.deepEqual(resolveHeroFigureRef(legacyMilos), stockFigureRef(STOCK_3D_BY_ID["milos-hi3d"]))
  assert.deepEqual(parseHeroFigureRef(legacyMilos), stockFigureRef(STOCK_3D_BY_ID["milos-hi3d"]))
  assert.deepEqual(resolveHeroFigureMap({ hero1: legacyMilos }), { hero1: stockFigureRef(STOCK_3D_BY_ID["milos-hi3d"]) })

  const folderOnly = { kind: "stock" as const, folder: "/asset-library/characters/branka", hash: "branka" }
  assert.deepEqual(resolveHeroFigureRef(folderOnly), stockFigureRef(STOCK_3D_BY_ID["branka-hi3d"]))

  const variant = { kind: "variant" as const, folder: "/hero-figures/user_1/hero_1/abcd1234", baseId: "milos", hash: "abcd1234" }
  assert.deepEqual(resolveHeroFigureRef(variant), variant)
})

test("planVariantFromHero uses LLM recolor rules with skin/metal/face protection and falls back cleanly on error", async () => {
  const base = STOCK_3D_BY_ID["lyra-scholar"]
  const llm = {
    generateText: async () => ({ text: "" }),
    generateObject: async () => ({
      object: {
        rules: [{ tint: "#3b593c", strength: 0.72 }],
        facePrompt: "Young human mage with amber eyes and braided dark hair",
        height: 1.68,
      },
    }),
  } as unknown as Llm
  const planned = await planVariantFromHero(
    llm,
    { name: "Mira", race: "Human", gender: "female", archetype: "Druid", appearance: "Moss-green mantle" },
    base,
    "forest green robes"
  )
  assert.equal(planned.rules.length, 1)
  assert.equal(planned.rules[0].tint, "#3b593c")
  assert.equal(planned.rules[0].keepSkin, true)
  assert.equal(planned.rules[0].keepMetal, true)
  assert.equal(planned.rules[0].keepFace, true)
  assert.equal(planned.height, 1.68)

  const brokenLlm = {
    generateText: async () => {
      throw new Error("offline")
    },
    generateObject: async () => {
      throw new Error("offline")
    },
  }
  const fallback = await planVariantFromHero(brokenLlm, { name: "Dorn", race: "Dwarf", gender: "male", archetype: "Fighter" }, base)
  assert.deepEqual(fallback, fallbackVariantPlan({ name: "Dorn", race: "Dwarf", gender: "male", archetype: "Fighter" }, base))
  assert.equal(defaultHeightForHero({ race: "Dwarf", gender: "male" }), 1.4)
  assert.equal(defaultHeightForHero({ race: "Halfling", gender: "female" }), 1.04)
})

test("buildHostSetupPrompt tailors missing tools and includes API key safety rules for AI agents", () => {
  const prompt = buildHostSetupPrompt(
    {
      stock: true,
      blender: { available: false },
      painter: { available: false },
      fal: { configured: false },
      variant: false,
      sculpt: false,
    },
    ["claude"]
  )
  assert.match(prompt, /READY: GM CLI \(claude\)/)
  assert.match(prompt, /MISSING: Blender/)
  assert.match(prompt, /brew install --cask blender/)
  assert.match(prompt, /Never ask me to paste API keys into chat/i)
  assert.match(prompt, /pnpm host:doctor --json/)

  const readyPrompt = buildHostSetupPrompt(
    {
      stock: true,
      blender: { available: true, path: "/Applications/Blender.app/Contents/MacOS/Blender" },
      painter: { available: true, provider: "codex" },
      fal: { configured: true },
      variant: true,
      sculpt: true,
    },
    ["claude", "codex"]
  )
  assert.match(readyPrompt, /Everything is already installed and configured/)
})

test("figure policy ladder enforces stock, variant, sheet, sculpt, and capability caps", () => {
  assert.equal(isFigurePolicy("none"), true)
  assert.equal(isFigurePolicy("hi3d"), true)
  assert.equal(isFigurePolicy("ultra"), false)

  assert.equal(policyAllowsStock("none"), false)
  assert.equal(policyAllowsStock("stock"), true)
  assert.equal(policyAllowsVariant("stock"), false)
  assert.equal(policyAllowsVariant("variant"), true)
  assert.equal(policyAllowsSheet("variant"), false)
  assert.equal(policyAllowsSheet("lowpoly"), true)
  assert.equal(policyAllowsSculpt("variant", "lowpoly"), false)
  assert.equal(policyAllowsSculpt("lowpoly", "lowpoly"), true)
  assert.equal(policyAllowsSculpt("lowpoly", "hi3d"), false)
  assert.equal(policyAllowsSculpt("hi3d", "hi3d"), true)

  const stockOnly = { stock: true as const, blender: { available: false }, painter: { available: false }, fal: { configured: false }, variant: false, sculpt: false }
  const withBlender = { ...stockOnly, blender: { available: true }, variant: true }
  const full = { ...withBlender, fal: { configured: true }, sculpt: true }

  assert.equal(maxPolicyForCapabilities(stockOnly), "stock")
  assert.equal(maxPolicyForCapabilities(withBlender), "variant")
  assert.equal(maxPolicyForCapabilities(full), "hi3d")
  assert.equal(policySupportedBy("variant", stockOnly), false)
  assert.equal(policySupportedBy("variant", withBlender), true)
  assert.equal(policySupportedBy("lowpoly", withBlender), false)
  assert.equal(policySupportedBy("lowpoly", full), true)
})
