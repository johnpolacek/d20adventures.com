// Separate builds load on request. Both sides share the encounter's id, marks, cameras and shots.
import { madeFor } from "./alternatives/made"
import { GATE_AND_SQUARE, KORDAVOS_EARLIER, LOOKS, PIERS, TEMPLES, previewLook, type Look } from "./looks"

// Lab bakes stay local. Keep the played cottage and all its camera and lighting settings.
export function treeTrials(set: string) {
  if (process.env.NODE_ENV !== "development" || set !== "realm-of-myr/thalberns-forest-home") return []
  const base = LOOKS[set]
  const trees = base.trees
  if (!trees) return []
  return [
    { id: "ptt", label: "ProcThreeTree · generated bark", barkFiles: undefined },
    { id: "ptt-cc0", label: "ProcThreeTree · CC0 bark", barkFiles: trees.files },
  ].map(({ id, label, barkFiles }) => ({
    id,
    label,
    look: {
      ...base,
      buildId: id,
      play: false,
      trees: {
        ...trees,
        files: "/stage-lab/trees-ptt",
        barkFiles,
        hero: { "front-oak": "hero-oak" },
        // No sapling in this pack. Keep the oak, pine and ash intervals unchanged.
        kinds: { oak: 0.3, pine: 0.26, ash: 0.2, aspen: 0.2, dead: 0.04 },
        leaves: undefined,
      },
    },
  }))
}

interface Alternative {
  dressing?: object
  look: Look
}
interface Choice {
  id: string
  label: string
  currentLabel: string
  // Keep bookmarks to a build that has since become the default.
  previousId?: string
  // Keep bookmarks to this build under an id it had before.
  formerId?: string
  // The newest build of the place, so the library opens on it.
  latest?: boolean
  description: string
  load: () => Promise<Alternative>
}

const dusk: Choice = {
  id: "astra",
  formerId: "codex",
  latest: true,
  label: "Astra 6.3",
  currentLabel: "Fable 5.2",
  description: "Dragonbone Inn at dusk",
  load: () => import("./alternatives/dragonbone-inn-codex.json").then((m) => m.default),
}
const forest: Choice = {
  id: "fable",
  label: "Fable 5.2",
  currentLabel: "Astra 6.3",
  previousId: "moonveil",
  description: "Valkarr Forest Trail at midnight",
  load: async () => ({ look: (await import("./looks-earlier")).VALKARR_FABLE }),
}

const wild: Choice = {
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: "Astra 6.3",
  description: "Valkarr Forest Trail at midnight",
  load: async () => ({ look: (await import("./alternatives/wild-wood")).WILD_LOOK }),
}

const oath: Choice = {
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: "Astra 6.3",
  description: "The Old Standing Stones at midnight",
  load: async () => ({ look: (await import("./alternatives/oath-stones")).OATH_LOOK }),
}

const homestead: Choice = {
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: "Astra 6.3",
  description: "Morning at Thalbern’s forest home",
  load: async () => ({ look: (await import("./alternatives/homestead")).HOME_LOOK }),
}

// The road on its hillside, and farther on under the giant trees.
const highRoad = (fortune: boolean): Choice => ({
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: "Fable 5.2",
  description: fortune ? "Borina’s table under the giant trees" : "Dmitri Volkov’s caravan on the Marquis Road",
  load: async () => { const looks = await import("./alternatives/high-road"); return { look: fortune ? looks.FORTUNE_LOOK : looks.ROAD_LOOK } },
})

// The oldest trees in the Valkarr, and the trail between them.
const elderPath: Choice = {
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: "Opus 5.5",
  description: "The old forest path under its great mossed oaks",
  load: async () => ({ look: (await import("./alternatives/elder-path")).ELDER_LOOK }),
}

// The inn the same evening and the next morning, each in its own light.
const wyrm = (morning: boolean): Choice => ({
  id: "opus-5.6",
  label: "Opus 5.6",
  currentLabel: morning ? "Fable 5.2" : "Astra 6.3",
  description: morning ? "Dragonbone Inn the next morning" : dusk.description,
  load: async () => { const looks = await import("./alternatives/wyrm-hall"); return { look: morning ? looks.WYRM_MORNING : looks.WYRM_LOOK } },
})

