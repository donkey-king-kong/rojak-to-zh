#!/bin/bash
# Builds the menu bar app into mac/build. With --install, also copies it to
# ~/Applications and opens it. Needs only the Xcode Command Line Tools.
set -euo pipefail
cd "$(dirname "$0")"

app="build/Rojak.app"
rm -rf build
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/icon.iconset

swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos13.0" main.swift -o "$app/Contents/MacOS/Rojak"

for size in 16 32 128 256; do
  sips -z $size $size ../app/apple-icon.png --out "build/icon.iconset/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z $double $double ../app/apple-icon.png --out "build/icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns build/icon.iconset -o "$app/Contents/Resources/AppIcon.icns"

cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>app.rojak-to-zh.menubar</string>
  <key>CFBundleName</key><string>Rojak</string>
  <key>CFBundleExecutable</key><string>Rojak</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST

# Signed for this Mac only, which is enough for an app built here.
codesign --force --sign - "$app"
echo "Built mac/$app"

if [[ "${1:-}" == "--install" ]]; then
  mkdir -p "$HOME/Applications"
  osascript -e 'if application id "app.rojak-to-zh.menubar" is running then tell application id "app.rojak-to-zh.menubar" to quit' 2>/dev/null || true
  rm -rf "$HOME/Applications/Rojak.app"
  cp -R "$app" "$HOME/Applications/"
  open "$HOME/Applications/Rojak.app"
  echo "Installed ~/Applications/Rojak.app. Look for 中 in the menu bar."
fi
