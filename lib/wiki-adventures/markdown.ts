import { parse as parseYaml } from "yaml"
import type { ParsedMarkdownFile, RuntimeLink, SourceFile } from "./types"

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n?/
const WIKI_LINK_RE = /\[\[([a-zA-Z]+):([a-zA-Z0-9_-]+)(?:\|([^\]]+))?\]\]/g

export function parseMarkdownFile(file: SourceFile): ParsedMarkdownFile {
  const match = file.content.match(FRONTMATTER_RE)
  if (!match) {
    return {
      ...file,
      frontmatter: {},
      body: file.content,
      sections: extractMarkdownSections(file.content),
      typedLinks: extractTypedLinks(file.content),
    }
  }

  const frontmatterText = match[1]
  const body = file.content.slice(match[0].length)
  return {
    ...file,
    frontmatter: parseFrontmatterYaml(frontmatterText),
    body,
    sections: extractMarkdownSections(body),
    typedLinks: extractTypedLinks(body),
  }
}

function parseFrontmatterYaml(input: string): Record<string, unknown> {
  try {
    const parsed = parseYaml(input)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // Fall back to the legacy line parser if an older file contains an unquoted colon scalar.
  }
  return parseSimpleYaml(input)
}

export function extractTypedLinks(markdown: string): RuntimeLink[] {
  const links: RuntimeLink[] = []
  for (const match of markdown.matchAll(WIKI_LINK_RE)) {
    links.push({
      type: match[1],
      id: match[2],
      label: match[3],
    })
  }
  return links
}

export function extractMarkdownSections(markdown: string): Record<string, string> {
  const sections: Record<string, string> = {}
  const lines = markdown.split(/\r?\n/)
  let current = "body"
  let buffer: string[] = []

  const flush = () => {
    const text = buffer.join("\n").trim()
    if (text) sections[current] = text
    buffer = []
  }

  for (const line of lines) {
    const heading = line.match(/^##\s+(.+?)\s*$/)
    if (heading) {
      flush()
      current = normalizeSectionName(heading[1])
      continue
    }
    buffer.push(line)
  }
  flush()
  return sections
}

function normalizeSectionName(value: string): string {
  const [first, ...rest] = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
  if (!first) return "body"
  return `${first.toLowerCase()}${rest.map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`).join("")}`
}

function parseSimpleYaml(input: string): Record<string, unknown> {
  const root: Record<string, unknown> = {}
  const lines = input.split(/\r?\n/)
  let currentArrayKey: string | null = null
  let currentObjectKey: string | null = null
  let currentArrayObject: Record<string, unknown> | null = null
  let currentNestedArray: unknown[] | null = null
  let currentNestedIndent = 0

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue
    if (currentNestedArray) {
      const nestedItem = rawLine.match(/^(\s+)-\s+(.+)$/)
      if (nestedItem && nestedItem[1].length > currentNestedIndent) {
        currentNestedArray.push(parseScalar(nestedItem[2]))
        continue
      }
      currentNestedArray = null
    }
    const arrayObjectStart = rawLine.match(/^\s*-\s+([a-zA-Z0-9_-]+):\s*(.*)$/)
    if (arrayObjectStart && currentArrayKey) {
      const existing = root[currentArrayKey]
      if (Array.isArray(existing)) {
        currentArrayObject = { [arrayObjectStart[1]]: parseScalar(arrayObjectStart[2]) }
        existing.push(currentArrayObject)
      }
      continue
    }

    const arrayItem = rawLine.match(/^\s*-\s+(.+)$/)
    if (arrayItem && currentArrayKey) {
      const existing = root[currentArrayKey]
      if (Array.isArray(existing)) existing.push(parseScalar(arrayItem[1]))
      currentArrayObject = null
      continue
    }

    const nested = rawLine.match(/^(\s{2,})([a-zA-Z0-9_-]+):\s*(.*)$/)
    if (nested && currentArrayObject) {
      if (nested[3] === "") {
        currentNestedArray = []
        currentNestedIndent = nested[1].length
        currentArrayObject[nested[2]] = currentNestedArray
      } else {
        currentArrayObject[nested[2]] = parseScalar(nested[3])
      }
      continue
    }
    if (nested && currentObjectKey) {
      const objectValue = root[currentObjectKey]
      if (objectValue && typeof objectValue === "object" && !Array.isArray(objectValue)) {
        ;(objectValue as Record<string, unknown>)[nested[2]] = parseScalar(nested[3])
      }
      continue
    }

    const keyValue = rawLine.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/)
    if (!keyValue) continue
    const [, key, value] = keyValue
    currentArrayKey = null
    currentObjectKey = null
    currentArrayObject = null
    currentNestedArray = null
    if (value === "") {
      const nextNonEmpty = lines.slice(lines.indexOf(rawLine) + 1).find((line) => line.trim())
      if (nextNonEmpty?.trim().startsWith("- ")) {
        root[key] = []
        currentArrayKey = key
      } else {
        root[key] = {}
        currentObjectKey = key
      }
    } else {
      root[key] = parseScalar(value)
    }
  }
  return root
}

function parseScalar(raw: string): unknown {
  const value = raw.trim()
  if (value === "true") return true
  if (value === "false") return false
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value)
  if (value.startsWith("[") && value.endsWith("]")) {
    return value
      .slice(1, -1)
      .split(",")
      .map((entry) => parseScalar(entry))
  }
  return value.replace(/^["']|["']$/g, "")
}
