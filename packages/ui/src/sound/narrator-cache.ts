// Transformers stores every download in Cache Storage. Some browsers reject the 325 MB
// model there even when the site has room. Stream it into the origin's private file
// system instead. Keep reading existing Cache Storage copies and use it for small files.
export const NARRATOR_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX"
const modelUrl = `https://huggingface.co/${NARRATOR_MODEL}/resolve/main/onnx/model.onnx`
const filename = "kokoro-82m-v1.0-fp32.onnx"

async function modelFile(create: boolean) {
  try {
    const root = await navigator.storage.getDirectory()
    return await root.getFileHandle(filename, { create })
  } catch {
    return undefined
  }
}

async function browserCache() {
  try {
    return await caches.open("transformers-cache")
  } catch {
    return undefined
  }
}

export const narratorCache = {
  async match(key: string): Promise<Response | undefined> {
    if (key === modelUrl) {
      const file = await (await modelFile(false))?.getFile().catch(() => undefined)
      // A newly created file stays empty until the stream closes successfully.
      if (file?.size) return new Response(file, { headers: { "Content-Length": String(file.size) } })
    }
    return (await browserCache())?.match(key).catch(() => undefined)
  },
  async put(key: string, response: Response) {
    if (key === modelUrl && response.body) {
      const file = await modelFile(true)
      const writer = await file?.createWritable().catch(() => undefined)
      if (writer) return response.body.pipeTo(writer)
    }
    await (await browserCache())?.put(key, response)
  },
}

export async function voiceCached() {
  const response = await narratorCache.match(modelUrl)
  if (!response) return false
  await response.body?.cancel()
  return true
}