// The build before Opus 5.6's, for each promoted Kordavos and Blackthorn set: its id, label, description, and any older build kept beside it.
const KORDAVOS_META: Record<string, { id: string; label: string; description: string; older?: () => Promise<Alternative>; olderId?: string; olderLabel?: string }> = {
  "realm-of-myr/kordavos-riverfront": { id: "codex-6", label: "Codex 6", description: "The eastern quay and the river landing", older: async () => ({ look: (await import("./looks-earlier")).earlierLook("realm-of-myr/kordavos-riverfront", "2026-12-19")! }) },
  "realm-of-myr/kordavos-docks": { id: "codex-6", label: "Codex 6", description: "The Star of Faelendar and Warehouse 14", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_DOCKS }) },
  "realm-of-myr/kordavos-docks-wrecked": { id: "codex-6", label: "Codex 6", description: "The Star of Faelendar and Warehouse 14", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_DOCKS_WRECKED }) },
  "realm-of-myr/kordavos-waterfront": { id: "codex-6", label: "Codex 6", description: "The pursuit through the Lower Districts to Silverhand's warehouse", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_NIGHT_STREETS["realm-of-myr/kordavos-waterfront"] }) },
  "realm-of-myr/kordavos-lower-districts": { id: "codex-6", label: "Codex 6", description: "The bridge-house and the alley to the Black Market", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_LOWER_DISTRICTS }) },
  "realm-of-myr/kordavos-night-lanes": { id: "codex-6", label: "Codex 6", description: "The pursuit through the Lower Districts to Silverhand's warehouse", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_NIGHT_STREETS["realm-of-myr/kordavos-night-lanes"] }) },
  "realm-of-myr/kordavos-square-dawn": { id: "codex-6", label: "Codex 6", description: "The Grand Square below Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/kordavos-square-dawn") }) },
  "realm-of-myr/kordavos-square-funeral": { id: "codex-6", label: "Codex 6", description: "The Grand Square below Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/kordavos-square-funeral") }) },
  "realm-of-myr/kordavos-ambush-lanes": { id: "codex-6", label: "Codex 6", description: "The rooftop ambush in the Lower Districts", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_NIGHT_STREETS["realm-of-myr/kordavos-ambush-lanes"] }) },
  "realm-of-myr/kordavos-watchhouse-cell": { id: "codex-6.1", label: "Codex 6.1", description: "The watchhouse holding cell by lantern light", olderId: "codex-6", olderLabel: "Codex 6", older: async () => ({ look: (await import("./looks-earlier")).WATCHHOUSE_FIRST }) },
  "realm-of-myr/silverhand-hideout": { id: "codex-6", label: "Codex 6", description: "The candlelit meeting inside Silverhand's warehouse", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_HIDEOUT }) },
  "realm-of-myr/kordavos-black-market": { id: "codex-6", label: "Codex 6", description: "The curtained court and the covered market", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_BLACK_MARKET }) },
  "realm-of-myr/black-market-auction": { id: "codex-6", label: "Codex 6", description: "The Black Market Auction Hall", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_AUCTION_HALL }) },
  "realm-of-myr/black-market-auction-relic": { id: "codex-6", label: "Codex 6", description: "The Black Market Auction Hall", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_AUCTION_HALL }) },
  "realm-of-myr/black-market-auction-sold": { id: "codex-6", label: "Codex 6", description: "The Black Market Auction Hall", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_AUCTION_HALL }) },
  "realm-of-myr/silver-serpent-tavern": { id: "codex-6", label: "Codex 6", description: "The Silver Serpent Tavern by quay light", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_TAVERN }) },
  "realm-of-myr/old-grand-library": { id: "codex-6.1", label: "Codex 6.1", description: "The Old Grand Library at midday", olderId: "codex-6", olderLabel: "Codex 6", older: async () => ({ look: (await import("./looks-earlier")).LIBRARY_CODEX_6 }) },
  "realm-of-myr/blackthorn-ballroom": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-ballroom") }) },
  "realm-of-myr/blackthorn-ballroom-drake": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-ballroom-drake") }) },
  "realm-of-myr/blackthorn-stair-hall": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-stair-hall") }) },
  "realm-of-myr/blackthorn-corridor": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-corridor") }) },
  "realm-of-myr/blackthorn-study": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-study") }) },
  "realm-of-myr/blackthorn-wine-cellar": { id: "masquerade", label: "Masquerade", description: "Blackthorn Mansion by candlelight", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/blackthorn-wine-cellar") }) },
  "realm-of-myr/blackthorn-grounds": { id: "codex-6", label: "Codex 6", description: "The Blackthorn court and moonlit garden", older: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_GROUNDS }) },
  "realm-of-myr/catacombs-powder": { id: "codex-6", label: "Codex 6", description: "The Catacombs under Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/catacombs-powder") }) },
  "realm-of-myr/catacombs-labyrinth": { id: "codex-6", label: "Codex 6", description: "The Catacombs under Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/catacombs-labyrinth") }) },
  "realm-of-myr/catacombs-sealed-door": { id: "codex-6", label: "Codex 6", description: "The Catacombs under Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/catacombs-sealed-door") }) },
  "realm-of-myr/catacombs-hall": { id: "codex-6", label: "Codex 6", description: "The Catacombs under Blackthorn Mansion", older: async () => ({ look: (await import("./looks-earlier")).originalSet("realm-of-myr/catacombs-hall") }) },
}

