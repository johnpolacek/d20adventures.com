// An adventure's art and figures, downloaded as it is played (runtime/files.ts), and served to the stage by the app's
// own file server (src-tauri/src/files.rs). A scene waits for its own files. The rest of the adventure's follow in the background, so
// later scenes are ready when play reaches them.
import { invoke, isTauri } from "@tauri-apps/api/core"
import { serveFrom } from "@d20/stage/served"
import { useEffect, useState } from "react"
import { DownloadScheduler, type DownloadTransport, type FetchResult, type FileEntry, type FilePlan } from "./files-scheduler"
import { recordDiagnostic } from "./diagnostics"

const command = <T>(command: Record<string, unknown>) => invoke<T>("files_command", { command })

let host: Promise<string | null> | null = null
/** The app's own file server on 127.0.0.1 (src-tauri/src/files.rs), or null outside the app. */
export const appFilesHost = () => (host ??= isTauri() ? invoke<string>("files_host").catch(() => null) : Promise.resolve(null))

/** Points the stage's files at the app's own file server. The window calls it once, before it shows anything. */
export async function serveAppFiles() {
  const address = await appFilesHost()
  if (address) serveFrom(address)
}

const scheduler = new DownloadScheduler()

const transport: DownloadTransport = {
  plan: (adventureId: string, encounterId?: string) =>
    command<FilePlan>({ kind: "filesPlan", adventureId, ...(encounterId ? { encounterId } : {}) }),
  fetch: (adventureId: string, files: FileEntry[]) =>
    command<FetchResult>({ kind: "filesFetch", adventureId, paths: files.map((f) => f.path) }).catch(() => ({
      done: [],
      failed: files.map((f) => f.path),
    })),
}

export type SceneFiles = { ready: boolean; progress: number | null }

const NOTHING_NEEDED: SceneFiles = { ready: true, progress: null }
const WAITING: SceneFiles = { ready: false, progress: null }

/** Whether the scene's files are in. `progress` is 0 to 1 once the wait looks longer than a few seconds, else null.
 * `playing`: an adventure is under way, so the rest of its files follow in the background. The title screen's scene
 * fetches its own alone. */
export function useSceneFiles(adventureId: string | undefined, encounterId: string | undefined, playing: boolean): SceneFiles {
  const needed = isTauri() && Boolean(adventureId)
  const scene = `${adventureId} ${encounterId}`
  // Whose files these are goes with them. The first render of a new encounter still holds the last one's, and reading
  // those as its own built the stage before its files had come.
  const [state, setState] = useState<SceneFiles & { scene: string }>({ scene, ready: false, progress: null })
  const files = !needed ? NOTHING_NEEDED : state.scene === scene ? state : WAITING
  useEffect(() => {
    if (!isTauri() || !adventureId) return
    const abort = new AbortController()
    setState({ scene, ready: false, progress: null })
    void scheduler
      .loadScene({
        adventureId,
        encounterId,
        signal: abort.signal,
        transport,
        onProgress: (progress) => setState((s) => (s.ready ? s : { scene, ready: false, progress })),
        onReady: () => setState({ scene, ready: true, progress: null }),
        onFailed: (paths) => {
          for (const path of paths.slice(0, 6)) {
            recordDiagnostic({
              category: "asset_load",
              code: "ASSET_FETCH_FAILED",
              severity: "error",
              source: "runtime.files",
              message: `Failed to download or verify cached asset: ${path}`,
              assetPath: path,
              encounterId,
              recoverable: true,
              context: { adventure: adventureId, phase: "foreground" },
            })
          }
        },
      })
    return () => {
      abort.abort()
    }
  }, [adventureId, encounterId, scene])
  // Apart from the scene's own files, so a game that starts on the scene already up does not load that scene again.
  const { ready } = files
  useEffect(() => {
    if (!isTauri() || !adventureId || !playing || !ready) return
    void scheduler.fillIn(adventureId, transport, {
      onFailed: (paths) => {
        for (const path of paths.slice(0, 4)) {
          recordDiagnostic({
            category: "asset_load",
            code: "ASSET_FETCH_FAILED",
            severity: "warning",
            source: "runtime.files",
            message: `Background asset fetch failed: ${path}`,
            assetPath: path,
            recoverable: true,
            context: { adventure: adventureId, phase: "background" },
          })
        }
      },
    })
  }, [adventureId, encounterId, playing, ready])
  return files
}
