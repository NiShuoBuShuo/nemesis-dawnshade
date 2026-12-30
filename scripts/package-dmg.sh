#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
name=$(node -p "require('./package.json').productName")
version=$(node -p "require('./package.json').version")
arch=$(node -p 'process.arch')
mkdir -p release
stage=$(mktemp -d "$PWD/release/dmg.XXXXXX")
trap 'rm -rf "$stage"' EXIT
envdir=release/.dmg-env
if [[ ! -x "$envdir/bin/python" ]]; then python3 -m venv "$envdir"; fi
"$envdir/bin/python" -m pip install --disable-pip-version-check -q dmgbuild==1.6.7
APP_OUTPUT_DIR="$stage" bash scripts/package-mac.sh
swift scripts/installer.swift "$stage"
"$envdir/bin/dmgbuild" -s scripts/dmg-settings.py \
  -D "bundle=$stage/$name.app" -D "art=$stage/install.png" \
  "$name" "$stage/installer.dmg"
hdiutil verify "$stage/installer.dmg"
"$envdir/bin/python" scripts/verify-dmg.py "$stage/installer.dmg"
target="release/$name-$version-$arch.dmg"
mv "$stage/installer.dmg" "$target"
shasum -a 256 "$target" > "$target.sha256"
ls -lh "$target"
