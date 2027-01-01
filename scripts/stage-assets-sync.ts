// Uploads the website's stage art to the public bucket, so deploys need not carry it. `next.config.ts` rewrites
// `/stage/...`, `/stage-lab/...` and `/images/...` to CloudFront when a deploy has no local copy, and `.vercelignore` leaves
// `public/stage`, `public/stage-lab`, `public/images/app/backgrounds` and `public/images/updates` out.
// Unchanged files (same size and MD5) are skipped. Run before pushing new or changed stage art.
//
//   pnpm stage:sync            # upload what changed
//   pnpm stage:sync --dry      # list what would upload
//   pnpm stage:sync public/stage-lab --prune --idle=30   # delete local lab art of 500 KB or more that the bucket holds
//   pnpm stage:sync public/stage-lab --fetch   # bring back what is not on disk. Name one file to get only that
//   pnpm stage:sync public/stage/paintings public/stage/crowd   # only these folders or files, each inside one of ALL

import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises"
import { dirname, extname, join, relative } from "node:path"
import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"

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

// Lab art only. Git holds public/stage, and the small files and the trees are read from disk by scripts and a test.
const LAB = "public/stage-lab"
const inLab = (path: string) => path === LAB || path.startsWith(`${LAB}/`)
const HEAVY = 500_000

async function prune() {
  if (!only.length || !only.every(inLab)) throw new Error(`--prune takes only ${LAB}, or what is in it`)
  const idle = Number(process.argv.find((a) => a.startsWith("--idle="))?.slice(7) ?? 30) * 24 * 60 * 60 * 1000
  if (!Number.isFinite(idle) || idle < 0) throw new Error("--idle takes a number of days")
  let count = 0
  let freed = 0
  for (const path of (await Promise.all(only.map(files))).flat()) {
    const before = await stat(path)
    if (before.size < HEAVY || Date.now() - before.mtimeMs < idle || path.startsWith(`${LAB}/trees-ptt/`)) continue
    const remote = await remoteEtag(relative("public", path))
    if (remote?.size !== before.size || remote.etag !== createHash("md5").update(await readFile(path)).digest("hex")) {
      console.log(`kept ${path}: the bucket does not hold this version`)
      continue
    }
    if (!dry) await unlink(path)
    count++
    freed += before.size
  }
  console.log(`${count} lab files ${dry ? "would go" : "deleted"}, ${(freed / 1e6).toFixed(0)} MB. The bucket holds them.`)
}

async function fetchBack() {
  if (!only.length || !only.every(inLab)) throw new Error(`--fetch takes only ${LAB}, or what is in it`)
  let count = 0
  for (const path of only) {
    const key = relative("public", path)
    let ContinuationToken: string | undefined
    do {
      const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: key, ContinuationToken }))
      for (const { Key } of page.Contents ?? []) {
        if (!Key || (Key !== key && !Key.startsWith(`${key}/`)) || existsSync(join("public", Key))) continue
        if (!dry) {
          const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key }))
          if (!got.Body) throw new Error(`${Key} came back empty`)
          const body = await got.Body.transformToByteArray()
          await mkdir(dirname(join("public", Key)), { recursive: true })
          await writeFile(join("public", Key), body)
        }
        count++
      }
      ContinuationToken = page.NextContinuationToken
    } while (ContinuationToken)
  }
  console.log(`${count} files ${dry ? "would come" : "came"} back. Files already on disk were left alone.`)
}

async function main() {
  if (process.argv.includes("--fetch")) return fetchBack()
  if (process.argv.includes("--prune")) return prune()
  const all = (await Promise.all(DIRS.map(files))).flat()
  let changed = 0
  for (let i = 0; i < all.length; i += 16) changed += (await Promise.all(all.slice(i, i + 16).map(sync))).filter(Boolean).length
  console.log(`${changed} of ${all.length} files ${dry ? "would upload" : "uploaded"}`)
}

main()
