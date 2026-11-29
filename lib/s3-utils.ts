// Server only, and not a server action: as one, a browser could read, write or delete any key in the bucket.

import type { Readable } from "node:stream"
import { CopyObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { getAssetUrl, isAwsConfigured, s3Client } from "./aws"

/**
 * Upload a file to S3
 * @param file The file to upload
 * @param key The S3 object key (path + filename)
 * @param contentType Optional content type
 * @returns The URL of the uploaded file through CloudFront
 */
export async function uploadFileToS3(file: File | Blob, key: string, contentType?: string): Promise<string> {
  if (!isAwsConfigured() || !s3Client) {
    throw new Error("AWS S3 is not configured")
  }

  // Convert file to buffer
  const arrayBuffer = await file.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  // Set up the upload parameters
  const params = {
    Bucket: process.env.AWS_BUCKET_PUBLIC,
    Key: key,
    Body: buffer,
    ContentType: contentType || file.type,
    CacheControl: key.includes("hackathon/covers") ? "no-cache" : "public, max-age=31536000",
  }

  // Upload to S3
  await s3Client.send(new PutObjectCommand(params))

  // Get the URL (with timestamp for cache busting)
  const url = getAssetUrl(key, true)
  if (!url) {
    throw new Error("Failed to generate asset URL")
  }

  return url
}

export const transferImageToS3 = async (imageUrl: string, key: string): Promise<string> => {
  if (!isAwsConfigured() || !s3Client) {
    throw new Error("AWS S3 is not configured")
  }

  try {
    // Download the image from the URL
    const response = await fetch(imageUrl)
    const arrayBuffer = await response.arrayBuffer()

    // Prepare the parameters for uploading to S3
    const params = {
      Bucket: process.env.AWS_BUCKET_PUBLIC,
      Key: key,
      Body: Buffer.from(arrayBuffer),
      ContentType: response.headers.get("content-type") || "application/octet-stream",
      ContentLength: Number.parseInt(response.headers.get("content-length") || "0", 10),
    }

    // Upload the image to the S3 bucket
    const putCommand = new PutObjectCommand(params)

    await s3Client.send(putCommand)

    // Get the URL
    const publicUrl = getAssetUrl(key)
    if (!publicUrl) {
      throw new Error("Failed to generate asset URL")
    }

    return publicUrl
  } catch (error) {
    throw new Error(`Error uploading image to S3: ${error}`)
  }
}

// Helper function to convert a Readable stream to a string
export const streamToString = async (stream: Readable): Promise<string> => {
  const chunks: unknown[] = []
  return new Promise((resolve, reject) => {
    stream.on("data", (chunk) => chunks.push(chunk))
    stream.on("end", () => resolve(Buffer.concat(chunks as Buffer[]).toString("utf8")))
    stream.on("error", reject)
  })
}

/**
 * Read a JSON file from S3 (private data bucket)
 * @param key The S3 object key (path + filename)
 * @returns The parsed JSON object
 */
export async function readJsonFromS3(key: string): Promise<unknown> {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket) {
    throw new Error("AWS_BUCKET_DATA is not set")
  }
  if (!isAwsConfigured() || !s3Client) {
    throw new Error("AWS S3 is not configured")
  }
  try {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    })
    const response = await s3Client.send(command)
    if (!response.Body) {
      throw new Error("No file body returned from S3")
    }
    // Convert stream to string
    const jsonString = await streamToString(response.Body as Readable)
    try {
      // Parse and return JSON
      return JSON.parse(jsonString)
    } catch (parseError) {
      console.error("Failed to parse JSON from S3:", {
        key,
        jsonString,
        parseError,
      })
      throw new Error(`Invalid JSON in S3 object: ${key}`)
    }
  } catch (error) {
    throw new Error(`Error reading JSON from S3: ${error}`)
  }
}

/** Whether a read failed because nothing is stored at that key, so a page can answer 404 and not 500.
    readJsonFromS3 folds S3's error into its message, and S3 names a missing key NoSuchKey. */
export function isMissingS3Object(error: unknown): boolean {
  return error instanceof Error && error.message.includes("NoSuchKey")
}

// Hero sheets that polls read again and again, kept briefly on this server. A save through updateJsonOnS3 here drops
// its copy, and another server's copy is at most CACHE_MS old.
const CACHE_MS = 30_000
const cached = new Map<string, { at: number; data: Promise<unknown> }>()

