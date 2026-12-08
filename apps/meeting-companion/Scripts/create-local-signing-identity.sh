#!/bin/zsh
set -euo pipefail

IDENTITY_NAME="Leetim Local Development"
KEYCHAIN="${HOME}/Library/Keychains/login.keychain-db"

if security find-identity -v -p codesigning | grep -q "${IDENTITY_NAME}"; then
  echo "${IDENTITY_NAME} already exists."
  exit 0
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -subj "/CN=${IDENTITY_NAME}/O=Leetim/OU=Local Development" \
  -addext "keyUsage=critical,digitalSignature" \
  -addext "extendedKeyUsage=codeSigning" \
  -keyout "${WORK_DIR}/leetim.key" \
  -out "${WORK_DIR}/leetim.crt"

openssl pkcs12 -export \
  -legacy \
  -inkey "${WORK_DIR}/leetim.key" \
  -in "${WORK_DIR}/leetim.crt" \
  -out "${WORK_DIR}/leetim.p12" \
  -passout pass:leetim-local

security import "${WORK_DIR}/leetim.p12" \
  -k "${KEYCHAIN}" \
  -P "leetim-local" \
  -T /usr/bin/codesign
security add-trusted-cert -d -r trustRoot -k "${KEYCHAIN}" "${WORK_DIR}/leetim.crt"

security find-identity -v -p codesigning
