#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
OUTPUT_DIR="${1:-${PROJECT_DIR}/dist}"
APP_NAME="Leetim Meeting Companion.app"
APP_DIR="${OUTPUT_DIR}/${APP_NAME}"

cd "${PROJECT_DIR}"
swift build -c release
BIN_DIR="$(swift build -c release --show-bin-path)"

mkdir -p "${APP_DIR}/Contents/MacOS" "${APP_DIR}/Contents/Resources"
ditto "${BIN_DIR}/LeetimMeetingCompanion" "${APP_DIR}/Contents/MacOS/LeetimMeetingCompanion"
ditto "${PROJECT_DIR}/Packaging/Info.plist" "${APP_DIR}/Contents/Info.plist"
chmod 755 "${APP_DIR}/Contents/MacOS/LeetimMeetingCompanion"

SIGNING_IDENTITY="${LEETIM_CODESIGN_IDENTITY:-}"
if [[ -z "${SIGNING_IDENTITY}" ]]; then
  SIGNING_IDENTITY="$(security find-identity -v -p codesigning | awk '/"Leetim Local Development"/ {print $2; exit}')"
fi
if [[ -z "${SIGNING_IDENTITY}" ]]; then
  SIGNING_IDENTITY="$(security find-certificate -c 'Leetim Local Development' -Z -a 2>/dev/null | awk '/SHA-1 hash:/ {print $3; exit}')"
fi
if [[ -z "${SIGNING_IDENTITY}" ]]; then
  SIGNING_IDENTITY="-"
  echo "Warning: using an ad-hoc signature. Run Scripts/create-local-signing-identity.sh to preserve macOS permissions across updates."
fi

codesign --force --deep --sign "${SIGNING_IDENTITY}" --timestamp=none \
  --entitlements "${PROJECT_DIR}/Packaging/LeetimMeetingCompanion.entitlements" \
  "${APP_DIR}"

codesign --verify --deep --strict --verbose=2 "${APP_DIR}"
plutil -lint "${APP_DIR}/Contents/Info.plist"

echo "Packaged ${APP_DIR}"
