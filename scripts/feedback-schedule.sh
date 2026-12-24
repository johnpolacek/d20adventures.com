#!/bin/bash
# Assesses new player feedback each morning at 8:15 with the same command as pnpm feedback assess. It fixes nothing.
#   sh scripts/feedback-schedule.sh        # turn it on
#   sh scripts/feedback-schedule.sh off    # turn it off
set -eu
cd "$(dirname "$0")/.."
label=com.johnpolacek.d20-feedback
domain="gui/$(id -u)"
plist="$HOME/Library/LaunchAgents/$label.plist"
if launchctl print "$domain/$label" >/dev/null 2>&1; then launchctl bootout "$domain/$label"; fi
if [ "${1:-}" = off ]; then rm -f "$plist"; echo "Daily feedback is off."; exit 0; fi

# fnm's shell path goes away with the shell, so the job uses its default alias.
node_bin="$HOME/.local/share/fnm/aliases/default/bin/node"
if [ ! -x "$node_bin" ]; then node_bin=$(command -v node); fi
job_path="$(dirname "$node_bin"):$(dirname "$(command -v claude)"):/usr/bin:/bin:/usr/sbin:/sbin:/Applications/cmux.app/Contents/Resources/bin"
umask 077
mkdir -p "$HOME/Library/LaunchAgents" content/queue/feedback
"$node_bin" - "$label" "$node_bin" "$job_path" <<'NODE' | plutil -convert xml1 -o "$plist" -
const [Label, node, PATH] = process.argv.slice(2)
const base = process.cwd()
const log = base + "/content/queue/feedback/daily.log"
console.log(JSON.stringify({
  Label,
  WorkingDirectory: base,
  ProgramArguments: [node, "--env-file-if-exists=.env", "--env-file-if-exists=.env.local", "--import", "tsx", "scripts/feedback.ts", "assess", "--scheduled"],
  EnvironmentVariables: { PATH },
  StartCalendarInterval: { Hour: 8, Minute: 15 },
  StandardOutPath: log,
  StandardErrorPath: log
}))
NODE
plutil -lint "$plist"
launchctl bootstrap "$domain" "$plist"
echo "Daily feedback runs at 8:15. Its log is content/queue/feedback/daily.log."
