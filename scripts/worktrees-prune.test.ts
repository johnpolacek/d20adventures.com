import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { pruneWorktrees, type Use } from "./worktrees-prune"

test("removes only settled worktrees with nothing unsaved in them, and keeps their branches", () => {
  const top = realpathSync(mkdtempSync(join(tmpdir(), "worktrees-")))
  const root = join(top, "repo")
  const within = join(top, "made")
  const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { stdio: "pipe" }).toString()
  const old = new Date(Date.now() - 4 * 86400000)
  try {
    mkdirSync(root)
    mkdirSync(within)
    git(root, "init", "-q", "-b", "main")
    writeFileSync(join(root, ".gitignore"), "node_modules/\n.env\n")
    git(root, "add", ".")
    git(root, "commit", "-qm", "first")
    const names = ["done", "changed", "untracked", "secret", "loose", "scheduled", "open", "recent", "running"]
    for (const name of names) git(root, "worktree", "add", "-q", "-b", name, join(within, name))
    git(root, "worktree", "add", "-q", "-b", "outside", join(top, "outside"))
    mkdirSync(join(within, "done/node_modules"))
    writeFileSync(join(within, "done/node_modules/a.js"), "")
    git(join(within, "done"), "commit", "-q", "--allow-empty", "-m", "work")
    writeFileSync(join(within, "changed/.gitignore"), "")
    writeFileSync(join(within, "untracked/new.txt"), "")
    writeFileSync(join(within, "secret/.env"), "")
    git(join(within, "loose"), "checkout", "-q", "--detach")
    git(join(within, "loose"), "commit", "-q", "--allow-empty", "-m", "on no branch")
    for (const name of names) utimesSync(join(root, ".git/worktrees", name, "logs/HEAD"), old, old)

    const uses: Use[] = names.map((name) => ({
      path: join(within, name),
      settledAt: name === "open" ? null : name === "recent" ? new Date().toISOString() : old.toISOString(),
      scheduled: name === "scheduled",
    }))
    const args = { root, within, uses: () => uses, open: () => [join(within, "running/apps")] }
    assert.deepEqual(pruneWorktrees({ ...args, dry: true }).removed, [join(within, "done")])
    assert.ok(existsSync(join(within, "done")))

    pruneWorktrees(args)
    assert.ok(!existsSync(join(within, "done")))
    for (const name of names.slice(1)) assert.ok(existsSync(join(within, name)), name)
    assert.ok(existsSync(join(top, "outside")))
    assert.match(git(root, "log", "-1", "--format=%s", "done"), /work/)
  } finally {
    rmSync(top, { recursive: true, force: true })
  }
})
