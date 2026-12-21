// /evaluations: every outside tool, library, model and service D20 Adventures has looked at, and what we decided, in
// Ledger. The catalog is docs/evaluations.json, read once when the page is prerendered. The browser gets only the
// fields the page shows and filters them itself, so the page costs no server work after the build.

import type { Metadata } from "next"
import { LedgerPage } from "@/components/layout/ledger-page"
import { share } from "@/lib/share"
import { loadCatalog } from "./catalog"
import { EvaluationsBrowser } from "./evaluations-browser"
import "./evaluations.css"

export const dynamic = "force-static"

export const metadata: Metadata = share({
  title: "Tool Evaluations",
  path: "/evaluations",
  description: "Every outside tool, library, model and service D20 Adventures has tried, and whether it fit a solo developer on an 8 GB Mac building a Three.js game.",
})

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso
}

export default function EvaluationsPage() {
  const { updatedAt, items } = loadCatalog()
  return (
    <LedgerPage title="Tool Evaluations" subtitle={<span>{items.length} tools, libraries, models and services. Updated {longDate(updatedAt)}.</span>}>
      <div className="up-prose ev-intro">
        <p>
          New 3D generators, models and agent skills come out every week. We try a lot of them. This is the record of each one: what it is, what we decided, and why.
        </p>
        <p>These verdicts are about fit, not quality. They are made for one small project with tight limits:</p>
        <ul>
          <li>One developer, on an 8 GB M3 Mac. Anything that needs a CUDA GPU or a lot of memory is out.</li>
          <li>A browser game drawn with Three.js and WebGL2.</li>
          <li>AGPL-3.0 code, with All Rights Reserved art and adventures that are sold. A license has to allow both.</li>
          <li>Very little cloud spend. A paid service has to earn its place.</li>
        </ul>
        <p>
          A tool marked Not a Fit may be excellent. It just did not fit these limits when we looked. We are grateful to everyone who builds and shares these projects. If we got
          something wrong, <a href="/contact">tell us</a>.
        </p>
      </div>
      <EvaluationsBrowser items={items} />
    </LedgerPage>
  )
}
