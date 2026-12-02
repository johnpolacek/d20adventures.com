import { notFound } from "next/navigation"
import { Bench } from "../../bench"
import { grounds, looks, markGround, marks, rules } from "../ornaments"
import "../looks.css"

// Design explorations of the bench, one page each: the same page, dressed a step further into fantasy every time.
// The fourth also comes over each ground, as /looks/4a to /looks/4g, on its chosen ground with each mark, as
// /looks/4g1 on, and with each mark over each rule, as /looks/4g1a on.
const pages = [
  ...looks.map((l) => ({ param: String(l.id), look: l.id, ground: undefined, mark: undefined, rule: undefined })),
  ...grounds.map((g) => ({ param: `4${g.id}`, look: 4 as const, ground: g.id, mark: undefined, rule: undefined })),
  ...marks.flatMap((m) => [
    { param: `4${markGround}${m.id}`, look: 4 as const, ground: markGround, mark: m.id, rule: undefined },
    ...rules.map((r) => ({ param: `4${markGround}${m.id}${r.id}`, look: 4 as const, ground: markGround, mark: m.id, rule: r.id })),
  ]),
]

export const dynamicParams = false

export function generateStaticParams() {
  return pages.map((p) => ({ look: p.param }))
}

export default async function LookPage({ params }: { params: Promise<{ look: string }> }) {
  const { look } = await params
  const page = pages.find((p) => p.param === look)
  if (!page) notFound()
  return <Bench look={page.look} ground={page.ground} mark={page.mark} rule={page.rule} explore />
}
