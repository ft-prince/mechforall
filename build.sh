#!/bin/sh
# Builds build/MechForAll.app. Usage: ./build.sh [--run]
set -eu
cd "$(dirname "$0")"

APP=build/MechForAll.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos13" macos/*.swift -o "$APP/Contents/MacOS/MechForAll"
"$APP/Contents/MacOS/MechForAll" --selftest

cp -R ui "$APP/Contents/Resources/ui"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>MechForAll</string>
  <key>CFBundleDisplayName</key><string>MechForAll</string>
  <key>CFBundleIdentifier</key><string>in.ftprince.mechforall</string>
  <key>CFBundleExecutable</key><string>MechForAll</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>Drawn at the desk of ftprince.in</string>
</dict></plist>
PLIST

# ponytail: ad-hoc signature, so macOS forgets the Input Monitoring grant on every rebuild. Sign with a Developer ID for releases.
codesign --force --sign - "$APP"
echo "built $APP"

if [ "${1:-}" = "--run" ]; then open "$APP"; fi
