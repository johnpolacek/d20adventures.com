// Keeps finished videos and other large files in the private bucket, and leaves a note where each one was.
//
//   pnpm media:archive ~/Desktop/"Covert Cargo"           # upload a folder or a file, and keep the local copy
//   pnpm media:archive ~/Desktop/"Covert Cargo" --prune   # then delete local files of 5 MB or more
//   pnpm media:archive ~/Desktop/"Covert Cargo" --dry     # list what would upload
//   pnpm media:archive <folder> --pictures --idle=7 --prune   # only its pictures, of any size, untouched for 7 days
//   pnpm media:archive --list [text]                      # what the archive holds
//   pnpm media:fetch ~/Desktop/"Covert Cargo"             # bring files back to where they were
//
// A file's key is archive/ and its path under the home folder. --prune deletes a file only once the bucket holds it
// byte for byte. Small files stay, so a folder keeps its notes and scripts, and ARCHIVED.md in it names what left and
// how to get it back. A different file under a name the archive already holds is refused, never written over.
// The list is read from the bucket itself. This repo is public, so file names are not kept in git.

import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { appendFile, lstat, mkdir, open, readdir, rename, rm, stat, unlink } from "node:fs/promises"
import { createWriteStream } from "node:fs"
import { homedir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import type { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  type CompletedPart,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3"

const PREFIX = "archive/"
const NOTE = "ARCHIVED.md"
const PART = 32 * 1024 * 1024
const HEAVY = 5_000_000
const SKIP = new Set([".DS_Store", NOTE])
const PICTURE = /\.(png|jpe?g|webp|gif)$/i

const { AWS_BUCKET_DATA, AWS_REGION, AWS_KEY, AWS_SECRET } = process.env
if (!AWS_BUCKET_DATA || !AWS_REGION || !AWS_KEY || !AWS_SECRET) throw new Error("AWS_* env vars are missing")
const Bucket = AWS_BUCKET_DATA
const s3 = new S3Client({ region: AWS_REGION, credentials: { accessKeyId: AWS_KEY, secretAccessKey: AWS_SECRET } })
const args = process.argv.slice(2)
const dry = args.includes("--dry")
const prune = args.includes("--prune")
const pictures = args.includes("--pictures")
const idle = Number(args.find((a) => a.startsWith("--idle="))?.slice(7) ?? 0) * 24 * 60 * 60 * 1000
if (!Number.isFinite(idle) || idle < 0) throw new Error("--idle takes a number of days")
const named = args.filter((a) => !a.startsWith("--"))
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

function keyOf(file: string) {
  const path = relative(homedir(), file)
  if (!path || path.startsWith("..")) throw new Error(`${file} is not inside the home folder`)
  return PREFIX + path
}

async function walk(path: string): Promise<string[]> {
  const s = await lstat(path)
  if (s.isFile()) return [path]
  if (!s.isDirectory()) return []
  const out: string[] = []
  for (const name of (await readdir(path)).sort()) if (!SKIP.has(name)) out.push(...(await walk(join(path, name))))
  return out
}

async function eachPart(file: string, size: number, use: (body: Buffer, number: number) => Promise<void>) {
  const handle = await open(file)
  try {
    for (let at = 0, number = 1; at < size || number === 1; at += PART, number++) {
      const body = Buffer.alloc(Math.min(PART, size - at))
      let filled = 0
      while (filled < body.length) {
        const { bytesRead } = await handle.read(body, filled, body.length - filled, at + filled)
        if (!bytesRead) throw new Error(`${file} changed while it was read`)
        filled += bytesRead
      }
      await use(body, number)
    }
  } finally {
    await handle.close()
  }
}

// The ETag S3 gives this file when it is sent in parts of PART bytes, or whole when it is no bigger than one.
async function etagOf(file: string, size: number) {
  const sums: Buffer[] = []
  await eachPart(file, size, async (body) => {
    sums.push(createHash("md5").update(body).digest())
  })
  return size <= PART ? sums[0].toString("hex") : `${createHash("md5").update(Buffer.concat(sums)).digest("hex")}-${sums.length}`
}

async function head(Key: string) {
  return s3.send(new HeadObjectCommand({ Bucket, Key })).catch((e: { name?: string }) => {
    if (e.name === "NotFound") return null
    throw e
  })
}

async function held(Key: string, etag: string, size: number) {
  const had = await head(Key)
  if (!had) return false
  if (had.ETag?.replaceAll('"', "") === etag && had.ContentLength === size) return true
  throw new Error(`the archive holds a different file at ${Key}. Rename the local one, then archive it`)
}

async function send(file: string, Key: string, size: number) {
  if (size <= PART) {
    await eachPart(file, size, async (Body) => {
      await s3.send(new PutObjectCommand({ Bucket, Key, Body }))
    })
    return
  }
  const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket, Key, ChecksumAlgorithm: "CRC32" }))
  try {
    const Parts: CompletedPart[] = []
    await eachPart(file, size, async (Body, PartNumber) => {
      const part = await s3.send(new UploadPartCommand({ Bucket, Key, UploadId, PartNumber, Body, ChecksumAlgorithm: "CRC32" }))
      Parts.push({ PartNumber, ETag: part.ETag, ChecksumCRC32: part.ChecksumCRC32 })
      if (PartNumber % 8 === 0) console.log(`  ${Math.round((PartNumber * PART * 100) / size)}% of ${Key.slice(PREFIX.length)}`)
    })
    await s3.send(new CompleteMultipartUploadCommand({ Bucket, Key, UploadId, MultipartUpload: { Parts } }))
  } catch (e) {
    await s3.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId })).catch(() => console.error(`could not clear the unfinished upload of ${Key}`))
    throw e
  }
}