export function alternativeFor(set: string): Choice | undefined {
  const prev = KORDAVOS_META[set]
  if (prev && KORDAVOS_EARLIER[set])
    return {
      id: prev.id, label: prev.label, currentLabel: "Opus 5.6", previousId: "opus-5.6",
      description: prev.description,
      load: async () => ({ look: KORDAVOS_EARLIER[set] }),
    }
  if (set === "realm-of-myr/mordava-river-pier" || set === "realm-of-myr/mordava-river-pier-empty")
    return {
      id: "opus-5.5", label: "Opus 5.5", currentLabel: "Opus 5.6", previousId: "opus-5.6",
      description: set.endsWith("empty") ? "The river pier after the tug has gone" : "The hidden pier and House Blackthorn’s tug before dawn",
      load: async () => ({ look: PIERS[set] }),
    }
  if (set === "realm-of-myr/old-forest-path") return elderPath
  if (set === "realm-of-myr/marquis-road" || set === "realm-of-myr/marquis-road-fortune") return highRoad(set.endsWith("fortune"))
  if (set === "realm-of-myr/kordavos-riverfront")
    return {
      id: "original", label: "Original", currentLabel: "Codex 6", previousId: "codex-6",
      description: "The eastern quay and the river landing",
      load: async () => ({ look: (await import("./looks-earlier")).earlierLook(set, "2026-12-19")! }),
    }
  if (set === "realm-of-myr/kordavos-harvest-square" || set === "realm-of-myr/kordavos-harvest-square-conflict")
    return {
      id: "codex-6", label: "Astra 6.3", currentLabel: "Opus 5.6", previousId: "opus-5.6",
      description: "Harvest Square in the afternoon",
      load: async () => ({ look: GATE_AND_SQUARE[set] }),
    }
  if (set === "realm-of-myr/kordavos-south-gate")
    return {
      id: "fable", label: "Fable 5.2", currentLabel: "Opus 5.6", previousId: "opus-5.6",
      description: "The Gates of Kordavos in the afternoon",
      load: async () => ({ look: { ...GATE_AND_SQUARE[set], buildId: "fable" } }),
    }
  if (LOOKS[set]?.auctionHall)
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The Black Market Auction Hall",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_AUCTION_HALL }),
    }
  if (set === "realm-of-myr/kordavos-black-market")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The curtained court and the covered market",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_BLACK_MARKET }),
    }
  if (LOOKS[set]?.grandSquare)
    return {
      id: "original", label: "Original", currentLabel: "Codex 6", previousId: "codex-6",
      description: "The Grand Square below Blackthorn Mansion",
      load: async () => ({ look: (await import("./looks-earlier")).originalSet(set) }),
    }
  if (set === "realm-of-myr/forgotten-temple")
    return {
      id: "codex-6", label: "Codex 6", currentLabel: "Opus 5.6", previousId: "opus-5.6",
      description: "The Forgotten Temple under its painted stars",
      load: async () => ({ look: TEMPLES[set] }),
    }
  if (LOOKS[set]?.undercity)
    return {
      id: "original", label: "Original", currentLabel: "Codex 6", previousId: "codex-6",
      description: "The Catacombs under Blackthorn Mansion",
      load: async () => ({ look: (await import("./looks-earlier")).originalSet(set) }),
    }
  if (LOOKS[set]?.mansion)
    return {
      id: "original",
      label: "Original",
      currentLabel: "Masquerade",
      previousId: "masquerade",
      description: "Blackthorn Mansion by candlelight",
      load: async () => ({ look: (await import("./looks-earlier")).originalSet(set) }),
    }
  if (set === "realm-of-myr/blackthorn-grounds")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The Blackthorn court and moonlit garden",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_GROUNDS }),
    }
  if (set === "realm-of-myr/silverhand-hideout")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The candlelit meeting inside Silverhand's warehouse",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_HIDEOUT }),
    }
  if (set === "realm-of-myr/kordavos-ambush-lanes" || set === "realm-of-myr/kordavos-night-lanes" || set === "realm-of-myr/kordavos-waterfront")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: set === "realm-of-myr/kordavos-ambush-lanes" ? "The rooftop ambush in the Lower Districts" : "The pursuit through the Lower Districts to Silverhand's warehouse",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_NIGHT_STREETS[set] }),
    }
  if (set === "realm-of-myr/kordavos-watchhouse-cell")
    return {
      id: "codex-6",
      label: "Codex 6",
      currentLabel: "Codex 6.1",
      previousId: "codex-6.1",
      description: "The watchhouse holding cell by lantern light",
      load: async () => ({ look: (await import("./looks-earlier")).WATCHHOUSE_FIRST }),
    }
  if (set === "realm-of-myr/kordavos-lower-districts")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The bridge-house and the alley to the Black Market",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_LOWER_DISTRICTS }),
    }
  if (set === "realm-of-myr/kordavos-docks" || set === "realm-of-myr/kordavos-docks-wrecked")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The Star of Faelendar and Warehouse 14",
      load: async () => {
        const { ORIGINAL_DOCKS, ORIGINAL_DOCKS_WRECKED } = await import("./looks-earlier")
        return { look: set === "realm-of-myr/kordavos-docks" ? ORIGINAL_DOCKS : ORIGINAL_DOCKS_WRECKED }
      },
    }
  if (set === "realm-of-myr/silver-serpent-tavern")
    return {
      id: "original",
      label: "Original",
      currentLabel: "Codex 6",
      previousId: "codex-6",
      description: "The Silver Serpent Tavern by quay light",
      load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_TAVERN }),
    }
  if (set === "realm-of-myr/old-grand-library")
    return {
      id: "codex-6",
      label: "Codex 6",
      currentLabel: "Codex 6.1",
      previousId: "codex-6.1",
      description: "The Old Grand Library at midday",
      load: async () => ({ look: (await import("./looks-earlier")).LIBRARY_CODEX_6 }),
    }
  if (set === "realm-of-myr/thalberns-forest-home")
    return {
      id: "fable",
      label: "Fable 5.2",
      currentLabel: "Astra 6.3",
      previousId: "astra-6.3",
      description: "Morning at Thalbern’s forest home",
      load: async () => ({ look: (await import("./looks-earlier")).HOME_FABLE }),
    }
  if (set === "realm-of-myr/old-standing-stones")
    return {
      id: "fable",
      label: "Fable 5.2",
      currentLabel: "Astra 6.3",
      previousId: "astra-6.3",
      description: "The Old Standing Stones at midnight",
      load: async () => ({ look: (await import("./looks-earlier")).STONES_FABLE }),
    }
  if (set === "realm-of-myr/valkarr-forest-trail") return forest
  if (set === "realm-of-myr/dragonbone-inn")
    return {
      id: "inn-firelight",
      label: "Fable 5.2",
      currentLabel: "Astra 6.3",
      previousId: "astra",
      description: dusk.description,
      load: async () => ({ look: (await import("./looks-earlier")).INN_FABLE }),
    }
  if (set === "realm-of-myr/dragonbone-inn-morning") return { ...dusk, label: "Astra 6.3 · dusk", latest: false } // another time of day, so morning opens on its own
}

