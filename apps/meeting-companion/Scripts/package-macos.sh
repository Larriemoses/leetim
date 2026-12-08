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

codesign --force --deep --sign - \
  --entitlements "${PROJECT_DIR}/Packaging/LeetimMeetingCompanion.entitlements" \
  "${APP_DIR}"

codesign --verify --deep --strict --verbose=2 "${APP_DIR}"
plutil -lint "${APP_DIR}/Contents/Info.plist"

echo "Packaged ${APP_DIR}"
