import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { sharedTranscriptSchema, type SharedTranscriptV1 } from "@d20/gm-core/telemetry"
import { s3Client } from "@/lib/aws"

const TRANSCRIPT_PREFIX = "playtesting/transcripts/"
const SYNTHETIC_PREFIX = "playtesting/synthetic/"
const LOCAL_SYNTHETIC_PREFIX = "local-synthetic:"
const LOCAL_SYNTHETIC_DIR = join(process.cwd(), ".next", "cache", "playtesting-synthetic")

const safePart = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || "unknown"

function bucket(): { s3: NonNullable<typeof s3Client>; Bucket: string } | null {
  const Bucket = process.env.AWS_BUCKET_DATA
  if (!s3Client || !Bucket) return null
  return { s3: s3Client, Bucket }
}

export function isPlaytestingS3Configured(): boolean {
  return bucket() !== null
}

export function transcriptObjectKey(installationId: string, sessionId: string, synthetic = false): string {
  const prefix = synthetic ? SYNTHETIC_PREFIX : TRANSCRIPT_PREFIX
  return `${prefix}${safePart(installationId)}/${safePart(sessionId)}.json`
}

export function isAllowedPlaytestingKey(key: string): boolean {
  return (
    key.startsWith(TRANSCRIPT_PREFIX) ||
    key.startsWith(SYNTHETIC_PREFIX) ||
    key.startsWith(LOCAL_SYNTHETIC_PREFIX)
  )
}

export async function savePlaytestTranscript(
  transcript: SharedTranscriptV1,
  options?: { synthetic?: boolean }
): Promise<{ key: string; bytes: number }> {
  const synthetic = Boolean(options?.synthetic)
  const payload = JSON.stringify(transcript)
  const bytes = Buffer.byteLength(payload, "utf8")
  const s3Store = bucket()

  if (!s3Store) {
    if (!synthetic) {
      throw new Error("Private transcript storage (AWS_BUCKET_DATA) is not configured.")
    }
    mkdirSync(LOCAL_SYNTHETIC_DIR, { recursive: true })
    const fileName = `${safePart(transcript.sessionId)}.json`
    writeFileSync(join(LOCAL_SYNTHETIC_DIR, fileName), payload, "utf8")
    return { key: `${LOCAL_SYNTHETIC_PREFIX}${fileName}`, bytes }
  }

  const Key = transcriptObjectKey(transcript.installationId, transcript.sessionId, synthetic)
  await s3Store.s3.send(
    new PutObjectCommand({
      Bucket: s3Store.Bucket,
      Key,
      Body: payload,
      ContentType: "application/json",
    })
  )
  return { key: Key, bytes }
}

export async function readPlaytestTranscript(key: string): Promise<SharedTranscriptV1 | null> {
  if (!isAllowedPlaytestingKey(key)) return null

  if (key.startsWith(LOCAL_SYNTHETIC_PREFIX)) {
    const fileName = safePart(key.slice(LOCAL_SYNTHETIC_PREFIX.length).replace(/\.json$/, "")) + ".json"
    try {
      const raw = readFileSync(join(LOCAL_SYNTHETIC_DIR, fileName), "utf8")
      return sharedTranscriptSchema.parse(JSON.parse(raw))
    } catch {
      return null
    }
  }

  const s3Store = bucket()
  if (!s3Store) return null
  try {
    const obj = await s3Store.s3.send(new GetObjectCommand({ Bucket: s3Store.Bucket, Key: key }))
    const raw = await obj.Body?.transformToString()
    if (!raw) return null
    return sharedTranscriptSchema.parse(JSON.parse(raw))
  } catch (error) {
    const code = (error as { name?: string; Code?: string })?.name ?? (error as { Code?: string })?.Code
    if (code === "NoSuchKey" || code === "NotFound") return null
    console.error("[playtesting/s3] failed to read transcript", key, error)
    return null
  }
}

export async function deletePlaytestTranscriptKeys(keys: readonly string[]): Promise<{ deleted: number }> {
  const unique = [...new Set(keys.filter((k) => Boolean(k) && isAllowedPlaytestingKey(k)))]
  if (unique.length === 0) return { deleted: 0 }

  let deleted = 0
  const s3Store = bucket()

  for (const key of unique) {
    if (key.startsWith(LOCAL_SYNTHETIC_PREFIX)) {
      const fileName = safePart(key.slice(LOCAL_SYNTHETIC_PREFIX.length).replace(/\.json$/, "")) + ".json"
      try {
        rmSync(join(LOCAL_SYNTHETIC_DIR, fileName), { force: true })
        deleted++
      } catch {}
      continue
    }
    if (!s3Store) continue
    try {
      await s3Store.s3.send(new DeleteObjectCommand({ Bucket: s3Store.Bucket, Key: key }))
      deleted++
    } catch (error) {
      const code = (error as { name?: string; Code?: string })?.name ?? (error as { Code?: string })?.Code
      if (code !== "NoSuchKey" && code !== "NotFound") {
        console.error("[playtesting/s3] failed to delete transcript", key, error)
      }
    }
  }

  return { deleted }
}
