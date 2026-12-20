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

// A tab shared on its own shows what it holds, not the library's general banner.
const TAB_SHARES: Record<string, { title: string; description: string; image: { url: string; width: number; height: number; alt: string } }> = {
  effects: {
    title: "Spell Effects",
    description: "All 339 SRD spells as 3D effects you can cast in the browser.",
    image: {
      url: "/images/share/asset-library-effects.jpg",
      width: 1200,
      height: 630,
      alt: "Twelve 3D spell effects from D20 Adventures, including Fireball, Chain Lightning and Cure Wounds",
    },
  },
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
  const tab = typeof searchParams.tab === "string" ? TAB_SHARES[searchParams.tab] : undefined
  if (tab) {
    return {
      ...share({ title: `${tab.title} · Asset Library`, path: `${home}?tab=${searchParams.tab}`, description: tab.description, image: tab.image }),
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
