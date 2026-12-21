import { Heading } from "@d20/ui/typography/heading"
import Link from "next/link"
import type { CSSProperties } from "react"
import { textShadow } from "@d20/ui/typography/styles"
import { journeyOrder, kordavosJourney } from "@d20/ui/adventure/kordavos-journey"
import { cn } from "@d20/ui/utils"
import { Chip, SectionDivider } from "@d20/ui/site"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import { Card, CardContent } from "@d20/ui/card"
import ImageHeader from "@d20/ui/image-header"
import Image from "@d20/ui/native-image"
import { partyLabel } from "@/components/views/adventure-preview"
import { getCachedSetting, getCachedSettingAdventures } from "@/lib/setting-cache"
import type { Metadata } from "next"
import { share } from "@/lib/share"
import { headerImage, picture, shareImage } from "@/lib/images"
import { getLocalWikiAdventureDefinition, playsOnSite } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { Setting } from "@/types/setting"

export async function generateMetadata(props: { params: Promise<{ settingId: string }> }): Promise<Metadata> {
  const setting = await getCachedSetting((await props.params).settingId).catch(() => null)
  if (!setting) return {}
  return share({ title: `${setting.name} Adventures`, description: setting.description || `Fantasy 5E adventures in the ${setting.name}, played with an AI Game Master.`, image: setting.image ? { url: shareImage(setting.image), alt: setting.name } : undefined })
}

