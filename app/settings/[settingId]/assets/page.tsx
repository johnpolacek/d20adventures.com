// The asset library: /settings/realm-of-myr/assets, the same link in the workspace and on the site.
//
//   ?spell=ray-of-frost&view=combat&scene=stones -> cast between two figures in a played encounter
//   ?tab=effects&group=spells&coverage=missing -> spells without a visual
//   ?tab=effects&effect=sense&element=arcane -> replay a spell in the Effects Room
//   ?tab=characters                           -> the party, then every character
//   ?tab=environments&group=covert-cargo      -> the places of one adventure
//   ?id=garlan&lod=1&clip=Walk                -> a character: its 3D figure at a detail level and in a clip, or its card
//   ?env=dragonbone-inn&view=iso -> a place, as the stage shows it or as an isometric cut-away
//
// In development it is read from the disk on every load, and next.config.ts sends /asset-library/characters to the
// workspace's own figures. On the site it shows what `pnpm assets:sync` last published to the public bucket under
// asset-library/: the index, library.json, and the figures. A sync shows there within a minute, with no deploy. A
// place is assembled in the visitor's browser from the sets and stagings this deploy carries. The page is left out
// of search. It wears Ledger, light or dark as the header's switch sets it.

import { attacksWhenCast } from "@d20/gm-core/sheet/spells"
import { spells } from "@d20/srd/spells"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { loadLibrary } from "@/asset-library/load"
import { CARD_HEIGHT, CARD_WIDTH } from "@/asset-library/og-card"
import { resolveAssetShare } from "@/asset-library/share"
import { AssetLibrary } from "@/asset-library/ui/library"
import { RenderingComparison } from "@/asset-library/ui/rendering-comparison"
import { LedgerShell } from "@/components/layout/ledger-page"
import { share } from "@/lib/share"
import "./assets.css"

// Keep the rules engine on the server. Only send the attack spell ids for the coverage filter and combat preview.
const attackSpellIds = spells.filter(attacksWhenCast).map((spell) => spell.id)

const LIBRARY_BANNER = {
  url: "/images/share/asset-library.jpg",
  width: 2400,
  height: 1260,
  alt: "Thirteen 3D figures from D20 Adventures, with the Owlbear at the center",
} as const

// A tab shared on its own shows what it holds, not the library's general banner. Counts come from the library.
type TabShare = { title: string; description: string; alt: string }
const tabShare = (library: NonNullable<Awaited<ReturnType<typeof loadLibrary>>> | null, tab: string): TabShare | undefined => {
  const count = (list: unknown[] | undefined, word: string) => (list?.length ? `${list.length} ${word}` : word[0].toUpperCase() + word.slice(1))
  return {
    environments: {
      title: "Places",
      description: `${count(library?.places, "places")} from the Realm of Myr adventures, painted and built as 3D sets.`,
      alt: "Six places from D20 Adventures, including the Gates of Kordavos, the Old Standing Stones and the Dragonbone Inn",
    },
    characters: {
      title: "Characters",
      description: `${count(library?.characters, "characters")} from the Realm of Myr adventures, many as animated 3D figures.`,
      alt: "Six 3D figures from D20 Adventures: Thalbern, Lyra, the Owlbear, Wollandora, Branka and Poppen",
    },
    weapons: {
      title: "Weapons",
      description: "Swords, axes, hammers and bows, held and swung by the heroes in 3D.",
      alt: "Thalbern with a greataxe, Branka with a warhammer and Wollandora drawing a longbow",
    },
    equipment: {
      title: "Equipment",
      description: "Armor, shields, cloaks and magic items to try on the heroes in 3D.",
      alt: "Branka in chain mail with a heater shield, Garlan in a breastplate with a kite shield and Thalbern in an elven cloak",
    },
    props: {
      title: "Props",
      description: `${count(library?.props, "props")} built in 3D, from an iron-bound strongbox to a golden key.`,
      alt: "Eight 3D props from D20 Adventures, including a strongbox, a globe, a map and a stone throne",
    },
    effects: {
      title: "Spell Effects",
      description: `All ${spells.length} SRD spells as 3D effects you can cast in the browser.`,
      alt: "Twelve 3D spell effects from D20 Adventures, including Fireball, Chain Lightning and Cure Wounds",
    },
  }[tab]
}

type AssetsProps = {
  params: Promise<{ settingId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(props: AssetsProps): Promise<Metadata> {
  const [{ settingId }, searchParams, library] = await Promise.all([props.params, props.searchParams, loadLibrary()])
  const home = `/settings/${settingId}/assets`
  if (library && library.setting === settingId) {
    const asset = resolveAssetShare(library, searchParams)
    if (asset) {
      return {
        ...share({
          title: asset.title,
          description: asset.description,
          path: asset.path,
          image: asset.ogImagePath ? { url: asset.ogImagePath, width: CARD_WIDTH, height: CARD_HEIGHT, alt: asset.alt } : LIBRARY_BANNER,
        }),
        robots: { index: false, follow: false },
      }
    }
  }
  const settingName = library?.setting === settingId ? library.settingName : "The Realm of Myr"
  const settingShort = settingName.replace(/^the\s+/i, "")
  const tabId = typeof searchParams.tab === "string" ? searchParams.tab : ""
  const tab = tabShare(library, tabId)
  if (tab) {
    const image = { url: `/images/share/asset-library-${tabId === "environments" ? "places" : tabId}.jpg`, width: 1200, height: 630, alt: tab.alt }
    return {
      ...share({ title: `${tab.title} · Asset Library`, path: `${home}?tab=${tabId}`, description: tab.description, image }),
      robots: { index: false, follow: false },
    }
  }
  return {
    ...share({
      title: `Asset Library · ${settingName}`,
      path: home,
      description: `The pictures, 3D figures and sets behind the ${settingShort} adventures.`,
      image: LIBRARY_BANNER,
    }),
    robots: { index: false, follow: false },
  }
}

export default async function SettingAssets(props: AssetsProps) {
  const { settingId } = await props.params
  const library = await loadLibrary()
  if (!library || library.setting !== settingId) notFound()
  const raw = await props.searchParams
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]))
  return (
    <LedgerShell>
      {process.env.NODE_ENV === "development" && params.compare === "rendering" ? (
        <RenderingComparison />
      ) : (
        <AssetLibrary attackSpellIds={attackSpellIds} library={library} config={{ home: `/settings/${settingId}/assets`, files: "/asset-library/characters" }} params={params} />
      )}
    </LedgerShell>
  )
}
