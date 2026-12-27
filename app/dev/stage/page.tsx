// Dev-only Stageview preview.
//
//   /dev/stage                                              -> the first set, with its first staging
//   /dev/stage?set=realm-of-myr/kordavos-south-gate         -> a named set
//   /dev/stage?staging=welcome-to-kordavos/the-gates-of-kordavos -> a staging (and its set)
//   &staging=none  &shot=party  &tier=mobile|balanced|high|ultra
//   &crowd=procedural|cards|hybrid  &aa=off|fxaa|smaa|msaa  &drs=on|off  &ao=on|off  &paint=uniform|depth  &bloom=on|off  &dof=on|off  &dpr=2  &motion=0
//   &look=play                                              -> as the game plays it: built in the set's played look, the
//                                                              cast as their figures (asset-library/play.ts)
//   &ambient=leaves,mist                                    -> ambient motion presets (packages/stage/src/life.ts) in place
//                                                              of the set's own: dust, embers, mist, leaves, petals, rain, snow
//   &look=play&conditions=on                                -> try a different condition on each figure
//
// Gated to development: notFound() elsewhere.

import { SETS, STAGINGS } from "@d20/stage/sets"
import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { StageViewer } from "./stage-viewer"

type Params = Record<string, string | undefined>

export default async function StagePage({ searchParams }: { searchParams: Promise<Params> }) {
  if (!isDev()) notFound()
  const p = await searchParams
  const stagingKey = p.staging === "none" ? null : p.staging && STAGINGS[p.staging] ? p.staging : (Object.keys(STAGINGS)[0] ?? null)
  // Without ?set, the staging names its set.
  const staged = stagingKey ? ((await STAGINGS[stagingKey]()) as { set?: string }).set : undefined
  const setKey = p.set && SETS[p.set] ? p.set : staged && SETS[staged] ? staged : (Object.keys(SETS)[0] ?? null)
  if (!setKey) notFound()
  return <StageViewer setKey={setKey} stagingKey={stagingKey} params={p} sets={Object.keys(SETS)} stagings={Object.keys(STAGINGS)} />
}