async function note(folder: string, file: string, size: number) {
  const path = join(folder, NOTE)
  if (!existsSync(path)) {
    await appendFile(
      path,
      `# Archived\n\nThese files moved to the private S3 bucket. To bring them back, run this in the d20adventures.com repo:\n\n\`\`\`sh\npnpm media:fetch "${folder}"\n\`\`\`\n\nTo bring back one file, name its path instead.\n\n`
    )
  }
  // Pictures go by the hundred, so the note says how to get them back and does not list them.
  if (!pictures) await appendFile(path, `- ${relative(folder, file)}, ${mb(size)}, ${new Date().toISOString().slice(0, 10)}. Key: \`${keyOf(file)}\`\n`)
}

async function archive() {
  if (!named.length) throw new Error("name a file or folder to archive")
  let sent = 0
  let bytes = 0
  let freed = 0
  let failed = 0
  for (const arg of named) {
    const root = resolve(arg)
    const folder = (await stat(root)).isDirectory() ? root : dirname(root)
    const one = async (file: string) => {
      const before = await stat(file)
      if (Date.now() - before.mtimeMs < idle) return
      const Key = keyOf(file)
      const etag = await etagOf(file, before.size)
      if (!(await held(Key, etag, before.size))) {
        if (!dry) await send(file, Key, before.size)
        console.log(`${dry ? "would upload" : "uploaded"} ${file}  ${mb(before.size)}`)
        sent++
        bytes += before.size
      }
      if (dry || !prune || (!pictures && before.size < HEAVY)) return
      // Deleted only when a fresh look at the bucket finds it whole, and the file is as it was when read.
      if (!(await held(Key, etag, before.size))) throw new Error(`${file} is not whole in the bucket, so it was kept`)
      const now = await stat(file)
      if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) throw new Error(`${file} changed while it was archived, so it was kept`)
      await note(folder, file, before.size)
      await unlink(file)
      freed += before.size
    }
    const files = (await walk(root)).filter((file) => !pictures || PICTURE.test(file))
    // Large files go one at a time. Pictures are small, so eight go at once, and one that fails stays and stops no other.
    if (!pictures) for (const file of files) await one(file)
    else
      await Promise.all(
        Array.from({ length: 8 }, async () => {
          for (let file = files.shift(); file; file = files.shift())
            await one(file).catch((e) => {
              failed++
              console.error(`left as it was: ${e instanceof Error ? e.message : e}`)
            })
        })
      )
  }
  if (failed) process.exitCode = 1
  console.log(`${sent} files, ${mb(bytes)} ${dry ? "would upload" : "uploaded"}.${prune && !dry ? ` ${mb(freed)} freed.` : ""}`)
}

async function* listed(Prefix: string) {
  let ContinuationToken: string | undefined
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }))
    for (const item of page.Contents ?? []) if (item.Key) yield { key: item.Key, size: item.Size ?? 0, day: item.LastModified?.toISOString().slice(0, 10) ?? "" }
    ContinuationToken = page.NextContinuationToken
  } while (ContinuationToken)
}

async function list() {
  const text = named.join(" ").toLowerCase()
  let bytes = 0
  for await (const item of listed(PREFIX)) {
    if (!item.key.toLowerCase().includes(text)) continue
    console.log(`${item.day}  ${mb(item.size).padStart(10)}  ~/${item.key.slice(PREFIX.length)}`)
    bytes += item.size
  }
  console.log(`${mb(bytes)} in all.`)
}

async function fetchBack() {
  if (!named.length) throw new Error("name the file or folder to fetch")
  let got = 0
  for (const arg of named) {
    const key = keyOf(resolve(arg))
    let found = 0
    for await (const item of listed(key)) {
      if (item.key !== key && !item.key.startsWith(`${key}/`)) continue
      found++
      const file = join(homedir(), item.key.slice(PREFIX.length))
      if (existsSync(file)) continue
      if (!dry) {
        await mkdir(dirname(file), { recursive: true })
        const partial = `${file}.partial`
        try {
          const res = await s3.send(new GetObjectCommand({ Bucket, Key: item.key }))
          await pipeline(res.Body as Readable, createWriteStream(partial))
          if ((await stat(partial)).size !== item.size) throw new Error(`${item.key} came back short`)
          await rename(partial, file)
        } finally {
          await rm(partial, { force: true })
        }
      }
      console.log(`${dry ? "would fetch" : "fetched"} ${file}  ${mb(item.size)}`)
      got++
    }
    if (!found) throw new Error(`the archive holds nothing at ${key}`)
  }
  console.log(`${got} files ${dry ? "would come" : "came"} back. Files already on disk were left alone.`)
}

;(args.includes("--list") ? list() : args.includes("--fetch") ? fetchBack() : archive()).catch((err) => {
  console.error(String(err instanceof Error ? err.message : err))
  process.exit(1)
})