export default async function SettingAdventures(props: { params: Promise<{ settingId: string }> }) {
  const { settingId } = await props.params

  let setting: Setting | null = null
  try {
    setting = await getCachedSetting(settingId)
  } catch (err) {
    console.error("Error fetching JSON from S3:", err)
    throw err
  }

  // Wiki-backed settings list their compiled adventures, others the legacy S3 AdventurePlan JSON.
  let adventures: AdventurePlan[] = []
  let publishedAdventures: AdventurePlan[] = []
  try {
    adventures = await getCachedSettingAdventures(settingId)
    publishedAdventures = adventures.filter((a) => !a.draft)
  } catch (err) {
    console.error("Error fetching adventure files:", err)
  }

  const featuredAdventure = publishedAdventures.find((a) => getLocalWikiAdventureDefinition(settingId, a.id)?.featured)
  // The solo adventure that plays here in the browser leads the rest, since a visitor can start it now.
  const isDemo = (a: AdventurePlan) => playsOnSite(settingId, a.id) && a.party[0] === 1 && a.party[1] === 1
  const demo = publishedAdventures.find(isDemo)
  const journey = settingId === "realm-of-myr" && featuredAdventure?.id === kordavosJourney.featuredId ? kordavosJourney : null
  const otherAdventures = publishedAdventures.filter((a) => a !== featuredAdventure).sort(journey ? journeyOrder : (a, b) => Number(isDemo(b)) - Number(isDemo(a)))

  const featuredCard = featuredAdventure && (
    <Link href={`/settings/${settingId}/${featuredAdventure.id}`} className="enter-rise block relative z-10 pt-8 [--i:5]">
      <Card variant="pick" className="w-full border-accent-400/50 scale-[0.98] md:flex-row transition-[scale,box-shadow,background-color] duration-200">
        <div className="relative aspect-video md:aspect-auto md:w-3/5 md:min-h-[380px]">
          <div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-black to-transparent z-[9] hidden md:block" />
          <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-black to-transparent z-[9] md:hidden" />
          <Image {...picture(featuredAdventure.image, "(min-width: 768px) 60vw, 100vw")} alt="" fill className="object-cover" />
        </div>
        <div className="md:w-2/5 flex flex-col items-center justify-center gap-4 px-8 py-8">
          <span className="text-accent-400/90 font-display text-sm font-bold tracking-label">Featured Adventure</span>
          <Heading variant="h2" style={textShadow}>
            {featuredAdventure.title}
          </Heading>
          <div className="flex flex-wrap justify-center gap-2">
            <span className="bg-white/10 text-white text-3xs font-mono px-2 py-1 rounded">{partyLabel(featuredAdventure.party)}</span>
            {playsOnSite(settingId, featuredAdventure.id) && <span className="bg-white/10 text-white text-3xs font-mono px-2 py-1 rounded">Play in Browser</span>}
            {featuredAdventure.premadePlayerCharacters && featuredAdventure.premadePlayerCharacters.length > 0 && (
              <span className="bg-accent-500/90 text-black text-3xs font-mono px-2 py-1 rounded font-semibold">Premade Characters</span>
            )}
          </div>
          <div className={cn("text-zinc-300 text-base", !journey && "line-clamp-5")}>{journey?.featuredTeaser || featuredAdventure.teaser || featuredAdventure.overview}</div>
          {journey && <p className="text-accent-200">{journey.invitation}</p>}
          <span className={buttonClassName("epic", undefined, "pointer-events-none mt-2")} style={buttonStyle("epic")}>
            View Adventure
          </span>
        </div>
      </Card>
    </Link>
  )

  return (
    <div className="flex min-h-screen flex-col relative">
      <div className="fade-in delay-150 relative z-10">
        <ImageHeader variant="semicompact" {...headerImage(setting.image)} title={setting.name} subtitle="Adventures" imageAlt={setting.name} />
        <div className="max-w-4xl xl:max-w-6xl mx-auto -mt-12 relative z-10 whitespace-pre-line">
          <div className="mb-8 text-center">
            {!journey && featuredCard}
            {journey && (
              <div className="px-5 pt-8">
                <SectionDivider>{journey.title}</SectionDivider>
                <p className="mx-auto max-w-2xl text-balance leading-relaxed text-zinc-200">{journey.intro}</p>
              </div>
            )}
            {demo && (
              <p className="mx-auto max-w-2xl px-6 pt-4 text-balance text-sm leading-relaxed text-zinc-300 whitespace-normal">
                <Link href={`/settings/${settingId}/${demo.id}`} className="text-accent-300 underline underline-offset-2 transition-colors duration-150 hover:text-accent-200">
                  {demo.title}
                </Link>{" "}
                plays solo in your browser. {journey ? "To carry your heroes and choices forward, start in the" : "The others are hosted from the"}{" "}
                <Link href="/playtest" className="text-accent-300 underline underline-offset-2 transition-colors duration-150 hover:text-accent-200">
                  desktop app
                </Link>
                . Friends can join from the web.
              </p>
            )}
            {publishedAdventures.length > 0 ? (
              // Two across when a journey has two intro chapters; three across from lg up for larger sets.
              <div
                className={cn(
                  "grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10 px-3 pt-6 pb-2 md:auto-rows-fr",
                  otherAdventures.length === 2
                    ? "mx-auto max-w-4xl"
                    : "lg:grid-cols-3 md:max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 md:max-lg:[&>*:last-child:nth-child(odd)]:mx-auto md:max-lg:[&>*:last-child:nth-child(odd)]:w-[calc(50%-1rem)]"
                )}
              >
                {otherAdventures.map((adventure, index) => {
                  const chapter = journey?.chapter(adventure.id)
                  return (
                    <Link
                      key={adventure.id}
                      href={`/settings/${settingId}/${adventure.id}`}
                      className="enter-rise block h-full"
                      // The page fades in after a short wait, so the cards start their rise then.
                      style={{ "--i": 6 + Math.min(index, 6) } as CSSProperties}
                    >
                      <Card variant="pick" className="w-full h-full transition-[scale,box-shadow,background-color] duration-200">
                        <div className="relative aspect-video min-h-48 w-full">
                          {chapter && <Chip className="absolute top-3 left-3 z-10 text-xs text-accent-300">Part {chapter.number}</Chip>}
                          <div className="absolute top-3 right-3 z-10 flex gap-2 flex-col items-end">
                            <span className="bg-black/80 text-white text-3xs font-mono px-2 py-1 rounded">{partyLabel(adventure.party)}</span>
                            {playsOnSite(settingId, adventure.id) && <span className="bg-black/80 text-white text-3xs font-mono px-2 py-1 rounded">Play in Browser</span>}
                            {adventure.premadePlayerCharacters && adventure.premadePlayerCharacters.length > 0 && (
                              <span className="bg-accent-500/90 text-black text-3xs font-mono px-2 py-1 rounded font-semibold">Premade Characters</span>
                            )}
                          </div>
                          <div style={textShadow} className="absolute bottom-2 inset-x-2 text-white text-balance text-center font-display text-xl leading-tight z-10">
                            {adventure.title}
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-black to-transparent z-[9]" />
                          <Image {...picture(adventure.image, "(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw")} alt="" fill className="object-cover" />
                        </div>
                        <CardContent className="flex-1 flex flex-col">
                          <div className="relative z-10 flex-1 flex flex-col">
                            <div className={cn("text-zinc-300 text-base mt-3 flex-1", !chapter && "line-clamp-4")}>{chapter?.teaser || adventure.teaser || adventure.overview}</div>
                            <div className="mt-4 mb-6 w-full flex justify-center">
                              <span className={buttonClassName("epic", "sm", "text-sm pointer-events-none")} style={buttonStyle("epic", "sm")}>
                                View Adventure
                              </span>
                            </div>
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 h-1/4 bg-gradient-to-tl from-black/50 to-transparent" />
                        </CardContent>
                      </Card>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <p className="py-8 text-zinc-300">Adventures are temporarily unavailable.</p>
            )}
            {journey && featuredCard}
          </div>

          <div className="text-center">
            <Heading variant="h3" as="h4" className="inline-block bg-black/50 px-8 py-2 rounded my-4 text-center">Setting Overview</Heading>
          </div>
          <div className="px-8 max-w-4xl mx-auto">
            <p>{setting.description}</p>
          </div>
          <div className="flex justify-center pt-8 pb-24">
            <Link href={`/settings/${settingId}`} className={buttonClassName("epic", undefined)} style={buttonStyle("epic", undefined)}>
              Go To Setting
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
