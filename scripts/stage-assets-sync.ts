// Uploads the website's stage art to the public bucket, so deploys need not carry it. `next.config.ts` rewrites
// `/stage/...`, `/stage-lab/...` and `/images/...` to CloudFront when a deploy has no local copy, and `.vercelignore` leaves
// `public/stage`, `public/stage-lab`, `public/images/app/backgrounds` and `public/images/updates` out.
// Unchanged files (same size and MD5) are skipped. Run before pushing new or changed stage art.
//
//   pnpm stage:sync            # upload what changed
//   pnpm stage:sync --dry      # list what would upload
//   pnpm stage:sync public/stage/paintings public/stage/crowd   # only these folders or files, each inside one of ALL

import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readdir, readFile, stat } from "node:fs/promises"
import { extname, join, relative } from "node:path"
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"

// public/images/updates holds the pictures of posts, uploaded once John has checked a draft. Git ignores it and the bucket
// keeps them, so a checkout may not have the folder. public/images/app/characters
// holds the silhouette a guest's hero wears until painted, which lib/images.ts serves from the bucket.
// REVIEW holds pictures and clips kept as a record of a trial, which only the docs and the dev library show. Git ignores
// those too and keeps the notes and data beside them. They are stored under their path in the repo.
const REVIEW = ["asset-library/comparisons/rendering", "asset-library/characters/thalbern-new/art", "lab/stage-art/results"]
const ALL = [...REVIEW, "public/stage", "public/stage-lab", "public/images/app/backgrounds", "public/images/updates", "public/images/app/characters"]
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"))
for (const d of only) if (!ALL.some((root) => d === root || d.startsWith(`${root}/`))) throw new Error(`${d} is not inside ${ALL.join(", ")}`)
const DIRS = only.length ? only : ALL.filter((d) => existsSync(d))
const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".glb": "model/gltf-binary",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  // The first 3D gates, each a page of its own, linked from /about.
  ".html": "text/html; charset=utf-8",
  // A licence notice and a note of sources, kept beside the files they cover.
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  // A Marble splat world, for the lab viewer's &splat= (lab/stage-art/marble.ts).
  ".spz": "application/octet-stream",
}
// Art is sometimes repainted under the same name, so caches stay short.
const CACHE = "public, max-age=300"

const bucket = process.env.AWS_BUCKET_PUBLIC
if (!bucket || !process.env.AWS_REGION || !process.env.AWS_KEY || !process.env.AWS_SECRET) throw new Error("AWS_* env vars are missing")
const dry = process.argv.includes("--dry")
const s3 = new S3Client({ region: process.env.AWS_REGION, credentials: { accessKeyId: process.env.AWS_KEY, secretAccessKey: process.env.AWS_SECRET } })

async function files(dir: string): Promise<string[]> {
  if (!(await stat(dir)).isDirectory()) return [dir]
  const entries = await readdir(dir, { withFileTypes: true })
  const kept = REVIEW.includes(dir) ? entries.filter((e) => !/\.(md|json)$/.test(e.name)) : entries
  const nested = await Promise.all(kept.map((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.startsWith(".") ? [] : [join(dir, e.name)])))
  return nested.flat()
}

async function remoteEtag(key: string) {
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    return { etag: head.ETag?.replaceAll('"', ""), size: head.ContentLength }
  } catch (e) {
    if ((e as { name?: string }).name === "NotFound") return undefined
    throw e
  }
}

async function sync(path: string) {
  const key = path.startsWith("public/") ? relative("public", path) : path
  const type = TYPES[extname(path).toLowerCase()]
  if (!type) throw new Error(`no content type for ${path}`)
  const body = await readFile(path)
  const md5 = createHash("md5").update(body).digest("hex")
  const remote = await remoteEtag(key)
  if (remote?.etag === md5 && remote.size === body.length) return false
  if (!dry) await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: type, CacheControl: CACHE }))
  console.log(`${dry ? "would upload" : "uploaded"} ${key}`)
  return true
}

async function main() {
  const all = (await Promise.all(DIRS.map(files))).flat()
  let changed = 0
  for (let i = 0; i < all.length; i += 16) changed += (await Promise.all(all.slice(i, i + 16).map(sync))).filter(Boolean).length
  console.log(`${changed} of ${all.length} files ${dry ? "would upload" : "uploaded"}`)
}

main()
