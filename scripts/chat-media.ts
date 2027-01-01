// Takes the pictures out of old AI chats on this Mac and leaves the text. Pictures are about 90% of what a chat weighs.
// A chat is touched once nothing has been written to it for a week, and no app has it open.
//
//   pnpm chats:media --dry              # what would leave, and how much it frees
//   pnpm chats:media                    # do it
//   pnpm chats:media <file> [--idle=0]  # only these chats
//   pnpm chats:media --restore <file>   # put the pictures of a chat back
//
// Claude Code (~/.claude/projects) and Codex (~/.codex/sessions) hold pictures inside the chat file. A picture from a D20
// chat goes to the private bucket under archive/chat-media/, named by its hash, before it leaves. A picture from any other
// project is deleted. Each is replaced by a small picture of the same format that says so, and that ends with the name to
// fetch it by. Gemini, Codex's generated images and T3 Code keep media as files (FOLDERS below), which do not say which
// project they are from, so all of it goes to the bucket under its path and `pnpm media:fetch` brings it back.

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { once } from "node:events"
import { createReadStream, createWriteStream, existsSync } from "node:fs"
import { readdir, rename, rm, stat, utimes } from "node:fs/promises"
import { homedir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"
import type { Readable, Writable } from "node:stream"
import { finished } from "node:stream/promises"
import { createZstdCompress, createZstdDecompress } from "node:zlib"
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import sharp from "sharp"

const HOME = homedir()
const CLAUDE = join(HOME, ".claude/projects")
const CODEX = join(HOME, ".codex/sessions")
const T3 = join(HOME, ".t3/userdata")
// Folders where chats keep media as files. T3 Code runs Gemini in a folder of its own for each account.
const FOLDERS = [
  join(HOME, ".gemini/antigravity-cli/brain"),
  join(HOME, ".codex/generated_images"),
  join(HOME, ".codex/visualizations"),
  join(HOME, ".claude/uploads"),
  join(T3, "attachments"),
  join(T3, "browser-artifacts"),
]
const T3_GEMINI = join(T3, "providers/antigravity")
const MEDIA = /\.(mp4|mov|webm|wav|mp3|png|jpe?g|webp|gif)$/i
const PREFIX = "archive/chat-media/"
const TAG = "\nchat-media:"
const DAY = 24 * 60 * 60 * 1000
// Smaller pictures stay. They weigh little, and the placeholder is about this size.
const SMALL = 8000
const FIELDS = new Set(["data", "base64", "image_url", "result"])
const FORMATS = { iVBORw0KGgo: "png", "/9j/": "jpeg", UklGR: "webp" } as const
type Format = (typeof FORMATS)[keyof typeof FORMATS]

const args = process.argv.slice(2)
const dry = args.includes("--dry")
const named = args.filter((a) => !a.startsWith("--")).map((a) => resolve(a))
const idle = Number(args.find((a) => a.startsWith("--idle="))?.slice(7) ?? 7) * DAY
if (!Number.isFinite(idle) || idle < 0) throw new Error("--idle takes a number of days")
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

const { AWS_BUCKET_DATA, AWS_REGION, AWS_KEY, AWS_SECRET } = process.env
if (!AWS_BUCKET_DATA || !AWS_REGION || !AWS_KEY || !AWS_SECRET) throw new Error("AWS_* env vars are missing")
const Bucket = AWS_BUCKET_DATA
const s3 = new S3Client({ region: AWS_REGION, credentials: { accessKeyId: AWS_KEY, secretAccessKey: AWS_SECRET } })

// Key to ETag, for what the bucket holds.
const inBucket = new Map<string, string>()
async function readBucket(Prefix: string) {
  let ContinuationToken: string | undefined
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }))
    for (const o of page.Contents ?? []) if (o.Key) inBucket.set(o.Key, (o.ETag ?? "").replaceAll('"', ""))
    ContinuationToken = page.NextContinuationToken
  } while (ContinuationToken)
}

