import type { Metadata } from "next"
import type { CSSProperties } from "react"
import Link from "next/link"
import { Button } from "@d20/ui/button"
import NativeImage from "@d20/ui/native-image"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { LedgerHead } from "@/components/layout/ledger-page"
import { requireAdmin } from "@/lib/auth-utils"
import { listStudioAdventures } from "@/lib/wiki-adventures/studio-loader"

export const metadata: Metadata = {
  title: "Adventure Plans Studio",
  description: "Local-first inspector and authoring studio for D20 Adventures plans.",
}

export default async function AdminAdventurePlansPage() {
  const { isAdmin, requiresSetup } = await requireAdmin()

  if (requiresSetup) {
    return (
      <div className="max-w-2xl py-12">
        <AdminConfigMessage />
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <>
        <LedgerHead title="Access Denied" />
        <p>You don&apos;t have permission to access this page. Please contact an administrator if you believe this is an error.</p>
      </>
    )
  }

  const adventures = listStudioAdventures()
  return (
    <>
      <LedgerHead
        title="Adventure Plans Studio"
        subtitle="Auto-discovered adventures from local repo disk — inspect flow graphs, floorplans, maps, cast, world state, and pin notes for your agent."
      />
      <div className="up-cards !grid-cols-[repeat(auto-fill,minmax(360px,1fr))]">
        {adventures.map((adventure, index) => {
          const href = `/admin/adventure-plans/${adventure.settingId}/${adventure.planId}`
          return (
            <article
              key={`${adventure.settingId}/${adventure.planId}`}
              className="up-card enter-rise"
              style={{ "--i": Math.min(index, 8) } as CSSProperties}
            >
              <Link href={href} className="up-card-art group !aspect-[16/7]">
                {adventure.image && (
                  <NativeImage
                    src={adventure.image}
                    alt=""
                    fill
                    className="object-cover transition-opacity duration-150 ease-snap group-hover:opacity-90"
                    loading="eager"
                  />
                )}
                <div className="absolute left-3 top-3 flex gap-1.5">
                  <span className="up-pill uppercase" style={{ background: "var(--up-bg)" }}>
                    {adventure.layout}
                  </span>
                  {adventure.openReviewNotes > 0 && (
                    <span className="up-pill is-accent" style={{ background: "var(--up-bg)" }}>
                      {adventure.openReviewNotes} notes
                    </span>
                  )}
                </div>
                <span className="up-pill is-accent absolute right-3 top-3 capitalize" style={{ background: "var(--up-bg)" }}>
                  {adventure.status}
                </span>
              </Link>
              <div className="up-card-body flex flex-col gap-3">
                <div className="min-w-0">
                  <h3>{adventure.title}</h3>
                  <p className="font-mono text-xs">
                    {adventure.settingId}/{adventure.planId}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="up-tag">{adventure.encounterCount} encounters</span>
                  <span className="up-tag">{adventure.locationCount} locations</span>
                  <span className="up-tag">{adventure.npcCount} NPCs</span>
                  <span className="up-tag">
                    {adventure.stagedCount}/{adventure.encounterCount} staged
                  </span>
                  <span className="up-tag">
                    {adventure.playedLookCount}/{adventure.totalSetCount} played looks
                  </span>
                  <span className="up-tag">{adventure.probeCount} probes</span>
                  {adventure.healthWarningCount > 0 && (
                    <span className="up-tag !text-amber-700">{adventure.healthWarningCount} audit items</span>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-(--up-faint)">
                    {adventure.fileCount} files · stage: {adventure.stageSource}
                  </span>
                  <Button variant="plain" className="up-btn is-primary is-xs" render={<Link href={href} />}>
                    Open Studio
                  </Button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
