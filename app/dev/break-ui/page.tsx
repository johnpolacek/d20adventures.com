import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import "@d20/ui/ledger/ledger.css"
import { BreakUiLab } from "./break-ui-lab"
import type { BreakMode } from "./fixtures"

const VALID = new Set<BreakMode>(["demo", "worst", "empty", "one", "thousand"])

export default async function BreakUiPage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  if (!isDev()) notFound()
  const { data } = await searchParams
  const initialMode: BreakMode = data && VALID.has(data as BreakMode) ? (data as BreakMode) : "demo"
  return <BreakUiLab initialMode={initialMode} />
}