let sent = 0
async function keep(Key: string, body: Buffer) {
  const md5 = createHash("md5").update(body)
  const etag = md5.copy().digest("hex")
  const had = inBucket.get(Key)
  if (had === etag) return
  if (had !== undefined) throw new Error(`the bucket holds a different file at ${Key}`)
  // S3 refuses the upload if what arrives does not match the hash.
  const put = await s3.send(new PutObjectCommand({ Bucket, Key, Body: body, ContentMD5: md5.digest("base64") }))
  if (put.ETag?.replaceAll('"', "") !== etag) throw new Error(`${Key} did not arrive whole`)
  inBucket.set(Key, etag)
  sent += body.length
}

const blanks = new Map<string, Promise<Buffer>>()
function blank(format: Format, kept: boolean) {
  const name = `${format}${kept}`
  let made = blanks.get(name)
  if (!made) {
    const text = kept ? "Picture archived" : "Picture removed"
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="64"><rect width="240" height="64" fill="#ddd"/><text x="120" y="38" font-family="Helvetica" font-size="18" text-anchor="middle" fill="#333">${text}</text></svg>`
    made = sharp(Buffer.from(svg)).toFormat(format, { quality: 60 }).toBuffer()
    blanks.set(name, made)
  }
  return made
}

function formatOf(base64: string): Format | null {
  for (const [start, format] of Object.entries(FORMATS)) if (base64.startsWith(start)) return format
  return null
}

// Every picture in a line of a chat, as the base64 text it is written in.
function pictures(value: unknown, found = new Set<string>(), field = "") {
  if (typeof value === "string") {
    if (!FIELDS.has(field)) return found
    const base64 = value.startsWith("data:image/") ? value.slice(value.indexOf(",") + 1) : value
    if (formatOf(base64)) found.add(base64)
  } else if (Array.isArray(value)) for (const v of value) pictures(v, found, field)
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) pictures(v, found, k)
  return found
}

function tagOf(body: Buffer) {
  const at = body.lastIndexOf(TAG)
  return at < 0 || body.length - at > 200 ? null : body.subarray(at + TAG.length).toString()
}

// Lines are split on the newline byte alone. A chat's text can hold other characters that readline breaks on.
async function* linesOf(source: Readable) {
  let parts: Buffer[] = []
  for await (const chunk of source as AsyncIterable<Buffer>) {
    let from = 0
    for (let at = chunk.indexOf(10); at >= 0; at = chunk.indexOf(10, from)) {
      parts.push(chunk.subarray(from, at + 1))
      yield Buffer.concat(parts)
      parts = []
      from = at + 1
    }
    if (from < chunk.length) parts.push(chunk.subarray(from))
  }
  if (parts.length) yield Buffer.concat(parts)
}

const packed = (file: string) => file.endsWith(".zst")
function read(file: string) {
  const raw = createReadStream(file)
  if (!packed(file)) return raw
  const out = createZstdDecompress()
  raw.on("error", (e) => out.destroy(e))
  return raw.pipe(out)
}

// Rewrites a chat a line at a time beside itself, and swaps it in only when all of it worked and nobody wrote to it.
async function rewrite(file: string, shortest: number, change: (line: Buffer) => Promise<Buffer>) {
  const before = await stat(file)
  const partial = join(dirname(file), `.${basename(file)}.partial`)
  let changed = 0
  try {
    let done: Promise<void> | null = null
    let out: Writable | null = null
    if (!dry) {
      const disk = createWriteStream(partial, { mode: before.mode })
      done = finished(disk)
      done.catch(() => {})
      if (packed(file)) {
        const zip = createZstdCompress()
        zip.on("error", (e) => disk.destroy(e))
        zip.pipe(disk)
        out = zip
      } else out = disk
    }
    for await (const line of linesOf(read(file))) {
      const next = line.length < shortest ? line : await change(line)
      if (next !== line) {
        JSON.parse(next.toString())
        changed++
      }
      if (out && !out.write(next)) await Promise.race([once(out, "drain"), done])
    }
    out?.end()
    await done
    if (!changed || dry) return 0
    const now = await stat(file)
    if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) {
      console.log(`skipped ${file}: it was written to meanwhile`)
      return 0
    }
    const after = await stat(partial)
    // The date stays, since the apps sort by it and Claude Code deletes chats by it.
    await utimes(partial, before.atime, before.mtime)
    await rename(partial, file)
    return before.size - after.size
  } finally {
    await rm(partial, { force: true })
  }
}

// D20 art is often made from a folder on the Desktop or the home folder, so where a chat ran is not enough. A chat counts
// as D20 when it ran in a folder named for D20 or on the Desktop, does not say where it ran, or names the project anywhere.
async function isD20(file: string) {
  let where = file.startsWith(`${CLAUDE}/`) ? relative(CLAUDE, file).split("/")[0] : ""
  for await (const line of linesOf(read(file))) {
    if (!where) {
      where = (JSON.parse(line.toString()) as { payload?: { cwd?: string } }).payload?.cwd ?? ""
      if (!where) return true
    }
    if (/d20|[/-]Desktop([/-]|$)/i.test(where) || line.includes("d20adventures")) return true
  }
  return false
}

// The pictures in a line that are big enough to take out and are not placeholders already.
const heavy = (text: string) => [...pictures(JSON.parse(text))].filter((p) => p.length >= SMALL)

// Most chats were cleared by an earlier run, so this looks before anything is written.
async function hasHeavy(file: string) {
  for await (const line of linesOf(read(file))) if (line.length >= SMALL && heavy(line.toString()).length) return true
  return false
}

async function strip(file: string) {
  if (!(await hasHeavy(file))) return { count: 0, bytes: 0, freed: 0, d20: false }
  const d20 = await isD20(file)
  let count = 0
  let bytes = 0
  const freed = await rewrite(file, SMALL, async (line) => {
    const text = line.toString()
    let next = text
    for (const base64 of heavy(text)) {
      const body = Buffer.from(base64, "base64")
      // What does not read back the same is not plain base64, so it is left alone.
      if (tagOf(body) || body.toString("base64") !== base64) continue
      const format = formatOf(base64) as Format
      const name = d20 ? `${createHash("sha256").update(body).digest("hex")}.${format}` : "removed"
      if (d20 && !dry) await keep(PREFIX + name, body)
      const stub = Buffer.concat([await blank(format, d20), Buffer.from(TAG + name)]).toString("base64")
      const parts = next.split(base64)
      count += parts.length - 1
      bytes += (parts.length - 1) * (base64.length - stub.length)
      next = parts.join(stub)
    }
    return next === text ? line : Buffer.from(next)
  })
  return { count, bytes, freed, d20 }
}

async function restore(file: string) {
  let count = 0
  // A line whose pictures left can be short, so every line is read.
  await rewrite(file, 0, async (line) => {
    const text = line.toString()
    let next = text
    for (const base64 of pictures(JSON.parse(text))) {
      const name = tagOf(Buffer.from(base64, "base64"))
      if (!name || name === "removed") continue
      const res = await s3.send(new GetObjectCommand({ Bucket, Key: PREFIX + name }))
      const body = Buffer.from((await res.Body?.transformToByteArray()) ?? [])
      if (createHash("sha256").update(body).digest("hex") !== name.split(".")[0]) throw new Error(`${name} came back different`)
      next = next.replaceAll(base64, body.toString("base64"))
      count++
    }
    return next === text ? line : Buffer.from(next)
  })
  console.log(`${dry ? "would put back" : "put back"} ${count} pictures in ${file}`)
}

async function oldFiles(root: string, wanted: RegExp) {
  if (!existsSync(root)) return []
  const out: { file: string; size: number }[] = []
  for (const e of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !wanted.test(e.name)) continue
    const file = join(e.parentPath, e.name)
    const s = await stat(file).catch(() => null)
    if (s && Date.now() - s.mtimeMs >= idle) out.push({ file, size: s.size })
  }
  return out
}

function openFiles() {
  // lsof exits 1 when it cannot see some process, and still prints the rest.
  try {
    return new Set(execFileSync("lsof", ["-nP", "-Fn", "-u", String(process.getuid?.())], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).toString().split("\n").map((l) => l.slice(1)))
  } catch (e) {
    const out = (e as { stdout?: Buffer }).stdout?.toString()
    if (!out) throw new Error("could not tell which chats are open, so nothing was changed")
    return new Set(out.split("\n").map((l) => l.slice(1)))
  }
}

async function main() {
  if (args.includes("--restore")) {
    if (!named.length) throw new Error("name the chat to restore")
    for (const file of named) await restore(file)
    return
  }
  const open = openFiles()
  const chats = named.length
    ? await Promise.all(named.map(async (file) => ({ file, size: (await stat(file)).size })))
    : [...(await oldFiles(CLAUDE, /^[^.].*\.jsonl$/)), ...(await oldFiles(CODEX, /^[^.].*\.jsonl(\.zst)?$/))]
  if (!dry && !named.length) {
    // What a run left half written when it was killed. The chat itself was never touched.
    for (const root of [CLAUDE, CODEX]) for (const { file } of await oldFiles(root, /^\..*\.jsonl(\.zst)?\.partial$/)) await rm(file)
  }
  if (!dry) await readBucket(PREFIX)

  const total = { d20: 0, other: 0, bytes: 0, freed: 0, failed: 0 }
  let next = 0
  let said = Date.now()
  const worker = async () => {
    while (next < chats.length) {
      const { file } = chats[next++]
      if (open.has(file)) continue
      try {
        const r = await strip(file)
        total[r.d20 ? "d20" : "other"] += r.count
        total.bytes += r.bytes
        total.freed += r.freed
      } catch (e) {
        total.failed++
        console.error(`left as it was: ${file}: ${e instanceof Error ? e.message : e}`)
      }
      if (Date.now() - said > 30_000) {
        said = Date.now()
        console.log(`${next} of ${chats.length} chats, ${mb(sent)} uploaded, ${mb(total.freed)} freed`)
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])

  let media = 0
  if (!named.length) {
    const accounts = existsSync(T3_GEMINI) ? await readdir(T3_GEMINI) : []
    for (const folder of [...FOLDERS, ...accounts.map((id) => join(T3_GEMINI, id, "antigravity-acp/brain"))]) {
      const files = await oldFiles(folder, MEDIA)
      if (!files.length) continue
      if (!dry) await readBucket(`archive/${relative(HOME, folder)}/`)
      let left = 0
      for (const { file, size } of files) {
        if (open.has(file)) continue
        try {
          if (!dry) {
            const parts: Buffer[] = []
            for await (const part of createReadStream(file)) parts.push(part as Buffer)
            await keep(`archive/${relative(HOME, file)}`, Buffer.concat(parts))
            await rm(file)
          }
          left += size
        } catch (e) {
          total.failed++
          console.error(`left as it was: ${file}: ${e instanceof Error ? e.message : e}`)
        }
      }
      console.log(`${mb(left)} of media ${dry ? "to archive" : "archived"} from ~/${relative(HOME, folder)}`)
      media += left
    }
  }
  console.log(`${chats.length} chats: ${total.d20} D20 pictures ${dry ? "to archive" : "archived"}, ${total.other} others ${dry ? "to delete" : "deleted"}, ${mb(total.bytes)} of text form.`)
  console.log(`Media files: ${mb(media)}.${dry ? "" : ` ${mb(sent)} uploaded, ${mb(total.freed + media)} freed.`}`)
  if (total.failed) process.exitCode = 1
}

main().catch((err) => {
  console.error(String(err instanceof Error ? err.message : err))
  process.exit(1)
})
