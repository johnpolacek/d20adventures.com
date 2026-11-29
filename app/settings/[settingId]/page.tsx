import { Heading } from "@d20/ui/typography/heading"
import Link from "next/link"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import ImageHeader from "@d20/ui/image-header"
import { isDev } from "@/lib/auth-utils"
import { getCachedSetting } from "@/lib/setting-cache"
import type { Metadata } from "next"
import { share } from "@/lib/share"
import { headerImage, shareImage } from "@/lib/images"
import type { Setting } from "@/types/setting"
import { PEOPLES } from "@d20/gm-core/character/peoples"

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
    <div className="flex min-h-screen flex-col relative">
      <div className="fade-in delay-150 relative z-10">
        <ImageHeader {...headerImage(setting.image)} title={setting.name} imageAlt={setting.name} />
        {canEdit && (
          <div className="fixed bottom-[4vh] right-[4vh] z-20 space-y-4 flex flex-col items-end">
            <Link href={`/settings/${settingId}/edit`} className={buttonClassName("ring")} style={buttonStyle("ring")}>Edit Setting</Link>
          </div>
        )}
        <div className="max-w-3xl mx-auto -mt-32 relative z-10 whitespace-pre-line">
          <div className="flex justify-center mb-8">
            <Link href={`/settings/${settingId}/play`} className={buttonClassName("epic", undefined)} style={buttonStyle("epic", undefined)}>
              Go to Adventures
            </Link>
          </div>
          <p>{setting.description}</p>
          {setting.technology && (
            <>
              <Heading variant="h3" as="h4" className="mt-6 mb-1">Technology</Heading>
              <p>{setting.technology}</p>
            </>
          )}
          {setting.magic && (
            <>
              <Heading variant="h3" as="h4" className="mt-6 mb-1">Magic</Heading>
              <p>{setting.magic}</p>
            </>
          )}
          {settingId === "realm-of-myr" && (
            <>
              <Heading variant="h3" as="h4" className="mt-6 mb-1">Peoples of Myr</Heading>
              {/* The peoples a hero can come from, as the hero creator offers them (packages/gm-core/src/character/peoples.ts). */}
              <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                {PEOPLES.map((people) => (
                  <div key={people.id} className="whitespace-normal">
                    <dt className="font-display text-lg text-accent-200">{people.name}</dt>
                    <dd className="text-sm opacity-80">{people.species.join(", ")}</dd>
                    <dd className="mt-1">{people.summary}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
        <div id="locations" className="pb-16">
          {setting.locations.map((location, index) => (
            <div key={index} className="w-full relative">
              <div className="flex flex-col pt-16">
                <Heading variant="h3" as="h4">{location.name}</Heading>

                <ImageHeader topBorder variant="semicompact" {...headerImage(location.image)} title={location.name} imageAlt={location.name} />

                <div className="max-w-3xl mx-auto -mt-32 relative z-10 whitespace-pre-line">
                  <div className="whitespace-pre-line">
                    <p>{location.description}</p>
                  </div>

                  {location.history && (
                    <>
                      <Heading variant="h4" as="h5" className="mt-4 mb-1 text-accent-400">History</Heading>
                      <div className="whitespace-pre-line">
                        <p>{location.history}</p>
                      </div>
                    </>
                  )}

                  {location.inhabitants && (
                    <>
                      <Heading variant="h4" as="h5" className="mt-4 mb-1 text-accent-400">Inhabitants</Heading>
                      <div className="whitespace-pre-line">
                        <p>{location.inhabitants}</p>
                      </div>
                    </>
                  )}
                </div>

                {location.organizations.map((org) => (
                  <div key={org.name} className="relative mt-16">
                    <ImageHeader topBorder variant="semicompact" {...headerImage(org.image)} title={org.name} imageAlt={org.name} />
                    <div className="max-w-3xl mx-auto -mt-32 relative z-10 whitespace-pre-line">
                      <p>{org.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
