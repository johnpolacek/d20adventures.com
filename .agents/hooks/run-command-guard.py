#!/usr/bin/env python3
"""Antigravity PreToolUse hook for run_command.

Prevents the highest-frequency tool waste observed in session transcripts:
1. Denies unexcluded recursive grep on repo root, apps/, or packages/ (crawls src-tauri/target and node_modules).
2. Denies silent error masking (rg/grep/ls with 2>/dev/null + || true or | head/tail; piped curl -s without -S).
3. Prepends `set -o pipefail;` when checks, builds, curl, ps, or script runners pipe into filters or shells.
4. Exports `NPM_CONFIG_USERCONFIG=/dev/null` for sandboxed pnpm commands to prevent ~/.npmrc EPERM noise.
"""
import json
import re
import sys

try:
    payload = json.load(sys.stdin)
except Exception:
    print(json.dumps({"decision": "allow"}))
    sys.exit(0)

tool_call = payload.get("toolCall") or {}
if tool_call.get("name") != "run_command":
    print(json.dumps({"decision": "allow"}))
    sys.exit(0)

args = tool_call.get("args") or {}
cmd = args.get("CommandLine") or ""
bypass = bool(args.get("BypassSandbox", False))

if not isinstance(cmd, str) or not cmd.strip():
    print(json.dumps({"decision": "allow"}))
    sys.exit(0)


def deny(reason: str) -> None:
    print(json.dumps({"decision": "deny", "reason": reason}))
    sys.exit(0)


segments = re.split(r"&&|\|\||;|\n", cmd)

# 1. Block unexcluded recursive grep on heavy directories
REC_GREP = re.compile(
    r"^\s*(?:[A-Z_][A-Z0-9_]*=\S+\s+)*grep\b(?=[^|]*(?:\s-[a-zA-Z]*[rR][a-zA-Z]*\b|\s--recursive\b))"
)
HEAVY_TARGET = re.compile(r"(?:^|\s)(?:\./?|\.\./?|apps(?:/desktop)?/?|packages/?)(?:\s|$)")

for seg in segments:
    first_pipe = seg.split("|")[0]
    if REC_GREP.search(first_pipe) and "--exclude-dir" not in first_pipe:
        if HEAVY_TARGET.search(first_pipe):
            deny(
                "Recursive grep without --exclude-dir crawls node_modules and src-tauri/target and hangs. "
                "Use rg or git grep instead, or pass --exclude-dir."
            )

# 2. Block silent error masking on search/listing commands and piped curl -s
MASKED_SEARCH = re.compile(r"^\s*(?:[A-Z_][A-Z0-9_]*=\S+\s+)*(?:rg|grep|ls)\b")
for raw_seg in re.split(r"&&|;|\n", cmd):
    if "2>/dev/null" in raw_seg and MASKED_SEARCH.search(raw_seg):
        if re.search(r"\|\|\s*(?:true|:)\b", raw_seg) or re.search(r"\|\s*(?:head|tail)\b", raw_seg):
            deny(
                "Do not combine 2>/dev/null with || true or | head/| tail on rg, grep, or ls. "
                "It silently hides missing binaries and sandbox EPERM errors as empty exit 0."
            )

CURL_SILENT_NO_S = re.compile(
    r"^\s*(?:[A-Z_][A-Z0-9_]*=\S+\s+)*curl\b(?=[^|]*\s-[a-zA-Z]*s)(?![^|]*(?:\s-[a-zA-Z]*S|--show-error\b))"
)
for seg in segments:
    parts = seg.split("|")
    if len(parts) > 1 and CURL_SILENT_NO_S.search(parts[0]):
        if re.match(r"^\s*(?:head|tail|sh|bash|zsh|jq|grep|awk|sed)\b", parts[1]):
            deny(
                "Use curl -sS (not -s alone) when piping curl output so DNS, TLS, and sandbox errors are not silently hidden."
            )

# 3. Auto-inject `set -o pipefail` and sandboxed `NPM_CONFIG_USERCONFIG=/dev/null`
new_cmd = cmd
prefixes = []

if (
    not bypass
    and "NPM_CONFIG_USERCONFIG" not in new_cmd
    and re.search(r"(?:^|[;&\n|]\s*|(?:&&|\|\|)\s*)pnpm\b", new_cmd)
):
    prefixes.append("export NPM_CONFIG_USERCONFIG=/dev/null")

if "pipefail" not in new_cmd and "PIPESTATUS" not in new_cmd:
    PREFIX = r"^(?:\w+=\S*\s+)*(?:time\s+|timeout\s+\d+\S*\s+|caffeinate\s+(?:-\w+\s+)*)*"
    CHECK_ANY_FILTER = re.compile(
        PREFIX
        + r"""(?:
            (?:pnpm|npm|yarn|bun)\b.*\b(?:test|check|typecheck|build|lint|tsc|vitest|playwright|verify)[\w:-]*\b
          | (?:npx|pnpm\s+exec|bunx)\s+(?:tsc|vitest|playwright|jest|eslint|next\s+build)\b
          | tsc\b | vitest\b | jest\b | pytest\b | node\s+--test\b
          | cargo\s+(?:test|build|check|clippy)\b | swift\s+(?:test|build)\b | xcodebuild\b
          | curl\b | ps\b
        )""",
        re.X,
    )
    ANY_FILTER = re.compile(r"^\s*(?:tail|head|grep|egrep|rg|cut|sed|awk|sh|bash|zsh)\b")

    RUNNER_EOF_FILTER = re.compile(
        PREFIX + r"(?:node|npx|tsx|python3?|agy|pch|pnpm|npm|git\s+(?:push|pull|fetch|clone|commit|add))\b"
    )
    EOF_FILTER = re.compile(r"^\s*(?:tail|grep|egrep|rg|cut|sed|awk|sh|bash|zsh)\b")

    need_pipefail = False
    for seg in re.split(r"&&|;|\n|\|\||\(|\)", new_cmd):
        parts = seg.split("|")
        if len(parts) > 1:
            left = parts[0].strip()
            right = parts[1]
            if (CHECK_ANY_FILTER.search(left) and ANY_FILTER.match(right)) or (
                RUNNER_EOF_FILTER.search(left) and EOF_FILTER.match(right)
            ):
                need_pipefail = True
                break
    if need_pipefail:
        prefixes.append("set -o pipefail")

if prefixes:
    sep = "\n" if new_cmd.lstrip().startswith("#") else "; "
    new_cmd = "; ".join(prefixes) + sep + new_cmd
    print(json.dumps({"decision": "allow", "overwrite": {"CommandLine": new_cmd}}))
else:
    print(json.dumps({"decision": "allow"}))