/** readJsonFromS3, from a copy read within the last 30 seconds when this server has one. */
export function readJsonFromS3Cached(key: string): Promise<unknown> {
  const now = Date.now()
  const hit = cached.get(key)
  if (hit && now - hit.at < CACHE_MS) return hit.data
  if (cached.size > 500) for (const [k, v] of cached) if (now - v.at >= CACHE_MS) cached.delete(k)
  const data = readJsonFromS3(key)
  cached.set(key, { at: now, data })
  data.catch(() => cached.get(key)?.data === data && cached.delete(key))
  return data
}

export async function updateJsonOnS3(key: string, data: unknown): Promise<void> {
  cached.delete(key)
  console.log("[updateJsonOnS3] Starting with key:", key)
  console.log("[updateJsonOnS3] Data to save:", JSON.stringify(data, null, 2))

  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  console.log("[updateJsonOnS3] Using bucket:", bucket)

  if (!bucket) {
    console.error("[updateJsonOnS3] AWS_BUCKET_DATA is not set")
    throw new Error("AWS_BUCKET_DATA is not set")
  }

  console.log("[updateJsonOnS3] Checking AWS configuration...")
  if (!isAwsConfigured() || !s3Client) {
    console.error("[updateJsonOnS3] AWS S3 is not configured")
    throw new Error("AWS S3 is not configured")
  }

  console.log("[updateJsonOnS3] AWS configuration is valid")

  try {
    const jsonString = JSON.stringify(data, null, 2)
    console.log("[updateJsonOnS3] JSON string length:", jsonString.length)

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: jsonString,
      ContentType: "application/json",
    })

    console.log("[updateJsonOnS3] Sending PutObjectCommand to S3...")
    await s3Client.send(command)
    console.log("[updateJsonOnS3] Successfully uploaded to S3")
  } catch (error) {
    console.error("[updateJsonOnS3] Error updating JSON on S3:", JSON.stringify(error, null, 2))
    console.error("[updateJsonOnS3] Error stack:", error instanceof Error ? error.stack : "No stack trace")
    throw new Error(`Error updating JSON on S3: ${error}`)
  }
}

