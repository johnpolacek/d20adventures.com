#!/usr/bin/env bash
# Signs a macOS .app bundle (including nested Mach-O binaries) with Developer ID Application + hardened runtime,
# notarizes it with Apple, staples the notarization ticket, verifies Gatekeeper acceptance, and zips the result.
#
# Usage:
#   scripts/macos-sign-and-notarize.sh --check
#   scripts/macos-sign-and-notarize.sh <path-to-App.app> <output.zip>
#
# Environment:
#   APPLE_SIGNING_IDENTITY  Optional exact identity name/hash (defaults to first Developer ID Application in keychain).
#   APPLE_KEYCHAIN_PATH     Optional keychain file (used in CI with a temporary keychain).
#   APPLE_NOTARY_PROFILE    Keychain profile from `xcrun notarytool store-credentials` (default: d20-notary).
#   APPLE_API_KEY_PATH      Alternative to keychain profile (CI): path to App Store Connect .p8 key.
#   APPLE_API_KEY_ID        Required with APPLE_API_KEY_PATH.
#   APPLE_API_ISSUER        Required with APPLE_API_KEY_PATH.
set -euo pipefail

CODESIGN_KEYCHAIN_ARGS=()
SECURITY_KEYCHAIN_ARGS=()
if [[ -n "${APPLE_KEYCHAIN_PATH:-}" ]]; then
  CODESIGN_KEYCHAIN_ARGS=(--keychain "$APPLE_KEYCHAIN_PATH")
  SECURITY_KEYCHAIN_ARGS=("$APPLE_KEYCHAIN_PATH")
fi

resolve_identity() {
  if [[ -n "${APPLE_SIGNING_IDENTITY:-}" ]]; then
    printf '%s\n' "$APPLE_SIGNING_IDENTITY"
    return
  fi
  security find-identity -v -p codesigning ${SECURITY_KEYCHAIN_ARGS[@]+"${SECURITY_KEYCHAIN_ARGS[@]}"} \
    | awk -F'"' '/Developer ID Application:/ && !found { print $2; found=1 }'
}

build_notary_auth() {
  if [[ -n "${APPLE_API_KEY_PATH:-}" || -n "${APPLE_API_KEY_ID:-}" || -n "${APPLE_API_ISSUER:-}" ]]; then
    if [[ -z "${APPLE_API_KEY_PATH:-}" || -z "${APPLE_API_KEY_ID:-}" || -z "${APPLE_API_ISSUER:-}" ]]; then
      echo "APPLE_API_KEY_PATH, APPLE_API_KEY_ID, and APPLE_API_ISSUER must all be set together." >&2
      exit 1
    fi
    if [[ ! -f "$APPLE_API_KEY_PATH" ]]; then
      echo "Apple API key file not found: $APPLE_API_KEY_PATH" >&2
      exit 1
    fi
    NOTARY_AUTH=(--key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER")
  else
    NOTARY_AUTH=(--keychain-profile "${APPLE_NOTARY_PROFILE:-d20-notary}")
    if [[ -n "${APPLE_KEYCHAIN_PATH:-}" ]]; then
      NOTARY_AUTH+=(--keychain "$APPLE_KEYCHAIN_PATH")
    fi
  fi
}

IDENTITY=$(resolve_identity)
if [[ -z "$IDENTITY" ]]; then
  echo "No valid 'Developer ID Application' signing identity found in keychain." >&2
  echo "Install your Developer ID Application certificate or set APPLE_SIGNING_IDENTITY." >&2
  exit 1
fi

build_notary_auth

if [[ "${1:-}" == "--check" ]]; then
  echo "Signing identity ready: $IDENTITY"
  exit 0
fi

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <path-to-App.app> <output.zip>" >&2
  exit 1
fi

APP="$1"
ZIP="$2"

if [[ ! -d "$APP/Contents" ]]; then
  echo "App bundle not found: $APP" >&2
  exit 1
fi

echo "Signing with: $IDENTITY"

# Sign nested Mach-O binaries (such as bundled onnxruntime-node .node and .dylib files) inside-out before signing the
# .app bundle. Apple notarization rejects any unsigned Mach-O binary or one missing a secure timestamp / hardened runtime.
NESTED_BINS=()
while IFS= read -r -d '' file; do
  if file -b "$file" | grep -q "Mach-O"; then
    NESTED_BINS+=("$file")
  fi
done < <(find "$APP/Contents" -type f \( -name '*.dylib' -o -name '*.so' -o -name '*.node' -o -perm +111 \) -print0)

if [[ ${#NESTED_BINS[@]} -gt 0 ]]; then
  # Sort deepest paths first so inner libraries are signed before anything that loads them.
  while IFS= read -r bin; do
    [[ -n "$bin" ]] || continue
    echo "  codesign nested: ${bin#"$APP"/}"
    codesign --force --timestamp --options runtime --sign "$IDENTITY" ${CODESIGN_KEYCHAIN_ARGS[@]+"${CODESIGN_KEYCHAIN_ARGS[@]}"} "$bin"
  done < <(printf '%s\n' "${NESTED_BINS[@]}" | awk '{ print length($0) "\t" $0 }' | sort -rn | cut -f2-)
fi

# The hardened runtime refuses the microphone, for speaking a move, unless the app is signed with leave to use it.
ENTITLEMENTS="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/apps/desktop/src-tauri/entitlements.plist"
echo "  codesign bundle: $APP"
codesign --force --timestamp --options runtime --entitlements "$ENTITLEMENTS" --sign "$IDENTITY" ${CODESIGN_KEYCHAIN_ARGS[@]+"${CODESIGN_KEYCHAIN_ARGS[@]}"} "$APP"

echo "Verifying code signature..."
codesign --verify --deep --strict --verbose=2 "$APP"

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT
SUBMIT_ZIP="$TMP_DIR/notarize-submit.zip"

echo "Archiving for notarization..."
ditto -c -k --keepParent "$APP" "$SUBMIT_ZIP"

echo "Submitting to Apple notarization service (waiting for result)..."
SUBMIT_OUT="$TMP_DIR/notary-submit.json"
if ! xcrun notarytool submit "$SUBMIT_ZIP" "${NOTARY_AUTH[@]}" --wait --output-format json >"$SUBMIT_OUT"; then
  cat "$SUBMIT_OUT" >&2 || true
  exit 1
fi

STATUS=$(node -e 'const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(d.status || "");' "$SUBMIT_OUT")
SUB_ID=$(node -e 'const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(d.id || "");' "$SUBMIT_OUT")

if [[ "$STATUS" != "Accepted" ]]; then
  echo "Apple notarization failed (status=${STATUS:-unknown}, id=${SUB_ID:-none})." >&2
  cat "$SUBMIT_OUT" >&2
  if [[ -n "$SUB_ID" ]]; then
    echo "Fetching notarization log..." >&2
    xcrun notarytool log "$SUB_ID" "${NOTARY_AUTH[@]}" >&2 || true
  fi
  exit 1
fi
echo "Notarization accepted (id=$SUB_ID)."

echo "Stapling notarization ticket..."
xcrun stapler staple "$APP"
xcrun stapler validate "$APP"

echo "Checking Gatekeeper assessment..."
spctl --assess --type execute --verbose=4 "$APP"

# Re-zip after stapling so the distributed archive contains the stapled notarization ticket.
mkdir -p "$(dirname "$ZIP")"
rm -f "$ZIP"
ditto -c -k --keepParent "$APP" "$ZIP"
echo "Signed, notarized, and packaged: $ZIP"
