import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth-utils"
import { purgeExpiredPlaytesting } from "@/lib/playtesting/purge"

export const maxDuration = 30

export async function POST() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    return NextResponse.json({ ok: true, ...(await purgeExpiredPlaytesting()) })
  } catch (error) {
    console.error("[admin/playtesting/purge] failed", error)
    return NextResponse.json({ error: "Retention purge failed." }, { status: 500 })
  }
}
