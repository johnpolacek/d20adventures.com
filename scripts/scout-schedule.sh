#!/bin/bash
# Register the same entry point as pnpm scout, without a login shell or API keys.
set -eu
cd "$(dirname "$0")/.."
label=com.johnpolacek.d20-scout
domain="gui/$(id -u)"
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$HOME/Library/LaunchAgents" content/queue/scout
node_bin=$(command -v node)
grok_bin=$(command -v grok)
notify_bin=$(command -v cmux || true)
job_path="$(dirname "$node_bin"):$(dirname "$grok_bin"):/usr/bin:/bin:/usr/sbin:/sbin"
if [ -n "$notify_bin" ]; then job_path="$job_path:$(dirname "$notify_bin")"; fi
umask 077
node - "$label" "$node_bin" "$job_path" <<'NODE' | plutil -convert xml1 -o "$plist" -
const [Label, node, PATH] = process.argv.slice(2)
const base = process.cwd()
console.log(JSON.stringify({
  Label,
  ProgramArguments: [node, base + "/scripts/scout.mjs", "--scheduled"],
  EnvironmentVariables: { PATH },
  StartCalendarInterval: { Hour: 8, Minute: 0 },
  StandardErrorPath: base + "/content/queue/scout/schedule.log"
}))
NODE
plutil -lint "$plist"
if launchctl print "$domain/$label" >/dev/null 2>&1; then
  launchctl bootout "$domain/$label"
fi
launchctl bootstrap "$domain" "$plist"
launchctl print "$domain/$label" | head -6
