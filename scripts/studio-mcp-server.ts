#!/usr/bin/env tsx
/**
 * Local zero-dependency MCP (Model Context Protocol) stdio server for the D20 Adventures Studio.
 *
 * Implements JSON-RPC 2.0 over newline-delimited stdin/stdout (`initialize`, `notifications/initialized`,
 * `ping`, `tools/list`, `tools/call`) — inspired by rpgcobo-tool's lightweight stdio MCP architecture,
 * backed directly by `lib/wiki-adventures/mcp-tools.ts`.
 *
 * Usage:
 *   pnpm studio:mcp
 *   tsx scripts/studio-mcp-server.ts --root /path/to/repo
 */
import * as readline from "node:readline"
import { createStudioMcpTools } from "@/lib/wiki-adventures/mcp-tools"

const SERVER_INFO = {
  name: "d20-adventure-studio",
  title: "D20 Adventures Studio MCP Server",
  version: "0.1.0",
}

const PROTOCOL_VERSION = "2025-06-18"

type JsonRpcRequest = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

function parseRootArg(argv: string[]): string {
  const idx = argv.indexOf("--root")
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1]
  return process.env.D20_STUDIO_ROOT || process.cwd()
}

function send(payload: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(payload)}\n`)
}

function main() {
  const rootDir = parseRootArg(process.argv.slice(2))
  const tools = createStudioMcpTools(rootDir)
  const toolByName = new Map(tools.map((t) => [t.name, t]))

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

  rl.on("line", (rawLine) => {
    const line = rawLine.trim()
    if (!line) return

    let req: JsonRpcRequest
    try {
      req = JSON.parse(line) as JsonRpcRequest
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })
      return
    }

    const hasId = req.id !== undefined && req.id !== null
    const method = req.method

    try {
      if (method === "initialize") {
        const clientVersion =
          typeof req.params?.protocolVersion === "string" ? req.params.protocolVersion : PROTOCOL_VERSION
        if (hasId) {
          send({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              protocolVersion: clientVersion,
              capabilities: { tools: {} },
              serverInfo: SERVER_INFO,
              instructions:
                "Use d20_adventure_* to inspect flow graphs, encounters, locations, cast, and audits; d20_review_* to read and resolve pinned Studio notes; d20_srd_search and d20_asset_* for exact SRD IDs and visual previews; and d20_file_validate/save/rollback for schema-safe edits.",
            },
          })
        }
        return
      }

      if (method === "notifications/initialized" || method === "notifications/cancelled") {
        return
      }

      if (method === "ping") {
        if (hasId) send({ jsonrpc: "2.0", id: req.id, result: {} })
        return
      }

      if (method === "tools/list") {
        if (hasId) {
          send({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              tools: tools.map((t) => ({
                name: t.name,
                description: t.description,
                inputSchema: t.inputSchema,
              })),
            },
          })
        }
        return
      }

      if (method === "tools/call") {
        const toolName = typeof req.params?.name === "string" ? req.params.name : ""
        const toolArgs =
          req.params?.arguments && typeof req.params.arguments === "object"
            ? (req.params.arguments as Record<string, unknown>)
            : {}
        const tool = toolByName.get(toolName)
        if (!tool) {
          if (hasId) {
            send({
              jsonrpc: "2.0",
              id: req.id,
              error: { code: -32602, message: `Unknown tool: ${toolName}` },
            })
          }
          return
        }

        const result = tool.handler(toolArgs)
        if (hasId) {
          send({ jsonrpc: "2.0", id: req.id, result })
        }
        return
      }

      if (hasId) {
        send({
          jsonrpc: "2.0",
          id: req.id,
          error: { code: -32601, message: `Method not found: ${String(method)}` },
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (hasId) {
        send({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            content: [{ type: "text", text: message }],
            isError: true,
          },
        })
      }
    }
  })
}

main()
