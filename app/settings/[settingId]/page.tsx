import type { Metadata } from "next"
import Link from "next/link"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import { isDev } from "@/lib/auth-utils"
import { shareImage } from "@/lib/images"
import { getCachedSetting } from "@/lib/setting-cache"
import { share } from "@/lib/share"
import type { Setting } from "@/types/setting"
import { hangLands } from "./_gallery/data"
import { Ground, Hub } from "./_gallery/gallery"

export async function generateMetadata(props: { params: Promise<{ settingId: string }> }): Promise<Metadata> {
  const setting = await getCachedSetting((await props.params).settingId).catch(() => null)
  if (!setting) return {}
  return share({ title: setting.name, description: setting.description || `Fantasy 5E adventures in the ${setting.name}, played with an AI Game Master.`, image: setting.image ? { url: shareImage(setting.image), alt: setting.name } : undefined })
}

export default async function SettingHome(props: { params: Promise<{ settingId: string }> }) {
  const { settingId } = await props.params

  let setting: Setting | null = null
  try {
    setting = await getCachedSetting(settingId)
  } catch (err) {
    console.error("Error fetching JSON from S3:", err)
    throw err
  }

  const canEdit = isDev()

  return (
    <Ground>
      <Hub setting={setting} settingId={settingId} lands={hangLands(setting, settingId)} />
      {canEdit && (
        <div className="fixed bottom-[4vh] right-[4vh] z-20 space-y-4 flex flex-col items-end">
          <Link href={`/settings/${settingId}/edit`} className={buttonClassName("ring")} style={buttonStyle("ring")}>
            Edit Setting
          </Link>
        </div>
      )}
    </Ground>
  )
}
