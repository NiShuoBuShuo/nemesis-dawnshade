#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
name='奈美西斯·曜影'
version=$(node -p "require('./package.json').version")
target="${APP_OUTPUT_DIR:-release}/$name.app"
mkdir -p release
stage=$(mktemp -d release/build.XXXXXX)
trap 'rm -rf "$stage"' EXIT
bundle="$stage/$name.app"
contents="$bundle/Contents"
resources="$contents/Resources"
plist="$contents/Info.plist"
runtime=$(node -p "require('electron')")
ditto "${runtime%/Contents/MacOS/Electron}" "$bundle"
mkdir -p "$contents/Frameworks/Electron Helper.app/Contents/Resources"
rm "$resources/default_app.asar"
mkdir -p "$resources/app/src"
cp -R assets dist package.json "$resources/app/"
cp src/*.html src/*.css "$resources/app/src/"
cp node_modules/electron/dist/{LICENSE,LICENSES.chromium.html} "$resources/"
sips -s format icns assets/ui/app_icon.png --out "$resources/electron.icns" >/dev/null
plutil -remove ElectronAsarIntegrity "$plist"
plutil -replace CFBundleIdentifier -string local.dawnshade.pet "$plist"
plutil -replace CFBundleDisplayName -string "$name" "$plist"
plutil -replace CFBundleName -string "$name" "$plist"
plutil -replace CFBundleShortVersionString -string "$version" "$plist"
plutil -replace CFBundleVersion -string "$version" "$plist"
plutil -replace NSAppleEventsUsageDescription -string '根据你的选择读取前台应用名和标题，用于对话上下文与截屏前的隐私检查。' "$plist"
plutil -insert LSUIElement -bool YES "$plist"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
if [[ -d "$target" ]]; then mv "$target" "$stage/previous.app"; fi
mv "$bundle" "$target"
echo "$target"
