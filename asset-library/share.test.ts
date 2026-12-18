import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { test } from "node:test"
import sharp from "sharp"
import { share } from "../lib/share"
import { CARD_HEIGHT, CARD_WIDTH, renderAssetCard } from "./og-card"
import { resolveAssetShare } from "./share"
import type { Library } from "./types"

const LIBRARY: Library = {
  setting: "realm-of-myr",
  settingName: "The Realm of Myr",
  groups: ["the-midnight-summons", "heroes"],
  kinds: ["Set Paintings", "Adventure Covers"],
  characters: [
    {
      id: "garlan",
      name: "garlan",
      role: "paladin of the iron keep",
      height: 1.85,
      group: "the-midnight-summons",
      front: "/stage/standees/garlan-front.webp",
      back: null,
      scenes: 4,
      figure: {
        id: "garlan",
        name: "Garlan",
        role: "Paladin",
        height: 1.85,
        front: "front.webp",
        thumb: "thumb.webp",
        source: { generator: "Tripo", triangles: 12000, cost: 0.4, made: "2026-11-15" },
        rig: { bones: 52, weights: "rig.py" },
        clips: ["Idle"],
        lods: [{ file: "lod0.glb", triangles: 12000, megabytes: 1.2, texture: 1024 }],
      },
      versions: [
        {
          id: "garlan",
          name: "Garlan",
          role: "Paladin",
          height: 1.85,
          front: "front.webp",
          thumb: "thumb.webp",
          source: { generator: "Tripo", triangles: 12000, cost: 0.4, made: "2026-11-15" },
          rig: { bones: 52, weights: "rig.py" },
          clips: ["Idle"],
          lods: [{ file: "lod0.glb", triangles: 12000, megabytes: 1.2, texture: 1024 }],
        },
        {
          id: "garlan-hi3d",
          name: "Garlan",
          role: "Paladin",
          height: 1.85,
          front: "front.webp",
          source: { generator: "Hi3D", triangles: 14000, cost: 0.3, made: "2026-11-20" },
          rig: { bones: 52, weights: "rig.py" },
          clips: ["Idle"],
          lods: [{ file: "lod0.glb", triangles: 14000, megabytes: 1.3, texture: 1024 }],
        },
      ],
    },
    {
      id: "hero-dwarf-a",
      name: "dwarf a",
      role: "Player hero",
      height: 0,
      group: "heroes",
      front: "/stage/heroes/dwarf-a-front.webp",
      back: "/stage/heroes/dwarf-a-back.webp",
      scenes: 0,
      figure: null,
    },
  ],
  places: [
    {
      id: "realm-of-myr/old-standing-stones",
      location: "old-standing-stones",
      title: "The Old Standing Stones",
      picture: "/stage/paintings/old-standing-stones/stones.webp",
      groups: ["the-midnight-summons"],
      variants: [
        {
          key: "realm-of-myr/old-standing-stones",
          title: "The Old Standing Stones",
          objects: 42,
          shots: 6,
          paintings: 5,
          picture: "/stage/paintings/old-standing-stones/stones.webp",
          room: null,
          stagings: ["the-midnight-summons/meeting-at-the-stones"],
        },
      ],
    },
    {
      id: "realm-of-myr/empty-glade",
      location: "empty-glade",
      title: "Empty Glade",
      picture: null,
      groups: ["unused"],
      variants: [
        {
          key: "realm-of-myr/empty-glade",
          title: "Empty Glade",
          objects: 5,
          shots: 1,
          paintings: 0,
          picture: null,
          room: null,
          stagings: [],
        },
      ],
    },
  ],
  props: [
    {
      id: "barrel",
      name: "Weathered Oak Coopered Barrel",
      kind: "Hero Props",
      notes: "Hero prop replacing stacked box primitives in packages/stage/src/builders/river.ts.",
      thumb: "thumb.png",
      preview: "preview.png",
      bounds: [0.76, 0.77, 1.0],
      lods: [{ file: "lod0.glb", triangles: 3820, kilobytes: 829, texture: 1024 }],
      checks: { ok: true, totalTris: 3820, triBudget: 4500, maxGapMm: 0, failures: [], parts: [] },
      sets: ["realm-of-myr/dragonbone-inn"],
    },
  ],
  pictures: [
    {
      src: "/stage/paintings/old-standing-stones/stones.webp",
      title: "stones",
      kind: "Set Paintings",
      of: "The Old Standing Stones",
      made: "2026-11-11",
      earlier: [{ src: "/stage/paintings/old-standing-stones/circle.webp", made: "2026-11-01", note: "Earlier study" }],
    },
  ],
}

