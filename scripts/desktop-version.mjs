// Raises the desktop app's version in the four files that hold it, and prints the new one.
// Usage: node scripts/desktop-version.mjs patch | minor | major | 1.2.3
import { readFileSync, writeFileSync } from "node:fs"

const files = [
  ["apps/desktop/src-tauri/tauri.conf.json", /("version": ")([^"]+)(")/],
  ["apps/desktop/package.json", /("version": ")([^"]+)(")/],
  ["apps/desktop/src-tauri/Cargo.toml", /(name = "d20-desktop"\nversion = ")([^"]+)(")/],
  ["apps/desktop/src-tauri/Cargo.lock", /(name = "d20-desktop"\nversion = ")([^"]+)(")/],
]

const now = JSON.parse(readFileSync(files[0][0], "utf8")).version
const [major, minor, patch] = now.split(".").map(Number)
const how = process.argv[2] ?? "patch"
const next = { patch: [major, minor, patch + 1], minor: [major, minor + 1, 0], major: [major + 1, 0, 0] }[how]?.join(".") ?? how
if (!/^\d+\.\d+\.\d+$/.test(next)) {
  console.error(`"${how}" is not patch, minor, major or a version like 1.2.3.`)
  process.exit(1)
}
// Every file is read and matched before any is written, so a miss changes nothing.
const edits = files.map(([file, pattern]) => {
  const text = readFileSync(file, "utf8")
  if (!pattern.test(text)) throw new Error(`No version found in ${file}.`)
  return [file, text.replace(pattern, (_, before, _old, after) => before + next + after)]
})
for (const [file, text] of edits) writeFileSync(file, text)
console.log(next)
