import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as readline from "node:readline"

type RpcResponse = {
  jsonrpc: "2.0"
  id: number
  result?: Record<string, unknown>
  error?: { code: number; message: string }
}

class StdioMcpClient {
  private proc
  private pending = new Map<number, (res: RpcResponse) => void>()
  private nextId = 1

  constructor(rootDir?: string) {
    const args = ["tsx", "scripts/studio-mcp-server.ts", ...(rootDir ? ["--root", rootDir] : [])]
    this.proc = spawn("npx", args, { stdio: ["pipe", "pipe", "inherit"] })
    const rl = readline.createInterface({ input: this.proc.stdout })
    rl.on("line", (line) => {
      const trimmed = line.trim()
      if (!trimmed.startsWith("{")) return
      const msg = JSON.parse(trimmed) as RpcResponse
      const resolve = this.pending.get(msg.id)
      if (resolve) {
        this.pending.delete(msg.id)
        resolve(msg)
      }
    })
  }

  request(method: string, params?: Record<string, unknown>): Promise<RpcResponse> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 15_000)
      this.pending.set(id, (res) => {
        clearTimeout(timer)
        resolve(res)
      })
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) })}\n`)
    })
  }

  async callTool(name: string, args: Record<string, unknown> = {}) {
    const res = await this.request("tools/call", { name, arguments: args })
    assert.ok(!res.error, `JSON-RPC error on ${name}: ${res.error?.message}`)
    const result = res.result as { content: Array<{ type: string; text?: string; mimeType?: string; data?: string }>; isError?: boolean }
    return result
  }

  close() {
    this.proc.stdin.end()
    this.proc.kill()
  }
}

async function testRealRepoServer() {
  const client = new StdioMcpClient()
  try {
    const init = await client.request("initialize", { protocolVersion: "2025-06-18", capabilities: {} })
    assert.equal((init.result?.serverInfo as { name: string })?.name, "d20-adventure-studio")

    const ping = await client.request("ping")
    assert.ok(ping.result)

    const listed = await client.request("tools/list")
    const tools = (listed.result?.tools as Array<{ name: string }>) ?? []
    assert.ok(tools.length >= 16, `Expected >=16 MCP tools, got ${tools.length}`)

    const advList = await client.callTool("d20_adventure_list")
    assert.ok(!advList.isError)
    const parsedList = JSON.parse(advList.content[0].text!) as { adventures: Array<{ planId: string }> }
    assert.ok(parsedList.adventures.some((a) => a.planId === "welcome-to-kordavos"))
    assert.ok(parsedList.adventures.some((a) => a.planId === "covert-cargo"))

    const enc = await client.callTool("d20_adventure_encounter", {
      settingId: "realm-of-myr",
      planId: "covert-cargo",
      encounterId: "the-shipment",
    })
    assert.ok(!enc.isError)
    const encJson = JSON.parse(enc.content[0].text!) as { title: string; npcs: unknown[]; stage: { setPlan: { places: unknown[] } } }
    assert.equal(encJson.title, "The Shipment")
    assert.ok(encJson.npcs.length >= 3)
    assert.ok(Array.isArray(encJson.stage.setPlan.places) && encJson.stage.setPlan.places.length > 0)

    const srd = await client.callTool("d20_srd_search", { kind: "monsters", query: "owlbear" })
    assert.ok(!srd.isError)
    const srdJson = JSON.parse(srd.content[0].text!) as { matches: Array<{ id: string }> }
    assert.ok(srdJson.matches.some((m) => m.id === "owlbear"))

    const figs = await client.callTool("d20_asset_list_figures", { query: "borina" })
    assert.ok(!figs.isError)
    const figsJson = JSON.parse(figs.content[0].text!) as { figures: Array<{ id: string }> }
    assert.ok(figsJson.figures.some((f) => f.id === "borina"))

    const preview = await client.callTool("d20_asset_preview", { kind: "encounter_art", planId: "covert-cargo", id: "the-shipment" })
    assert.ok(!preview.isError)
    assert.equal(preview.content.length, 2)
    assert.equal(preview.content[1].type, "image")
    assert.equal(preview.content[1].mimeType, "image/webp")
    assert.ok((preview.content[1].data?.length ?? 0) > 100)
  } finally {
    client.close()
  }
}

async function testTempWorkspaceMutationsAndRollback() {
  const root = mkdtempSync(join(tmpdir(), "d20-studio-mcp-"))
  const client = new StdioMcpClient(root)
  try {
    // 1. Scaffold a brand-new v2 adventure
    const scaffold = await client.callTool("d20_adventure_scaffold", {
      settingId: "realm-of-myr",
      planId: "kingsgrave-smoke",
      title: "Kingsgrave Smoke Test",
      startEncounterId: "kalev-gate",
      startEncounterTitle: "Kalev Gate",
      level: 5,
    })
    assert.ok(!scaffold.isError, scaffold.content[0]?.text)
    const encPath = "content/settings/realm-of-myr/adventures/kingsgrave-smoke/encounters/kalev-gate.md"
    assert.ok(existsSync(join(root, encPath)))

    // 2. Dry-run validate invalid markdown -> valid: false
    const badVal = await client.callTool("d20_file_validate", {
      settingId: "realm-of-myr",
      planId: "kingsgrave-smoke",
      path: encPath,
      content: "broken file without frontmatter",
    })
    const badJson = JSON.parse(badVal.content[0].text!) as { valid: boolean }
    assert.equal(badJson.valid, false)

    // 3. Save invalid markdown -> blocked & disk untouched
    const original = readFileSync(join(root, encPath), "utf8")
    const badSave = await client.callTool("d20_file_save", {
      settingId: "realm-of-myr",
      planId: "kingsgrave-smoke",
      path: encPath,
      content: "broken file without frontmatter",
    })
    assert.equal(badSave.isError, true)
    assert.equal(readFileSync(join(root, encPath), "utf8"), original)

    // 4. Save valid edit -> returns changeId -> rollback restores exact original content
    const updated = original.replace("begins here.", "begins in the smoke of the first orc raid.")
    const okSave = await client.callTool("d20_file_save", {
      settingId: "realm-of-myr",
      planId: "kingsgrave-smoke",
      path: encPath,
      content: updated,
    })
    assert.ok(!okSave.isError, okSave.content[0]?.text)
    const saveJson = JSON.parse(okSave.content[0].text!) as { saved: boolean; changeId: string }
    assert.equal(saveJson.saved, true)
    assert.ok(saveJson.changeId.startsWith("change-"))
    assert.equal(readFileSync(join(root, encPath), "utf8"), updated)

    const rb = await client.callTool("d20_file_rollback", { changeId: saveJson.changeId })
    assert.ok(!rb.isError)
    assert.equal(readFileSync(join(root, encPath), "utf8"), original)

    // 5. Review notes round-trip
    const added = await client.callTool("d20_review_add_note", {
      settingId: "realm-of-myr",
      planId: "kingsgrave-smoke",
      targetType: "encounter",
      targetId: "kalev-gate",
      targetLabel: "Kalev Gate",
      sourcePath: encPath,
      text: "Add a non-combat approach through the stableyard.",
    })
    assert.ok(!added.isError)
    const noteId = (JSON.parse(added.content[0].text!) as { created: { id: string } }).created.id

    const notesBefore = JSON.parse((await client.callTool("d20_review_list_notes", { settingId: "realm-of-myr", planId: "kingsgrave-smoke" })).content[0].text!) as { returned: number }
    assert.equal(notesBefore.returned, 1)

    await client.callTool("d20_review_resolve_note", { settingId: "realm-of-myr", planId: "kingsgrave-smoke", noteId })
    const notesAfter = JSON.parse((await client.callTool("d20_review_list_notes", { settingId: "realm-of-myr", planId: "kingsgrave-smoke" })).content[0].text!) as { returned: number }
    assert.equal(notesAfter.returned, 0)
  } finally {
    client.close()
    rmSync(root, { recursive: true, force: true })
  }
}

async function main() {
  await testRealRepoServer()
  await testTempWorkspaceMutationsAndRollback()
  console.log("studio-mcp-check: ok")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
