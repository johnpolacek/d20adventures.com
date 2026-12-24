// /assets: how the 3D stage's figures and environments are made, in Ledger, with a tab for each version of the method.
// Version 2 is what we do now, so a change to the method changes version-two.tsx. Version 1 is still how a hero of the
// party is made, and changes only when that does.

import type { Metadata } from "next"
import { LedgerTabs } from "@d20/ui/ledger/tabs"
import { LedgerShell } from "@/components/layout/ledger-page"
import { TitlePage } from "@/components/updates/title-page"
import { share } from "@/lib/share"
import { PICS } from "./parts"
import { VersionOne } from "./version-one"
import { VersionTwo } from "./version-two"
import "./assets.css"

export const metadata: Metadata = {
  ...share({
    title: "The 3D Asset Pipeline",
    path: "/assets",
    description: "How D20 Adventures makes its 3D figures and environments today: the tools, commands, checks and costs at every stage.",
    image: { url: `${PICS}/set-final.webp`, width: 1440, height: 810, alt: "Borina the fortune teller at her table under a great oak, on the 3D stage" },
  }),
}

export default function PipelinePage() {
  return (
    <LedgerShell>
      <TitlePage art="/images/updates/pipeline.webp">
        <p className="up-label">How the Stage Is Made</p>
        <h1>The 3D Asset Pipeline</h1>
        <p className="vn-head-as">How D20 Adventures makes 3D fantasy art for its figures and environments.</p>
      </TitlePage>

      <div className="up-layout">
        <LedgerTabs
          label="Version of the Pipeline"
          param="version"
          className="pl-tabs"
          tabs={[
            { value: "2", label: "Version 2", note: "Today", panel: <div className="pl-main"><VersionTwo /></div> },
            { value: "1", label: "Version 1", note: "Heroes", panel: <div className="pl-main"><VersionOne /></div> },
          ]}
        />
      </div>
    </LedgerShell>
  )
}
