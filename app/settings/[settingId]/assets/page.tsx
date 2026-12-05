// The asset library: /settings/realm-of-myr/assets, the same link in the workspace and on the site.
//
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

import type { Metadata } from "next"
import { share } from "@/lib/share"
import { notFound } from "next/navigation"
import { loadLibrary } from "@/asset-library/load"
import { AssetLibrary } from "@/asset-library/ui/library"
import { LedgerShell } from "@/components/layout/ledger-page"
import "./assets.css"

export const metadata: Metadata = { ...share({ title: "Asset Library · The Realm of Myr", description: "The pictures, 3D figures and sets behind the Realm of Myr adventures.", image: { url: "/images/share/asset-library.jpg", width: 2400, height: 1260, alt: "Thirteen 3D figures from D20 Adventures, with the Owlbear at the center" } }), robots: { index: false, follow: false } }

export default async function SettingAssets(props: { params: Promise<{ settingId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { settingId } = await props.params
  const library = await loadLibrary()
  if (!library || library.setting !== settingId) notFound()
  return (
    <LedgerShell>
      <AssetLibrary library={library} config={{ home: `/settings/${settingId}/assets`, files: "/asset-library/characters" }} params={await props.searchParams} />
    </LedgerShell>
  )
}
