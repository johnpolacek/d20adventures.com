import { execSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import ts from "typescript"

// Guards Vercel Fluid Active CPU and function limits in CI (AGENTS.md).
// Prevents the failure modes that caused our Hobby pause:
//   1. Server-side polling or SSE loops (`setInterval`, `text/event-stream`) in Next.js Route Handlers
//      — live browser updates belong in Convex reactive subscriptions (`convex/watch.ts` + `useWatch`).
//   2. Unreviewed long `maxDuration` (> 60s) or unbounded `sharp` image routes without CDN `s-maxage` + fetch timeouts.
//   3. Widening Clerk's `proxy.ts` middleware matcher onto public pages (like `/settings/:path*`, `/updates`, `/og`).

const require = createRequire(import.meta.url)
const { pathToRegexp } = require("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (path: string) => RegExp
}

const LONG_DURATION_ALLOWLIST: Record<string, { max: number; why: string }> = {
  "app/api/adventure/turn-audio/[turnId]/route.ts": {
    max: 300,
    why: "incremental TTS narration synthesis for a turn",
  },
}

const IMAGE_TRANSFORM_MODULES = new Set(["sharp", "@/asset-library/og-card"])

const PUBLIC_PATHS_MUST_NOT_MATCH = [
  "/",
  "/about",
  "/api/desktop/host/store",
  "/api/desktop/host/j57abc123/jobs",
  "/assets",
  "/hosting",
  "/licenses",
  "/og/assets",
  "/privacy",
  "/settings/realm-of-myr",
  "/settings/realm-of-myr/assets",
  "/settings/realm-of-myr/lands",
  "/settings/realm-of-myr/lands/kordavos",
  "/settings/realm-of-myr/play",
  "/settings/realm-of-myr/the-midnight-summons",
  "/terms",
  "/updates",
  "/updates/some-post",
  "/vision",
]

const AUTH_PATHS_MUST_MATCH = [
  "/account",
  "/account/profile",
  "/admin",
  "/admin/sponsors",
  "/api/adventure/watch/j57abc123",
  "/api/desktop/devices",
  "/api/desktop/link/approve",
  "/api/user/active-adventure",
  "/mailing-list",
  "/play/j57abc123",
  "/player/john",
  "/playtest",
  "/settings/realm-of-myr/edit",
  "/settings/realm-of-myr/the-midnight-summons/character-select",
  "/settings/realm-of-myr/the-midnight-summons/character-create",
  "/settings/realm-of-myr/the-midnight-summons/practice",
  "/settings/realm-of-myr/the-midnight-summons/j57abc123",
  "/settings/realm-of-myr/the-midnight-summons/j57abc123/1",
  "/settings/realm-of-myr/lands-of-myr/j57abc123",
  "/sign-in",
  "/sponsors",
]

const faults: string[] = []

function checkRouteHandlers() {
  const files = execSync("git ls-files --cached --others --exclude-standard 'app/**/route.ts'")
    .toString()
    .trim()
    .split("\n")
    .filter((file) => Boolean(file) && existsSync(file))

  for (const file of files) {
    const text = readFileSync(file, "utf8")
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)

    let hasSetInterval = false
    let hasEventStream = false
    let hasFetch = false
    let hasAbortTimeout = false
    let hasImageTransform = false
    let maxDuration: number | null = null

    const walk = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        if (IMAGE_TRANSFORM_MODULES.has(node.moduleSpecifier.text)) hasImageTransform = true
      }

      if (ts.isCallExpression(node)) {
        if (ts.isIdentifier(node.expression)) {
          if (node.expression.text === "setInterval") hasSetInterval = true
          if (node.expression.text === "fetch") hasFetch = true
        } else if (
          ts.isPropertyAccessExpression(node.expression) &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === "AbortSignal" &&
          node.expression.name.text === "timeout"
        ) {
          hasAbortTimeout = true
        }
      }

      if (ts.isStringLiteralLike(node) && node.text.toLowerCase().includes("text/event-stream")) {
        hasEventStream = true
      }

      if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.name.text === "maxDuration" && decl.initializer && ts.isNumericLiteral(decl.initializer)) {
            maxDuration = Number(decl.initializer.text)
          }
        }
      }

      ts.forEachChild(node, walk)
    }

    walk(source)

    if (hasSetInterval) {
      faults.push(`${file}: calls setInterval() inside a Next.js Route Handler (use Convex reactive queries in convex/watch.ts instead)`)
    }
    if (hasEventStream) {
      faults.push(`${file}: returns text/event-stream from a Next.js Route Handler (use Convex reactive queries in convex/watch.ts instead)`)
    }
    if (maxDuration !== null && maxDuration > 60) {
      const allowed = LONG_DURATION_ALLOWLIST[file]
      if (!allowed || maxDuration > allowed.max) {
        faults.push(`${file}: maxDuration=${maxDuration}s exceeds 60s cap (allowlist in scripts/vercel-guard.ts with a reason if genuinely required)`)
      }
    }
    if (hasImageTransform) {
      if (maxDuration === null || maxDuration > 30) {
        faults.push(`${file}: image-transform route must export maxDuration <= 30`)
      }
      if (!text.includes("s-maxage=")) {
        faults.push(`${file}: image-transform route must set a CDN Cache-Control header with s-maxage=`)
      }
      if (hasFetch && !hasAbortTimeout) {
        faults.push(`${file}: image-transform route calls fetch() without AbortSignal.timeout(...)`)
      }
    }
  }
}

function checkProxyMatcher() {
  const file = "proxy.ts"
  const text = readFileSync(file, "utf8")
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const matchers: string[] = []

  const walk = (node: ts.Node) => {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "matcher" &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      for (const el of node.initializer.elements) {
        if (ts.isStringLiteralLike(el)) matchers.push(el.text)
      }
    }
    ts.forEachChild(node, walk)
  }
  walk(source)

  if (matchers.length === 0) {
    faults.push(`${file}: could not read config.matcher string array`)
    return
  }

  for (const m of matchers) {
    if (m === "/(.*)" || m === "/:path*" || m === "/settings/:path*") {
      faults.push(`${file}: overly broad middleware matcher ${JSON.stringify(m)} runs Clerk on public/static pages`)
    }
  }

  const regexes = matchers.map((m) => pathToRegexp(m))
  const matches = (pathname: string) => regexes.some((re) => re.test(pathname))

  for (const pathname of PUBLIC_PATHS_MUST_NOT_MATCH) {
    if (matches(pathname)) {
      faults.push(`${file}: public route ${pathname} unexpectedly matches Clerk middleware`)
    }
  }
  for (const pathname of AUTH_PATHS_MUST_MATCH) {
    if (!matches(pathname)) {
      faults.push(`${file}: auth-reading route ${pathname} no longer matches Clerk middleware`)
    }
  }
}

checkRouteHandlers()
checkProxyMatcher()

if (faults.length > 0) {
  console.error(`vercel-guard: ${faults.length} issue(s) found:\n  - ${faults.join("\n  - ")}`)
  process.exit(1)
}
console.log("vercel-guard: ok")
