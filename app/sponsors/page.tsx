import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { api } from "@/convex/_generated/api"
import type { ShownSponsor } from "@/convex/sponsors"
import { LedgerShell } from "@/components/layout/ledger-page"
import { SponsorForm } from "@/components/sponsors/sponsor-form"
import { SponsorName } from "@/components/sponsors/sponsor-name"
import { TitlePage } from "@/components/updates/title-page"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { share } from "@/lib/share"
import { DEFAULT_EST_PLAYTHROUGH_USD } from "@/lib/sponsors/math"
import "./sponsors.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  ...share({ title: "Sponsor the Demo", path: "/sponsors", description: "Keep the free D20 Adventures demo open for everyone, and get your name on the roster." }),
}

const when = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })

async function view() {
  try {
    return await convex.query(api.sponsors.publicView, { secret: serverSecret() })
  } catch (error) {
    console.error("sponsors: could not read the roster:", error)
    return { active: null, upNext: [], roster: [], estPlaythroughUsd: undefined }
  }
}

function Sponsor({ sponsor }: { sponsor: ShownSponsor }) {
  return (
    <li className="sp-row">
      <SponsorName name={sponsor.name} url={sponsor.url} className="sp-name" />
      {sponsor.message && <span className="sp-message">“{sponsor.message}”</span>}
      <span className="up-small sp-when">{when(sponsor.paidAt)}</span>
    </li>
  )
}

export default async function SponsorsPage({ searchParams }: { searchParams: Promise<{ thanks?: string }> }) {
  const [{ thanks }, { userId }, data] = await Promise.all([searchParams, auth(), view()])
  const { active, upNext, roster } = data

  return (
    <LedgerShell>
      <TitlePage art="/images/updates/sponsors.webp">
        <p className="up-label">Keep the Lanterns Lit</p>
        <h1>Sponsor the Demo</h1>
        <p className="vn-head-as">The browser demo is free to play. Its game master runs on AI the site pays for, and a sponsor keeps it open for everyone.</p>
      </TitlePage>
      <div className="up-layout">
        <div className="up-main sp-main">
          {thanks && (
            <div className="up-panel sp-thanks" role="status">
              <div className="up-panel-body">
                <p className="up-label">Natural 20</p>
                <p>
                  Thank you. Your sponsorship is paid. It joins the line once its name, link and message pass a quick check, and the roster below shows it soon after.
                </p>
              </div>
            </div>
          )}

          {active ? (
            <section className="up-panel sp-current">
              <div className="up-panel-body">
                <p className="up-label">Currently Sponsoring the Demo</p>
                <p className="sp-current-name">
                  <SponsorName name={active.name} url={active.url} />
                </p>
                {active.message && <p className="sp-message">“{active.message}”</p>}
              </div>
            </section>
          ) : (
            <p className="up-prose">No one is sponsoring the demo right now, so it runs on the site’s own daily budget until that is spent.</p>
          )}

          {upNext.length > 0 && (
            <section>
              <h2 className="up-label sp-head">Up Next</h2>
              <ol className="sp-list">
                {upNext.map((sponsor) => (
                  <Sponsor key={sponsor.id} sponsor={sponsor} />
                ))}
              </ol>
            </section>
          )}

          <section className="sp-form-wrap">
            <h2 className="up-title">Become a Sponsor</h2>
            <p className="up-prose">
              Sponsors take turns. Yours starts when the one before runs out, and keeps the demo open past its daily limit until your share is spent. Payments go through Stripe. See the{" "}
              <a href="/terms">Terms</a> for refunds.
            </p>
            <SponsorForm signedIn={Boolean(userId)} estPlaythroughUsd={data.estPlaythroughUsd ?? DEFAULT_EST_PLAYTHROUGH_USD} />
          </section>

          <section>
            <h2 className="up-title">All Sponsors</h2>
            {roster.length === 0 ? (
              <p className="up-empty">Be the first.</p>
            ) : (
              <ul className="sp-list">
                {roster.map((sponsor) => (
                  <Sponsor key={sponsor.id} sponsor={sponsor} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </LedgerShell>
  )
}
