import { readFileSync } from "node:fs"
import { join } from "node:path"
import { NextRequest, NextResponse } from "next/server"
import { api, convex } from "@/lib/convex/server"

export const maxDuration = 15

function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10)
}

function classifyInstallPlatform(param: string | null, userAgent: string): { file: "install.sh" | "install.ps1"; platform: string } {
  if (param === "windows") {
    return { file: "install.ps1", platform: "windows" }
  }
  const ua = userAgent.toLowerCase()
  const platform = ua.includes("darwin") || ua.includes("mac os") || ua.includes("macos") ? "mac" : ua.includes("linux") ? "linux" : "unix"
  return { file: "install.sh", platform }
}

export async function GET(request: NextRequest) {
  const { file, platform } = classifyInstallPlatform(request.nextUrl.searchParams.get("platform"), request.headers.get("user-agent") ?? "")

  let body: string
  try {
    body = readFileSync(join(process.cwd(), "public", file), "utf8")
  } catch {
    return new NextResponse("Installer script not found.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } })
  }

  // Anonymous daily aggregate counter only (zero PII, zero IP storage). Never blocks installation.
  await convex
    .mutation(api.playtesting.recordDesktopMetric, {
      day: utcDay(),
      kind: "install_script",
      platform,
    })
    .catch(() => null)

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
