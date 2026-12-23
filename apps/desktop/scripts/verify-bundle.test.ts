import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { assertBundleValid, STRIPPED_STAGE_DIRS, verifyBundle } from "./verify-bundle"

const write = (file: string, content: string | Buffer = "ok") => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

function makeFixture() {
  const base = mkdtempSync(join(tmpdir(), "d20-verify-bundle-"))
  const repoRoot = join(base, "repo")
  const bundleDir = join(base, "dist")
  const bundledManifestPath = join(base, "bundled.json")

  const stageKit = [
    "stage/photoreal.json",
    "stage/trees/trees.json",
    "stage/trees/dead2-lod1.glb",
    "stage/basis/basis_transcoder.js",
    "stage/basis/basis_transcoder.wasm",
    "stage/blackthorn/grate.glb",
    "stage/sounds/d20-roll-1.mp3",
    "stage/standing-stones/mossy_rock_baseColor.jpg",
    "stage/textures/stone-old.jpg",
    "stage/valkarr-forest-trail/woodland.png",
  ]
  for (const rel of stageKit) {
    write(join(repoRoot, "public", rel), "asset-bytes")
    write(join(bundleDir, rel), "asset-bytes")
  }
  // Stripped directories in repo public/stage are not required in the bundle.
  for (const dir of STRIPPED_STAGE_DIRS) {
    write(join(repoRoot, "public/stage", dir, "example.webp"), "stripped")
  }
  // Adventure/home assets declared in bundled.json.
  const bundled = [
    "stage/art/welcome-to-kordavos/the-gates-of-kordavos.webp",
    "asset-library/characters/guard/lod1.glb",
    "asset-library/props/barrel/lod0.glb",
  ]
  for (const rel of bundled) write(join(bundleDir, rel), "bundled-bytes")
  write(bundledManifestPath, JSON.stringify(bundled))

  return { base, repoRoot, bundleDir, bundledManifestPath }
}

test("verifyBundle passes when all required /stage/ files and bundled.json entries exist", () => {
  const { base, repoRoot, bundleDir, bundledManifestPath } = makeFixture()
  try {
    const result = assertBundleValid({ repoRoot, bundleDir, bundledManifestPath, label: "dist" })
    assert.equal(result.checkedStageFiles, 10)
    assert.equal(result.checkedBundledFiles, 3)
    assert.deepEqual(result.missingStageFiles, [])
    assert.deepEqual(result.missingBundledFiles, [])
    assert.deepEqual(result.emptyFiles, [])
    assert.deepEqual(result.unexpectedDotfiles, [])
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test("verifyBundle fails when a required /stage/ tree GLB or basis transcoder is missing", () => {
  const { base, repoRoot, bundleDir, bundledManifestPath } = makeFixture()
  try {
    rmSync(join(bundleDir, "stage/trees/dead2-lod1.glb"))
    rmSync(join(bundleDir, "stage/basis/basis_transcoder.wasm"))
    const result = verifyBundle({ repoRoot, bundleDir, bundledManifestPath })
    assert.deepEqual(result.missingStageFiles, ["stage/basis/basis_transcoder.wasm", "stage/trees/dead2-lod1.glb"])
    assert.throws(() => assertBundleValid({ repoRoot, bundleDir, bundledManifestPath }), /stage\/trees\/dead2-lod1\.glb/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test("verifyBundle fails when a file listed in bundled.json is missing or empty", () => {
  const { base, repoRoot, bundleDir, bundledManifestPath } = makeFixture()
  try {
    rmSync(join(bundleDir, "asset-library/props/barrel/lod0.glb"))
    writeFileSync(join(bundleDir, "stage/blackthorn/grate.glb"), "")
    const result = verifyBundle({ repoRoot, bundleDir, bundledManifestPath })
    assert.deepEqual(result.missingBundledFiles, ["asset-library/props/barrel/lod0.glb"])
    assert.deepEqual(result.emptyFiles, ["stage/blackthorn/grate.glb"])
    assert.throws(() => assertBundleValid({ repoRoot, bundleDir, bundledManifestPath }), /asset-library\/props\/barrel\/lod0\.glb/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test("verifyBundle rejects dotfiles leaked into bundled /stage/", () => {
  const { base, repoRoot, bundleDir, bundledManifestPath } = makeFixture()
  try {
    write(join(bundleDir, "stage/.DS_Store"), "mac-junk")
    const result = verifyBundle({ repoRoot, bundleDir, bundledManifestPath })
    assert.deepEqual(result.unexpectedDotfiles, ["stage/.DS_Store"])
    assert.throws(() => assertBundleValid({ repoRoot, bundleDir, bundledManifestPath }), /\.DS_Store/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test("src-tauri/src/files.rs resolves embedded assets by exact key and does not filter by Tauri text/html mime fallback", () => {
  const desktopDir = resolve(fileURLToPath(new URL("../", import.meta.url)))
  const source = readFileSync(join(desktopDir, "src-tauri/src/files.rs"), "utf8")
  assert.doesNotMatch(source, /mime_type\(\)\.starts_with\("text\/html"\)/, "files.rs must not drop embedded binary assets whose Tauri MimeType fallback is text/html")
  assert.match(source, /asset_resolver\(\)\s*\.iter\(\)/, "files.rs must index exact embedded asset keys via asset_resolver().iter()")
  assert.match(source, /content_type\(&?rel\)/, "files.rs must serve embedded assets with its own content_type table")
})
