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
cp brand/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>MechForAll</string>
  <key>CFBundleDisplayName</key><string>MechForAll</string>
  <key>CFBundleIdentifier</key><string>in.ftprince.mechforall</string>
  <key>CFBundleExecutable</key><string>MechForAll</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleShortVersionString</key><string>0.3.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>Drawn at the desk of ftprince.in</string>
</dict></plist>
PLIST

# A stable signature keeps Input Monitoring + Accessibility granted across rebuilds. Releases need a Developer ID.
if scripts/dev-cert.sh check; then
  scripts/dev-cert.sh sign "$APP"
else
  codesign --force --sign - "$APP"
  echo "note: ad-hoc signed, so macOS forgets permissions on every rebuild. Run scripts/dev-cert.sh once to fix that."
fi
echo "built $APP"

if [ "${1:-}" = "--run" ]; then open "$APP"; fi
