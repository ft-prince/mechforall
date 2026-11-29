#!/bin/sh
# Stable local code signing for development, so macOS keeps Input Monitoring + Accessibility
# grants across rebuilds (an ad-hoc signature changes every build; a certificate doesn't).
#
#   scripts/dev-cert.sh          create the "MechForAll Dev" identity (once; idempotent)
#   scripts/dev-cert.sh check    exit 0 if the identity exists
#   scripts/dev-cert.sh sign APP sign APP with it
#
# Lives in its own keychain (~/Library/Keychains/mechforall-dev.keychain-db). Never touches the
# login keychain, never needs sudo or a GUI prompt. Not for releases: use a Developer ID for those.
set -eu

NAME="MechForAll Dev"
KEYCHAIN="$HOME/Library/Keychains/mechforall-dev.keychain-db"
# ponytail: a fixed password is fine here; this throwaway keychain only guards a self-signed, local-only dev cert.
PASS="mechforall-dev-local"

has_identity() {
  [ -f "$KEYCHAIN" ] && security find-identity -p codesigning "$KEYCHAIN" 2>/dev/null | grep -q "\"$NAME\""
}

case "${1:-create}" in
check)
  has_identity
  exit $?
  ;;
sign)
  APP="${2:?usage: dev-cert.sh sign path/to/App.app}"
  security unlock-keychain -p "$PASS" "$KEYCHAIN"
  codesign --force --keychain "$KEYCHAIN" --sign "$NAME" "$APP"
  exit 0
  ;;
create) ;;
*)
  echo "usage: $0 [create|check|sign APP]" >&2
  exit 2
  ;;
esac

if has_identity; then
  echo "\"$NAME\" already exists in $KEYCHAIN"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cat > "$TMP/cert.cnf" <<EOF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = $NAME
[ext]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
EOF

openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$TMP/cert.cnf" \
  -keyout "$TMP/key.pem" -out "$TMP/cert.pem" 2>/dev/null
# macOS `security` only reads the old PKCS#12 encryption, so ask OpenSSL 3 for it explicitly.
LEGACY=""
openssl pkcs12 -help 2>&1 | grep -q -- "-legacy" && LEGACY="-legacy"
openssl pkcs12 -export $LEGACY -inkey "$TMP/key.pem" -in "$TMP/cert.pem" -name "$NAME" \
  -out "$TMP/id.p12" -passout "pass:$PASS"

[ -f "$KEYCHAIN" ] || security create-keychain -p "$PASS" "$KEYCHAIN"
security set-keychain-settings "$KEYCHAIN" # no auto-lock timeout
security unlock-keychain -p "$PASS" "$KEYCHAIN"
security import "$TMP/id.p12" -k "$KEYCHAIN" -P "$PASS" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$PASS" "$KEYCHAIN" >/dev/null

# Add to the user search list, keeping every existing entry.
if ! security list-keychains -d user | grep -q "mechforall-dev.keychain-db"; then
  set --
  while IFS= read -r line; do
    path="$(printf '%s' "$line" | sed -e 's/^[[:space:]]*"//' -e 's/"[[:space:]]*$//')"
    [ -n "$path" ] && set -- "$@" "$path"
  done <<EOF
$(security list-keychains -d user)
EOF
  security list-keychains -d user -s "$@" "$KEYCHAIN"
fi

has_identity && echo "created \"$NAME\" in $KEYCHAIN"