test("resolveAssetShare resolves a place with isometric view and encounter scene", () => {
  const res = resolveAssetShare(LIBRARY, {
    env: "old-standing-stones",
    view: "iso",
    scene: "the-midnight-summons/meeting-at-the-stones",
  })
  assert.ok(res)
  assert.equal(res.title, "The Old Standing Stones · Meeting at the Stones")
  assert.match(res.description, /isometric 3D set.*Meeting at the Stones.*The Midnight Summons/)
  assert.equal(res.imagePath, "/stage/paintings/old-standing-stones/stones.webp")
  assert.equal(res.ogImagePath, "/og/assets?setting=realm-of-myr&env=old-standing-stones")
  assert.equal(res.path, "/settings/realm-of-myr/assets?env=old-standing-stones&view=iso&scene=the-midnight-summons%2Fmeeting-at-the-stones")
  assert.equal(res.frame, "cover")
})

test("resolveAssetShare handles a place with no preview picture without broken ogImagePath", () => {
  const res = resolveAssetShare(LIBRARY, { env: "realm-of-myr/empty-glade" })
  assert.ok(res)
  assert.equal(res.title, "Empty Glade · The Realm of Myr")
  assert.equal(res.imagePath, null)
  assert.equal(res.ogImagePath, null)
})

test("resolveAssetShare resolves characters, alternate versions, card mode, and card-only heroes", () => {
  const def = resolveAssetShare(LIBRARY, { id: "garlan" })
  assert.ok(def)
  assert.equal(def.title, "Garlan · 3D Figure")
  assert.equal(def.imagePath, "/asset-library/characters/garlan/thumb.webp")
  assert.equal(def.ogImagePath, "/og/assets?setting=realm-of-myr&id=garlan")
  assert.equal(def.frame, "studio")

  const alt = resolveAssetShare(LIBRARY, { id: "garlan", v: "garlan-hi3d" })
  assert.ok(alt)
  assert.equal(alt.imagePath, "/asset-library/characters/garlan-hi3d/front.webp")
  assert.equal(alt.ogImagePath, "/og/assets?setting=realm-of-myr&id=garlan&v=garlan-hi3d")

  const card = resolveAssetShare(LIBRARY, { id: "garlan", as: "card" })
  assert.ok(card)
  assert.equal(card.title, "Garlan · Character")
  assert.equal(card.imagePath, "/stage/standees/garlan-front.webp")
  assert.equal(card.ogImagePath, "/og/assets?setting=realm-of-myr&id=garlan&as=card")

  const hero = resolveAssetShare(LIBRARY, { id: "hero-dwarf-a" })
  assert.ok(hero)
  assert.equal(hero.title, "Dwarf A · Character")
  assert.equal(hero.imagePath, "/stage/heroes/dwarf-a-front.webp")
})

test("resolveAssetShare resolves props and pictures cleanly without leaking internal code paths", () => {
  const prop = resolveAssetShare(LIBRARY, { prop: "barrel" })
  assert.ok(prop)
  assert.equal(prop.title, "Weathered Oak Coopered Barrel · 3D Prop")
  assert.doesNotMatch(prop.description, /packages\/stage/)
  assert.match(prop.description, /3,820 triangles/)
  assert.equal(prop.imagePath, "/asset-library/props/barrel/preview.png")
  assert.equal(prop.frame, "studio")

  const pic = resolveAssetShare(LIBRARY, { img: "/stage/paintings/old-standing-stones/stones.webp", v: "2026-11-01" })
  assert.ok(pic)
  assert.equal(pic.title, "Stones · Set Paintings")
  assert.equal(pic.imagePath, "/stage/paintings/old-standing-stones/circle.webp")
  assert.equal(pic.frame, "auto")
})

