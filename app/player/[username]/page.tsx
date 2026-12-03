import { Heading } from "@d20/ui/typography/heading"
import { currentUser } from "@clerk/nextjs/server"
import Link from "next/link"
import { redirect } from "next/navigation"
import type { CSSProperties } from "react"
import { getAdventuresForUser } from "@/app/_actions/adventure"
import { getPracticeReportsForUser } from "@/app/_actions/adventure-reports"
import { getUserCharacters } from "@/lib/heroes/user-characters"
import FullPageImage from "@/components/layout/fullpage-image"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { pictureAt } from "@/lib/images"
import { loadAdventurePlanForRuntime } from "@/lib/wiki-adventures/plan-view"
import type { PCTemplate } from "@/types/character"
import { CharacterGrid } from "./components/character-grid"
import { RemoveAdventureButton } from "./components/remove-adventure-button"

export default async function PlayerProfilePage(props: { params: Promise<{ username: string }> }) {
  const { username } = await props.params
  const user = await currentUser()

  if (!user) {
    redirect("/sign-in")
  }

  const isPlayer = user.username === username

  if (!isPlayer) {
    redirect("/")
  }

  // Fetch the user's characters from S3
  let characters: PCTemplate[] = []
  let characterFiles: string[] = []
  try {
    characters = await getUserCharacters(user.id)
    characterFiles = characters.map((c) => c.id)
  } catch {
    characters = []
    characterFiles = []
  }

  // Fetch the user's adventures
  const adventures = await getAdventuresForUser()
  const practiceReports = await getPracticeReportsForUser(20)

  // Fetch adventure plan images for each adventure (cache by planId)
  const planImageCache: Record<string, string> = {}
  for (const adv of adventures) {
    const planId = (adv as any).planId || (adv as any).adventurePlanId
    const settingId = (adv as any).settingId
    if (planId && settingId && !planImageCache[planId]) {
      try {
        const plan = await loadAdventurePlanForRuntime(settingId, planId)
        if (plan && typeof plan === "object" && "image" in plan && typeof plan.image === "string" && plan.image) {
          planImageCache[planId] = pictureAt(plan.image, 480)
        }
      } catch {}
    }
  }

  return (
    <FullPageImage>
      <div className="relative z-10 p-12 mt-12">
        {isPlayer ? (
          <>
            <p className="text-white/70 w-full text-center italic">Welcome back to D20 Adventures, {user.firstName}!</p>
            {characters.length > 0 ? (
              <div className="mt-8">
                <Heading variant="h2" className="mb-8 w-full text-center" style={textShadowSpreadLight}>
                  Your Characters
                </Heading>
                <CharacterGrid username={user.username!} characters={characters} characterFiles={characterFiles} />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-4 pt-12">
                <div className="max-w-md space-y-6 text-center rounded-lg bg-black/50 ring-8 ring-black/30 border border-white/10 p-8">
                  <p className="text-lg">
                    You don&apos;t have any characters yet. <br />
                    Join an adventure to get started.
                  </p>
                  <Link href="/settings/realm-of-myr/play" className={buttonClassName("epic", "sm", "text-sm")} style={buttonStyle("epic", "sm")}>
                    Join an Adventure
                  </Link>
                </div>
              </div>
            )}
            {/* Adventures Section */}
            <div className="mt-16">
              <Heading variant="h2" className="mb-8 w-full text-center" style={textShadowSpreadLight}>
                Your Adventures
              </Heading>
              {adventures.length > 0 ? (
                <div className="flex flex-wrap gap-6 justify-center">
                  {adventures.map((adv: any, i: number) => (
                    <div key={adv._id} data-adventure-card className="enter-rise w-full sm:w-1/2 md:w-1/3 lg:w-1/4" style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                      <div className="relative bg-black rounded-lg overflow-hidden flex flex-col items-center ring-8 ring-black/30 border border-white/10 pb-6 font-display">
                        {/* The owner may remove a game the site ran. A hosted one is ended from the desktop app. */}
                        {adv.ownerId === user.id && !adv.host && <RemoveAdventureButton adventureId={adv._id} title={adv.title} />}
                        {/* Adventure Image */}
                        {(() => {
                          const planId = adv.planId || adv.adventurePlanId
                          const img = planImageCache[planId]
                          return img ? (
                            <div className="w-full h-32 relative">
                              <Image src={img} alt={adv.title} fill={true} className="object-cover w-full h-full" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                            </div>
                          ) : (
                            <div className="w-full h-32 flex items-center justify-center bg-black/60 text-white/60 text-xs">No Image</div>
                          )
                        })()}
                        <span className="text-white text-xl text-center px-2 truncate w-full my-2">{adv.title}</span>
                        <div className="flex items-center gap-2 mb-3">
                          <span className={`text-3xs px-2 py-1 rounded font-mono ${adv.runType === "practice" ? "bg-accent-700/50 text-accent-100" : "bg-primary-500/50 text-primary-50"}`}>
                            {(adv.runType ?? "campaign") === "practice" ? "Practice" : "Campaign"}
                          </span>
                          <span className="text-3xs px-2 py-1 rounded font-mono bg-white/10 text-white/80">{adv.status || "active"}</span>
                        </div>
                        <Link href={`/settings/${adv.settingId}/${adv.planId || adv.adventurePlanId}/${adv._id || adv.id}`} className={buttonClassName("epic", "sm", "text-sm")} style={buttonStyle("epic", "sm")}>
                          {adv.status === "active" ? "Continue" : "View"}
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-white/60 italic">You are not part of any adventures yet.</div>
              )}
            </div>

            <div className="mt-16">
              <Heading variant="h2" className="mb-8 w-full text-center" style={textShadowSpreadLight}>
                Practice Reports
              </Heading>
              {practiceReports.length > 0 ? (
                <div className="max-w-4xl mx-auto space-y-3">
                  {practiceReports.map((report, i) => (
                    <div key={report.id} className="enter-rise rounded-lg border border-white/20 bg-black/50 p-4" style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-display text-lg text-accent-200">{report.adventureTitle}</div>
                        <div className="text-xs font-mono text-white/70">{new Date(report.createdAt).toLocaleString()}</div>
                      </div>
                      <div className="text-sm text-white/70 mt-1">
                        {report.findingsCount} findings • {report.status}
                      </div>
                      {report.summary ? <p className="text-sm text-white/85 mt-2 line-clamp-3">{report.summary}</p> : null}
                      <div className="mt-3">
                        <Button variant="outline" size="sm" render={<Link href={`/settings/${report.settingId}/${report.planId}/${report.adventureId}`} />}>Open Run</Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-white/60 italic">No practice reports yet.</div>
              )}
            </div>
          </>
        ) : (
          <p className="text-lg">Player Profile: {user.username}</p>
        )}
      </div>
    </FullPageImage>
  )
}