// Every separate build of a place, its usual alternative first. Most places have one or none. The square, its clan
// conflict and the Forgotten Temple keep the one before Codex 6's too.
export function alternativesFor(set: string): Choice[] {
  const first = alternativeFor(set)
  const made = madeFor(set)
  if (made) return first ? [made, first] : [made]
  if (!first) return []
  if (first === forest) return [wild, forest]
  if (set === "realm-of-myr/old-standing-stones") return [oath, first]
  if (set === "realm-of-myr/thalberns-forest-home") return [homestead, first]
  if (set === "realm-of-myr/dragonbone-inn" || set === "realm-of-myr/dragonbone-inn-morning") return [wyrm(set.endsWith("morning")), first]
  if (KORDAVOS_META[set]?.older) {
    const meta = KORDAVOS_META[set]
    return [first, { ...first, id: meta.olderId ?? "original", label: meta.olderLabel ?? "Original", load: meta.older! }]
  }
  if (TEMPLES[set]) return [first, { ...first, id: "original", label: "Original", load: async () => ({ look: (await import("./looks-earlier")).originalSet(set) }) }]
  if (first.id !== "codex-6" || !GATE_AND_SQUARE[set]) return [first]
  return [first, { ...first, id: "original", label: "Original", load: async () => ({ look: (await import("./looks-earlier")).ORIGINAL_SQUARES[set] }) }]
}

// A set can have two previews before either one enters play.
export async function comparisonPreview(set: string, id?: string) {
  const choice = alternativeFor(set)
  if (choice && id === choice.id && LOOKS[set]?.play === false) {
    const { look } = await choice.load()
    return look.buildId === id && look.play === false ? look : null
  }
  return previewLook(set, id)
}

// The look the library shows for a place: the one its address asks for, or the newest. "current" is the played look.
export function libraryLook(set: string, asked?: string): string {
  const choice = alternativeFor(set)
  if (asked) {
    if (set === "realm-of-myr/dragonbone-inn" && asked === "codex") return "current"
    if (choice && asked === choice.formerId) return choice.id
    if (choice && asked === choice.previousId) return "current"
    return asked
  }
  return choice?.latest ? choice.id : "current"
}
