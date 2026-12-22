// The asset library: /settings/realm-of-myr/assets, the same link in the workspace and on the site.
//
//   /effects/ray-of-frost?view=combat           -> cast between two figures in a played encounter
//   /effects?group=spells&coverage=missing      -> spells without a visual
//   /effects/sense?element=fire                 -> replay an effect in the Effects Room
//   /characters                                 -> the party, then every character
//   /places?group=covert-cargo                  -> the places of one adventure
//   /characters/garlan?lod=0&clip=Walk          -> a character: its 3D figure at a detail level and in a clip, or its card
//   /places/dragonbone-inn?view=stage           -> a place, as the stage shows it or as an isometric cut-away
//
// asset-library/address.ts reads and writes these. A link from before the paths (?id=garlan) is sent on to its own.
//
// In development it is read from the disk on every load, and next.config.ts sends /asset-library/characters to the
// workspace's own figures. On the site it shows what `pnpm assets:sync` last published to the public bucket under
// asset-library/: the index, library.json, and the figures. A sync shows there within a minute, with no deploy. A
// place is assembled in the visitor's browser from the sets and stagings this deploy carries. The page is left out
// of search. It wears Ledger, light or dark as the header's switch sets it.

import { attacksWhenCast } from "@d20/gm-core/sheet/spells"
import { spells } from "@d20/srd/spells"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { libraryAddress, movedTo, readAddress } from "@/asset-library/address"
import { loadLibrary } from "@/asset-library/load"
import { CARD_HEIGHT, CARD_WIDTH } from "@/asset-library/og-card"
import { libraryTitle, resolveAssetShare } from "@/asset-library/share"
import { AssetLibrary } from "@/asset-library/ui/library"
import { RenderingComparison } from "@/asset-library/ui/rendering-comparison"
import type { Library } from "@/asset-library/types"
import { LedgerShell } from "@/components/layout/ledger-page"
import { share } from "@/lib/share"
import "../assets.css"

// Keep the rules engine on the server. Only send the attack spell ids for the coverage filter and combat preview.
const attackSpellIds = spells.filter(attacksWhenCast).map((spell) => spell.id)

const LIBRARY_BANNER = {
  url: "/images/share/asset-library.jpg",
  width: 2400,
  height: 1260,
  alt: "Thirteen 3D figures from D20 Adventures, with the Owlbear at the center",
} as const

// A tab shared on its own shows what it holds, not the library's general banner. Counts come from the library.
type TabShare = { description: string; alt: string }
const tabShare = (library: Library, tab: string): TabShare | undefined => {
  const count = (list: unknown[] | undefined, word: string) => (list?.length ? `${list.length} ${word}` : word[0].toUpperCase() + word.slice(1))
  return {
    environments: {
      description: `${count(library.places, "places")} from the Realm of Myr adventures, painted and built as 3D sets.`,
      alt: "Six places from D20 Adventures, including the Gates of Kordavos, the Old Standing Stones and the Dragonbone Inn",
    },
    characters: {
      description: `${count(library.characters, "characters")} from the Realm of Myr adventures, many as animated 3D figures.`,
      alt: "Six 3D figures from D20 Adventures: Thalbern, Lyra, the Owlbear, Wollandora, Branka and Poppen",
    },
    weapons: {
      description: "Swords, axes, hammers and bows, held and swung by the heroes in 3D.",
      alt: "Thalbern with a greataxe, Branka with a warhammer and Wollandora drawing a longbow",
    },
    equipment: {
      description: "Armor, shields, cloaks and magic items to try on the heroes in 3D.",
      alt: "Branka in chain mail with a heater shield, Garlan in a breastplate with a kite shield and Thalbern in an elven cloak",
    },
    props: {
      description: `${count(library.props, "props")} built in 3D, from an iron-bound strongbox to a golden key.`,
      alt: "Eight 3D props from D20 Adventures, including a strongbox, a globe, a map and a stone throne",
    },
    effects: {
      description: `All ${spells.length} SRD spells as 3D effects you can cast in the browser.`,
      alt: "Twelve 3D spell effects from D20 Adventures, including Fireball, Chain Lightning and Cure Wounds",
    },
  }[tab]
}

type AssetsProps = {
  params: Promise<{ settingId: string; path?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

async function read(props: AssetsProps) {
  const [{ settingId, path = [] }, raw, library] = await Promise.all([props.params, props.searchParams, loadLibrary()])
  if (!library || library.setting !== settingId) return null
  const query = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]))
  const fields = readAddress(library, path, query)
  return fields && { library, path, query, fields }
}

export async function generateMetadata(props: AssetsProps): Promise<Metadata> {
  const here = await read(props)
  if (!here) return {}
  const { library, fields } = here
  const robots = { index: false, follow: false }
  const asset = resolveAssetShare(library, fields)
  if (asset) {
    const image = asset.ogImagePath ? { url: asset.ogImagePath, width: CARD_WIDTH, height: CARD_HEIGHT, alt: asset.alt } : LIBRARY_BANNER
    return { ...share({ title: asset.title, description: asset.description, path: asset.path, image }), robots }
  }
  const title = libraryTitle(library, fields)
  const tab = tabShare(library, fields.tab ?? "")
  if (tab) {
    const image = { url: `/images/share/asset-library-${fields.tab === "environments" ? "places" : fields.tab}.jpg`, width: 1200, height: 630, alt: tab.alt }
    return { ...share({ title, path: libraryAddress(library, { tab: fields.tab }), description: tab.description, image }), robots }
  }
  const description = `The pictures, 3D figures and sets behind the ${library.settingName.replace(/^the\s+/i, "")} adventures.`
  return { ...share({ title, path: libraryAddress(library, { tab: fields.tab }), description, image: LIBRARY_BANNER }), robots }
}

export default async function SettingAssets(props: AssetsProps) {
  const here = await read(props)
  if (!here) notFound()
  const { library, path, query, fields } = here
  const comparing = process.env.NODE_ENV === "development" && query.compare === "rendering"
  const moved = comparing ? null : movedTo(library, path, query, fields)
  if (moved) redirect(moved)
  return (
    <LedgerShell>
      {comparing ? <RenderingComparison /> : <AssetLibrary attackSpellIds={attackSpellIds} library={library} files="/asset-library/characters" />}
    </LedgerShell>
  )
}
