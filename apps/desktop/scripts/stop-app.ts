import { type ChildProcess, spawnSync } from "node:child_process"

/**
 * Closes a dev app a script opened, and the dev server it started on its port. The app must have been spawned
 * `detached`, so that everything it started is in its own group and closes with it.
 */
export function stopApp(app: ChildProcess, port: number) {
  if (app.pid) {
    try {
      process.kill(-app.pid, "SIGTERM")
    } catch {
      // Already closed.
    }
  }
  const { stdout = "" } = spawnSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" })
  for (const pid of stdout.trim().split("\n").filter(Boolean)) {
    try {
      process.kill(Number(pid), "SIGTERM")
    } catch {
      // Already closed.
    }
  }
}
