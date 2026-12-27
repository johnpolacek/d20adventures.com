import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { CopyHostLink } from "@/components/host/host-playbill"
import { getPublicHostPage } from "@/lib/host/profile"
import { trackShareLinkVisit } from "@/lib/host/share-visits"
import { share } from "@/lib/share"

export const dynamic = "force-dynamic"

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "D20"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function settingLabel(settingId: string): string {
  return settingId
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ")
}

export async function generateMetadata(props: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await props.params
  const data = await getPublicHostPage(handle)
  if (!data) return share({ title: `@${handle}`, path: `/@${handle}` })

  const { profile, live } = data
  const title = live ? `${profile.displayName} — Live: ${live.title}` : `${profile.displayName} (@${profile.handle})`
  const description = live
    ? `${profile.displayName} is hosting ${live.title} on D20 Adventures${live.openSeats > 0 ? ` (${live.openSeats} open ${live.openSeats === 1 ? "seat" : "seats"})` : ""}.`
    : profile.bio || `Join ${profile.displayName}'s tabletop 5e games on D20 Adventures.`
  const image = live?.imageUrl ? { url: live.imageUrl, width: 1280, height: 720, alt: live.title } : undefined

  return share({
    title,
    cardTitle: title,
    path: `/@${profile.handle}`,
    description,
    image,
  })
}