export async function copyS3Object(sourceKey: string, destinationKey: string): Promise<void> {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket) {
    throw new Error("AWS_BUCKET_DATA is not set")
  }
  if (!isAwsConfigured() || !s3Client) {
    throw new Error("AWS S3 is not configured")
  }

  try {
    const command = new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${sourceKey}`,
      Key: destinationKey,
    })
    await s3Client.send(command)
    console.log(`Successfully copied ${sourceKey} to ${destinationKey}`)
  } catch (error) {
    console.error("Error copying S3 object:", { sourceKey, destinationKey, error })
    throw new Error(`Error copying S3 object: ${error}`)
  }
}

/**
 * List and read all .json files within a given directory on S3 (private data bucket)
 * @param directoryPrefix The directory prefix (e.g., "adventures/" or "templates/")
 * @param exclude Optional array of filenames to exclude (e.g., ["setting-data.json"])
 * @returns Array of objects with key and parsed JSON data
 */
export async function listAndReadJsonFilesInS3Directory(directoryPrefix: string, exclude: string[] = []): Promise<Array<{ key: string; data: unknown }>> {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket) {
    throw new Error("AWS_BUCKET_DATA is not set")
  }
  if (!isAwsConfigured() || !s3Client) {
    throw new Error("AWS S3 is not configured")
  }

  try {
    const command = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: directoryPrefix,
    })

    const response = await s3Client.send(command)

    if (!response.Contents) {
      return []
    }

    // Filter for .json files and exclude specified files
    const jsonFiles = response.Contents.filter((object) => {
      if (!object.Key || !object.Key.endsWith(".json")) {
        return false
      }

      // Only include files in the top level of the directory (no subdirectories)
      const relativePath = object.Key.replace(directoryPrefix, "")
      if (relativePath.includes("/")) {
        return false // Skip files in subdirectories
      }

      // Extract filename from the full key
      const filename = object.Key.split("/").pop() || ""
      return !exclude.includes(filename)
    })
      .map((object) => object.Key!)
      .sort()

    // Read the content of each JSON file
    const results = await Promise.all(
      jsonFiles.map(async (key) => {
        try {
          const data = await readJsonFromS3(key)
          return { key, data }
        } catch (error) {
          console.error(`Error reading JSON file ${key}:`, error)
          throw new Error(`Failed to read JSON file ${key}: ${error}`)
        }
      })
    )

    return results
  } catch (error) {
    console.error("Error listing and reading JSON files from S3:", { directoryPrefix, error })
    throw new Error(`Error listing and reading JSON files from S3: ${error}`)
  }
}

export async function deleteS3Object(key: string): Promise<void> {
  cached.delete(key)
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket) throw new Error("AWS_BUCKET_DATA is not set")
  if (!isAwsConfigured() || !s3Client) throw new Error("AWS S3 is not configured")
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3")
  const command = new DeleteObjectCommand({ Bucket: bucket, Key: key })
  await s3Client.send(command)
}

const dataBucket = () => {
  const bucket = process.env.bucketData || process.env.AWS_BUCKET_DATA
  if (!bucket) throw new Error("AWS_BUCKET_DATA is not set")
  if (!isAwsConfigured() || !s3Client) throw new Error("AWS S3 is not configured")
  return { bucket, client: s3Client }
}

/** Keeps a file in the private data bucket. */
export async function putPrivateFile(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const { bucket, client } = dataBucket()
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }))
}

/** A file from the private data bucket, or null when nothing is stored at that key. */
export async function readPrivateFile(key: string): Promise<Uint8Array | null> {
  const { bucket, client } = dataBucket()
  try {
    const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
    return response.Body ? await response.Body.transformToByteArray() : null
  } catch (error) {
    if ((error as { name?: string }).name === "NoSuchKey") return null
    throw error
  }
}

/** A link a browser can fetch a file in the private data bucket by, good for `seconds`, or null when nothing is stored
    at that key. The bucket sends the file itself, so none of it passes through the website. */
export async function privateFileLink(key: string, seconds: number, cacheControl?: string): Promise<string | null> {
  const { bucket, client } = dataBucket()
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
  } catch (error) {
    if ((error as { name?: string }).name === "NotFound") return null
    throw error
  }
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key, ResponseCacheControl: cacheControl }), { expiresIn: seconds })
}

/** A link a file of exactly `bytes` bytes and that type can be sent to the private data bucket by, good for `seconds`.
    The bucket takes the file itself, and turns away any other size or type. */
export async function privateUploadLink(key: string, contentType: string, bytes: number, seconds: number): Promise<string> {
  const { bucket, client } = dataBucket()
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: bytes })
  return getSignedUrl(client, command, { expiresIn: seconds, signableHeaders: new Set(["content-type", "content-length"]) })
}

const publicBucket = () => {
  const bucket = process.env.AWS_BUCKET_PUBLIC
  if (!bucket) throw new Error("AWS_BUCKET_PUBLIC is not set")
  if (!isAwsConfigured() || !s3Client) throw new Error("AWS S3 is not configured")
  return { bucket, client: s3Client }
}

/** A presigned PUT URL for an immutable public asset (e.g. a host-uploaded hero 3D figure), locked to exact size and type. */
export async function publicUploadLink(key: string, contentType: string, bytes: number, seconds: number): Promise<string> {
  const { bucket, client } = publicBucket()
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    ContentLength: bytes,
    CacheControl: "public, max-age=31536000, immutable",
  })
  return getSignedUrl(client, command, { expiresIn: seconds, signableHeaders: new Set(["content-type", "content-length"]) })
}

/** Whether an object exists in the public asset bucket. */
export async function publicFileExists(key: string): Promise<boolean> {
  const { bucket, client } = publicBucket()
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    return true
  } catch (error) {
    if ((error as { name?: string }).name === "NotFound") return false
    throw error
  }
}

/** Reads and parses a JSON file from the public asset bucket, or returns null when absent. */
export async function readPublicJson(key: string): Promise<unknown | null> {
  const { bucket, client } = publicBucket()
  try {
    const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
    if (!response.Body) return null
    const text = await response.Body.transformToString("utf8")
    return JSON.parse(text) as unknown
  } catch (error) {
    if ((error as { name?: string }).name === "NoSuchKey") return null
    throw error
  }
}
