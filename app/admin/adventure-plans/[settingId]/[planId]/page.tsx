import type { Metadata } from "next"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { LedgerHead } from "@/components/layout/ledger-page"
import { AdventureStudio } from "@/components/wiki-adventures/studio/adventure-studio"
import { requireAdmin } from "@/lib/auth-utils"
import { loadStudioAdventureModel } from "@/lib/wiki-adventures/studio-loader"

export const metadata: Metadata = {
  title: "Adventure Studio",
  description: "Local-first comprehensive inspector for D20 Adventures plans.",
}

export default async function AdminAdventureStudioPage(props: { params: Promise<{ settingId: string; planId: string }> }) {
  const { isAdmin, requiresSetup } = await requireAdmin()

  if (requiresSetup) {
    return (
      <div className="max-w-2xl py-12">
        <AdminConfigMessage />
      </div>
    )
  }

  if (!isAdmin) {
    return <LedgerHead title="Access Denied" />
  }

  const { settingId, planId } = await props.params
  const model = loadStudioAdventureModel(settingId, planId)
  return <AdventureStudio initialModel={model} />
}