export default async function HostPage(props: { params: Promise<{ handle: string }> }) {
  const { handle } = await props.params
  const data = await getPublicHostPage(handle)
  if (!data) notFound()

  const { profile, live, sessionsHosted, campaigns } = data
  await trackShareLinkVisit({
    kind: "host_profile",
    target: profile.handle,
    planId: live?.planId,
  })
  const initials = initialsOf(profile.displayName)
  const isLive = Boolean(live)

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#0b0a09] text-white">
      <main className="mx-auto grid w-full max-w-[1180px] grid-cols-1 items-start gap-7 px-5 py-9 lg:grid-cols-[310px_minmax(0,1fr)] lg:gap-9 lg:py-12">
        {/* Sticky Host Identity Rail */}
        <aside className="rounded-[4px] border border-accent-300/20 bg-[#13100d] p-5 lg:sticky lg:top-20">
          <div className="flex items-center gap-3.5">
            <div
              className={`grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full border-2 font-display text-lg font-bold text-accent-200 ${
                isLive ? "border-accent-300" : "border-white/25"
              }`}
              style={{ background: "radial-gradient(circle at 30% 30%, #3d2e18, #14100b)" }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <Heading variant="h1" className="truncate font-display text-xl font-semibold leading-tight text-white">
                {profile.displayName}
              </Heading>
              <p className="mt-0.5 truncate font-mono text-xs text-accent-200">@{profile.handle}</p>
            </div>
          </div>

          {live ? (
            <div className="mt-4 flex items-center justify-between rounded-[3px] border border-roll-success/45 bg-roll-success/10 px-3 py-2 font-mono text-4xs uppercase tracking-label text-roll-success">
              <span>● Live Now</span>
              <span>{live.openSeats > 0 ? `${live.openSeats} Open ${live.openSeats === 1 ? "Seat" : "Seats"}` : "Table Full"}</span>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between rounded-[3px] border border-white/15 bg-white/[0.04] px-3 py-2 font-mono text-4xs uppercase tracking-label text-white/60">
              <span>Offline</span>
              <span>{profile.schedule || "Between Sessions"}</span>
            </div>
          )}

          {profile.bio && <p className="mt-3.5 font-serif text-sm leading-relaxed text-white/80">{profile.bio}</p>}

          <div className="mt-4">
            <CopyHostLink handle={profile.handle} />
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-3.5 font-sans text-xs">
            {profile.schedule && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-white/55">Usual Time</dt>
                <dd className="text-right font-medium text-white">{profile.schedule}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-white/55">Sessions Run</dt>
              <dd className="text-right font-medium text-white">
                {sessionsHosted} {sessionsHosted === 1 ? "hosted" : "hosted"}
              </dd>
            </div>
            {profile.heroPolicy && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-white/55">Heroes</dt>
                <dd className="text-right font-medium text-white">{profile.heroPolicy}</dd>
              </div>
            )}
            {profile.voicePolicy && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-white/55">Voice</dt>
                <dd className="text-right font-medium text-white">{profile.voicePolicy}</dd>
              </div>
            )}
          </dl>
        </aside>

        {/* Right Stage Feed */}
        <section className="space-y-7">
          {live ? (
            <article className="overflow-hidden rounded-[4px] border border-accent-300/35 bg-[#13100d]">
              <div className="relative aspect-[16/8] w-full overflow-hidden bg-black">
                {live.imageUrl ? (
                  <Image src={live.imageUrl} alt={live.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#211a12] via-[#13100d] to-black" />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{ background: "linear-gradient(to top, #13100d 0%, rgba(19,16,13,0.28) 45%, transparent 100%)" }}
                />
                <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-2 rounded-[3px] border border-roll-success/60 bg-black/80 px-2.5 py-1 font-mono text-4xs uppercase tracking-label text-roll-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-roll-success" />
                  {live.status === "waitingForPlayers" ? "Live Table · Gathering Party" : `Live Table · Round ${live.round}`}
                </span>
              </div>

              <div className="grid grid-cols-1 items-center gap-4 px-5 pt-4 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6">
                <div>
                  <div className="font-mono text-4xs uppercase tracking-label text-accent-300">
                    Now Hosting · {settingLabel(live.settingId)}
                  </div>
                  <Heading variant="h2" className="mt-1 font-display text-2xl font-semibold text-accent-200">
                    {live.title}
                  </Heading>
                  {live.teaser && <p className="mt-1 font-serif text-sm text-white/80">{live.teaser}</p>}
                </div>
                <Button
                  size="lg"
                  render={<Link href={live.invitePath} />}
                  className="rounded-[3px] font-display text-xs uppercase tracking-wide"
                >
                  {live.openSeats > 0 ? "Take a Seat" : "Open Table"}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 bg-black/25 px-5 py-3.5 sm:px-6">
                {live.seatedHeroes.map((hero) => (
                  <span key={hero.id} className="inline-flex items-center gap-2 font-sans text-xs text-white/85">
                    <span className="grid h-6 w-6 place-items-center rounded-full border border-accent-300/45 bg-[#241d15] font-display text-4xs text-accent-200">
                      {initialsOf(hero.name)}
                    </span>
                    <span>
                      {hero.name}
                      {hero.isHost ? " (Host)" : ""}
                    </span>
                  </span>
                ))}
                {live.openSeats > 0 && (
                  <span className="rounded-[3px] border border-dashed border-accent-300/50 px-2.5 py-1 font-mono text-4xs uppercase tracking-label text-accent-300">
                    + {live.openSeats} Open {live.openSeats === 1 ? "Seat" : "Seats"}
                  </span>
                )}
              </div>
            </article>
          ) : (
            <article className="grid grid-cols-1 items-center gap-5 rounded-[4px] border border-white/15 bg-gradient-to-br from-[#17130f] to-[#100d0b] p-6 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <div className="font-mono text-4xs uppercase tracking-label text-accent-300">
                  {profile.schedule ? "Next Scheduled Table" : "Table Offline"}
                </div>
                <Heading variant="h2" className="mt-1.5 font-display text-xl font-semibold text-white">
                  {profile.schedule ? `${profile.schedule}` : `${profile.displayName}’s table is quiet right now`}
                </Heading>
                <p className="mt-1.5 font-serif text-sm text-white/75">
                  Bookmark <span className="font-mono text-xs text-accent-200">d20adventures.com/@{profile.handle}</span> to jump in when the next table opens, or try the solo demo in your browser while you wait.
                </p>
              </div>
              <Button
                size="lg"
                render={<Link href="/settings/realm-of-myr/the-midnight-summons" />}
                className="rounded-[3px] font-display text-xs uppercase tracking-wide whitespace-nowrap"
              >
                Play Solo Demo
              </Button>
            </article>
          )}

          {/* Campaigns & Recent Tables */}
          <div>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <Heading variant="h3" className="font-display text-base font-semibold text-accent-100">
                Campaigns &amp; Recent Tables
              </Heading>
              <span className="font-mono text-4xs uppercase tracking-label text-white/50">
                {campaigns.length} {campaigns.length === 1 ? "Adventure" : "Adventures"}
              </span>
            </div>

            {campaigns.length > 0 ? (
              <div className="space-y-3">
                {campaigns.map((c) => (
                  <Link
                    key={`${c.settingId}:${c.planId}`}
                    href={c.href}
                    className="grid grid-cols-[100px_minmax(0,1fr)] items-center gap-4 rounded-[4px] border border-white/10 bg-[#13100d] p-3 transition-colors hover:border-accent-300/40 sm:grid-cols-[120px_minmax(0,1fr)]"
                  >
                    <div className="h-[74px] w-full overflow-hidden rounded-[3px] bg-black">
                      {c.imageUrl ? (
                        <Image src={c.imageUrl} alt={c.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-[#231c14] to-black" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <strong className="block truncate font-display text-sm font-semibold text-white">{c.title}</strong>
                      {c.teaser && <p className="mt-0.5 line-clamp-2 font-serif text-xs text-white/65">{c.teaser}</p>}
                      <div className="mt-1.5 font-mono text-4xs uppercase tracking-label text-accent-200/85">
                        {c.status === "active" || c.status === "waitingForPlayers" ? "Active" : "Hosted"} ·{" "}
                        {c.runs === 1 ? "1 Run" : `${c.runs} Runs`} · {c.playerCount} {c.playerCount === 1 ? "Player" : "Players"}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-[4px] border border-white/10 bg-[#13100d] p-5 font-serif text-sm text-white/65">
                No hosted sessions yet. When {profile.displayName} opens their first table from the desktop app, it will appear right here.
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
