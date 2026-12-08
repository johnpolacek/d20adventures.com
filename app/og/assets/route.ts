// 1200x630 JPEG Open Graph share card for any specific place, character, prop or picture in the Asset Library.
// Kept outside /api/ (allowed by robots.txt) and outside Clerk's proxy matcher so crawlers get fast, CDN-cached JPEGs.

import { readFile } from "node:fs/promises"
import path from "node:path"
import { type NextRequest, NextResponse } from "next/server"
import { loadLibrary } from "@/asset-library/load"
import { renderAssetCard } from "@/asset-library/og-card"
import { resolveAssetShare } from "@/asset-library/share"
import { IMAGE_HOST, SITE_URL } from "@/lib/config"
import { shareImage } from "@/lib/images"

export const runtime = "nodejs"
export const maxDuration = 15

const CACHE_HEADER = "public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000"
const FETCH_TIMEOUT_MS = 8000
const ALLOWED_HOSTS = new Set([
  new URL(IMAGE_HOST).host,
  new URL(SITE_URL).host,
  "d20-public.s3.us-east-1.amazonaws.com",
  "s3.us-east-1.amazonaws.com",
])

async function readLocalImage(imagePath: string): Promise<Buffer | null> {
  if (!imagePath.startsWith("/")) return null
  const root = process.cwd()
  const base = imagePath.startsWith("/asset-library/") ? path.join(root, "asset-library") : path.join(root, "public")
  const rel = imagePath.startsWith("/asset-library/") ? imagePath.slice("/asset-library/".length) : imagePath.slice(1)
  const resolved = path.resolve(base, rel)
  if (!resolved.startsWith(`${base}${path.sep}`)) return null
  return readFile(resolved).catch(() => null)
}

async function fetchImageBytes(imagePath: string): Promise<Buffer | null> {
  if (process.env.NODE_ENV === "development") {
    const local = await readLocalImage(imagePath)
    if (local) return local
  }
  const candidate = shareImage(imagePath)
  const url = /^https?:\/\//.test(candidate) ? candidate : `${IMAGE_HOST}${encodeURI(candidate.startsWith("/") ? candidate : `/${candidate}`)}`
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (!ALLOWED_HOSTS.has(parsed.host)) return null
  const res = await fetch(parsed, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }).catch(() => null)
  if (res?.ok) return Buffer.from(await res.arrayBuffer())
  // Fall back to the site host if the file is deployed under public/ and not mirrored in the bucket.
  if (imagePath.startsWith("/") && parsed.host !== new URL(SITE_URL).host) {
    const siteRes = await fetch(`${SITE_URL}${encodeURI(imagePath)}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }).catch(() => null)
    if (siteRes?.ok) return Buffer.from(await siteRes.arrayBuffer())
  }
  return null
}

function fallbackRedirect(): NextResponse {
  return NextResponse.redirect(`${SITE_URL}/images/share/asset-library.jpg`, {
    status: 307,
    headers: { "Cache-Control": "public, max-age=300" },
  })
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const setting = sp.get("setting") ?? undefined
  const library = await loadLibrary()
  if (!library || (setting && library.setting !== setting)) return fallbackRedirect()

  const params: Record<string, string | undefined> = {}
  for (const key of ["env", "view", "scene", "id", "v", "as", "prop", "img"]) {
    const value = sp.get(key)
    if (value) params[key] = value
  }
  const resolved = resolveAssetShare(library, params)
  if (!resolved?.imagePath) return fallbackRedirect()

  const bytes = await fetchImageBytes(resolved.imagePath)
  if (!bytes) return fallbackRedirect()

  try {
    const jpeg = await renderAssetCard(bytes, resolved.frame)
    return new NextResponse(new Uint8Array(jpeg), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpeg.byteLength),
        "Cache-Control": CACHE_HEADER,
      },
    })
  } catch {
    return fallbackRedirect()
  }
}
