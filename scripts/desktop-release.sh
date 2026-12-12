#!/bin/sh
# Builds the desktop app and publishes it as a GitHub release that public/install.sh downloads.
# Usage: pnpm desktop:release [patch | minor | major | 1.2.3] [--dirty]
#
# Raises the version (patch when none is given), commits it and pushes main, since the Intel Mac, Windows and Linux
# builds check the release's commit out from GitHub. A version already raised but not yet released is used as it is, so
# a release that failed can simply be run again.
set -eu

cd "$(dirname "$0")/.."
BUMP=""
DIRTY=0
for arg in "$@"; do
  case "$arg" in
    --dirty) DIRTY=1 ;;
    -*) echo "Unknown flag: $arg" >&2; exit 1 ;;
    *) BUMP="$arg" ;;
  esac
done

if [ "$(git branch --show-current)" != main ]; then
  echo "Releases are made from main." >&2
  exit 1
fi
# The build here reads the working folder, so edits in progress would ship in the Apple Silicon app alone.
CHANGED=$(git status --porcelain -- apps/desktop packages content lib public scripts)
if [ -n "$CHANGED" ] && [ "$DIRTY" -eq 0 ]; then
  echo "These uncommitted changes would go into the app:" >&2
  echo "$CHANGED" >&2
  echo "Commit or stash them, or run again with --dirty to ship them." >&2
  exit 1
fi
git fetch -q origin main
if ! git merge-base --is-ancestor origin/main HEAD; then
  echo "main is behind GitHub. Run git pull --rebase --autostash first." >&2
  exit 1
fi

VERSION_FILES="apps/desktop/package.json apps/desktop/src-tauri/tauri.conf.json apps/desktop/src-tauri/Cargo.toml apps/desktop/src-tauri/Cargo.lock"
if [ "$DIRTY" -eq 1 ] && [ -n "$(git status --porcelain -- $VERSION_FILES)" ]; then
  echo "Commit the changes to the files that hold the version first: $VERSION_FILES" >&2
  exit 1
fi
VERSION=$(node -p 'require("./apps/desktop/src-tauri/tauri.conf.json").version')
RELEASED=$(git ls-remote --tags origin "refs/tags/desktop-v$VERSION")
if [ -n "$RELEASED" ] || [ -n "$BUMP" ]; then
  VERSION=$(node scripts/desktop-version.mjs "${BUMP:-patch}")
  if [ -n "$(git ls-remote --tags origin "refs/tags/desktop-v$VERSION")" ]; then
    git checkout -q -- $VERSION_FILES
    echo "desktop-v$VERSION already exists." >&2
    exit 1
  fi
  # Nothing to commit when the version asked for is the one already raised.
  if ! git diff --quiet -- $VERSION_FILES; then
    git commit -q -m "Desktop $VERSION" -- $VERSION_FILES
  fi
fi
TAG="desktop-v$VERSION"
COMMIT=$(git rev-parse HEAD)
APP="apps/desktop/src-tauri/target/release/bundle/macos/D20 Adventures.app"
ZIP="apps/desktop/src-tauri/target/release/bundle/D20-Adventures-macos-arm64.zip"

echo "Releasing $TAG. Pushing to main:"
git log --oneline origin/main..HEAD
git push -q origin "$COMMIT:refs/heads/main"

pnpm desktop:build
# Apple Silicon refuses to run code with no signature at all, so make sure the free ad-hoc one is there.
codesign --force --deep --sign - "$APP"
rm -f "$ZIP"
ditto -c -k --keepParent "$APP" "$ZIP"

gh release create "$TAG" "$ZIP" --target "$COMMIT" --title "D20 Adventures $VERSION" --notes "Mac or Linux: curl -fsSL https://d20adventures.com/install.sh | sh
Windows: irm https://d20adventures.com/install.ps1 | iex" --latest

# The Intel Mac, Windows and Linux builds run on GitHub and join this release when done.
gh workflow run desktop-builds.yml -f tag="$TAG" || echo "Could not start the other builds. Run: gh workflow run desktop-builds.yml -f tag=$TAG" >&2
# The release is on GitHub now, so nothing of it is kept here: the app, its zip, the Rust release cache and the
# web build, about 3.5 GB. The next release compiles from scratch. Development builds in target/debug stay.
rm -rf apps/desktop/src-tauri/target/release apps/desktop/dist
echo "Released $TAG for Apple Silicon. The other builds join it in about 20 minutes: gh run list -w desktop-builds.yml"
