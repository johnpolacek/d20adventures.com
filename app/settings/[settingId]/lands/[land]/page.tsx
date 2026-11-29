import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { shareImage } from "@/lib/images"
import { getCachedSetting } from "@/lib/setting-cache"
import { share } from "@/lib/share"
import { firstSentence, hangLands } from "../../_gallery/data"
import { Ground, LandPage } from "../../_gallery/gallery"

type Props = { params: Promise<{ settingId: string; land: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { settingId, land: landSlug } = await props.params
  const setting = await getCachedSetting(settingId).catch(() => null)
  const land = setting && hangLands(setting, settingId).find((l) => l.slug === landSlug)
  if (!setting || !land) return {}
  return share({
    title: `${land.name}, ${setting.name}`,
    path: land.href,
    description: firstSentence(land.location.description),
    image: land.location.image ? { url: shareImage(land.location.image), alt: land.name } : undefined,
  })
}

export default async function SettingLand(props: Props) {
  const { settingId, land: landSlug } = await props.params
  const setting = await getCachedSetting(settingId)
  const lands = hangLands(setting, settingId)
  const land = lands.find((l) => l.slug === landSlug)
  if (!land) notFound()

  return (
    <Ground>
      {/* Keyed by the land, so its picture settles again on each one. */}
      <LandPage key={land.slug} setting={setting} settingId={settingId} land={land} lands={lands} />
    </Ground>
  )
}
