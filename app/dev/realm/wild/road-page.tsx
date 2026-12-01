// The page both addresses render: /dev/realm/wild for the realm, /dev/realm/wild/<place or order> for one stop.
import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { getCachedSetting } from "@/lib/setting-cache"
import { buildRoad, findSlug } from "./data"
import { Journey } from "./journey"

const SETTING = "realm-of-myr"
export const BASE = "/dev/realm/wild"

export async function RoadPage({ slug, reading, finding }: { slug: string; reading: boolean; finding?: boolean }) {
  if (!isDev()) notFound()
  const setting = await getCachedSetting(SETTING)
  const road = buildRoad({ ...setting, id: setting.id ?? SETTING })
  if (slug && !findSlug(road, slug)) notFound()
  return <Journey road={road} base={BASE} initial={slug} reading={reading} finding={finding} adventures={`/settings/${SETTING}/play`} />
}
