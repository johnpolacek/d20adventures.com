// Dev-only: the hero creator with no host behind it, to look at its three steps. The story is canned.
// `?inline` shows it on the page, as the website's lobby does. `?art` adds a hosted table's note on hero art.
// Gated to development: notFound() elsewhere.

import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { HeroCreatorLab } from "./hero-creator-lab"

export default async function HeroCreatorPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isDev()) notFound()
  const query = await searchParams
  return <HeroCreatorLab inline={"inline" in query} art={"art" in query} />
}