test("resolveAssetShare returns null for library root or unknown ids", () => {
  assert.equal(resolveAssetShare(LIBRARY, {}), null)
  assert.equal(resolveAssetShare(LIBRARY, { tab: "characters" }), null)
  assert.equal(resolveAssetShare(LIBRARY, { env: "does-not-exist" }), null)
})

test("share aligns alternates.canonical with path when provided", () => {
  const deep = share({ title: "Thalbern · 3D Figure", path: "/settings/realm-of-myr/assets?id=thalbern", description: "Ranger" })
  assert.equal(deep.alternates?.canonical, "/settings/realm-of-myr/assets?id=thalbern")
  assert.equal(deep.openGraph?.url, "/settings/realm-of-myr/assets?id=thalbern")

  const plain = share({ title: "Contact", description: "Send a note." })
  assert.equal(plain.alternates, undefined)
})

test("renderAssetCard produces 1200x630 JPEG cards across cover, studio, and auto modes", async () => {
  const root = process.cwd()
  const samples: [string, "cover" | "studio" | "auto"][] = [
    ["public/stage/paintings/old-standing-stones/stones.webp", "cover"],
    ["asset-library/characters/garlan/thumb.webp", "studio"],
    ["public/stage/heroes/dwarf-a-front.webp", "studio"],
    ["public/stage/heroes/dwarf-a-front.webp", "auto"],
    ["asset-library/props/barrel/preview.png", "studio"],
  ]
  for (const [rel, frame] of samples) {
    const buf = await readFile(path.join(root, rel))
    const card = await renderAssetCard(buf, frame)
    const meta = await sharp(card).metadata()
    assert.equal(meta.format, "jpeg", `${rel} should render as jpeg`)
    assert.equal(meta.width, CARD_WIDTH, `${rel} width`)
    assert.equal(meta.height, CARD_HEIGHT, `${rel} height`)
  }
})

test("a shared combat spell keeps its encounter, direction and attack result", () => {
  const res = resolveAssetShare(LIBRARY, { spell: "ray-of-frost", view: "combat", scene: "cabin", swap: "1", outcome: "miss" })
  assert.ok(res)
  assert.equal(res.title, "Ray of Frost · Riverboat cabin")
  const query = new URLSearchParams(res.path.split("?")[1])
  assert.deepEqual(Object.fromEntries(query), { tab: "effects", effect: "beam", element: "frost", spell: "ray-of-frost", view: "combat", scene: "cabin", swap: "1", outcome: "miss" })
  assert.equal(res.imagePath, "/effects/ray-of-frost.webp")
  assert.doesNotMatch(resolveAssetShare(LIBRARY, { effect: "arrow", view: "combat" })!.path, /combat/)
})

test("combat links preserve point, split, fixed camera and weapon results only where applicable", () => {
  const params = (fields: Record<string, string>) =>
    new URLSearchParams(resolveAssetShare(LIBRARY, { ...fields, view: "combat" })!.path.split("?")[1])
  const burst = params({ spell: "fireball", aim: "3.2,-1.5", camera: "fixed", tier: "mobile", split: "1" })
  assert.equal(burst.get("aim"), "3.20,-1.50")
  assert.equal(burst.get("camera"), "fixed")
  assert.equal(burst.get("tier"), "mobile")
  assert.equal(burst.has("split"), false)
  assert.equal(params({ spell: "fireball", aim: "0,Infinity" }).has("aim"), false)
  assert.equal(params({ spell: "magic-missile", scene: "cabin", split: "1" }).get("split"), "1")
  const shot = params({ weapon: "longbow", outcome: "fall" })
  assert.equal(shot.get("weapon"), "longbow")
  assert.equal(shot.get("outcome"), "fall")
  assert.equal(shot.get("effect"), "arrow")
})
