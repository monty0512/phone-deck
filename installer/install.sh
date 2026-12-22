#!/bin/sh
# Installs or updates Phone Deck for the current user on a Mac or Linux. It needs no administrator rights.
# PHONEDECK_TARGET, PHONEDECK_START=no: for trying it out.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
case "${LANG:-}${LC_ALL:-}$( [ "$(uname -s)" = Darwin ] && defaults read -g AppleLocale 2>/dev/null || true)" in *es_*|es*) es=1 ;; *) es=0 ;; esac
say() { if [ "$es" = 1 ]; then echo "$1"; else echo "$2"; fi; }
fail() { say "$1" "$2" >&2; exit 1; }

case "$(uname -s)" in
  Darwin) mac=1; target=${PHONEDECK_TARGET:-"$HOME/Library/Application Support/Phone Deck"} ;;
  Linux) mac=0; target=${PHONEDECK_TARGET:-"${XDG_DATA_HOME:-$HOME/.local/share}/phone-deck"} ;;
  *) fail 'Este paquete es para Mac o Linux.' 'This package is for Mac or Linux.' ;;
esac
[ "$(id -u)" != 0 ] || fail 'Ejecútalo con tu usuario, sin sudo.' 'Run it as yourself, without sudo.'
files="$here/files"
# A Mac marks what came from the internet; its own check of Node.js happened when it was made and signed.
[ "$mac" = 1 ] && xattr -dr com.apple.quarantine "$files" 2>/dev/null || true
"$files/node/node" -e 'process.exit(0)' 2>/dev/null || fail 'Este paquete es para otro tipo de procesador, o el sistema es muy antiguo.' 'This package is for another kind of processor, or the system is too old.'
for need in perl curl; do command -v "$need" >/dev/null 2>&1 || fail "Instala primero: $need" "Install this first: $need"; done
# Never replace a folder that is not ours.
if [ -e "$target" ] && [ ! -f "$target/app/agent/main.ts" ]; then fail "La carpeta $target ya existe y no es de Phone Deck." "The folder $target already exists and isn't Phone Deck's."; fi

say 'Instalando Phone Deck...' 'Installing Phone Deck...'
"$files/node/node" "$files/app/agent/main.ts" --quit
mkdir -p "$(dirname "$target")"
rm -rf "$target.new"
cp -R "$files" "$target.new"
cp "$here/uninstall.sh" "$target.new/uninstall.sh"
rm -rf "$target.old"
[ ! -e "$target" ] || mv "$target" "$target.old"
mv "$target.new" "$target"
rm -rf "$target.old"

node="$target/node/node"; main="$target/app/agent/main.ts"
if [ "$mac" = 1 ]; then
  app="$HOME/Applications/Phone Deck.app"
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  [ ! -f "$target/phone-deck.icns" ] || cp "$target/phone-deck.icns" "$app/Contents/Resources/phone-deck.icns"
  cat > "$app/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Phone Deck</string>
<key>CFBundleIdentifier</key><string>app.deskpilot.launcher</string>
<key>CFBundleExecutable</key><string>phone-deck</string>
<key>CFBundleIconFile</key><string>phone-deck</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
P
  cat > "$app/Contents/MacOS/phone-deck" <<P
#!/bin/sh
exec "$node" "$main" --tray --open
P
  chmod +x "$app/Contents/MacOS/phone-deck"
else
  menu="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$menu"
  cat > "$menu/phone-deck.desktop" <<P
[Desktop Entry]
Type=Application
Name=Phone Deck
Comment=A panel for your PC on your phone or tablet
Comment[es]=Panel para tu PC en el teléfono o la tablet
Exec="$node" "$main" --tray --open
Icon=$target/app/web/dist/icon.svg
Terminal=false
Categories=Utility;
P
fi
if [ "${PHONEDECK_START:-yes}" = yes ]; then nohup "$node" "$main" --tray --open >/dev/null 2>&1 </dev/null & fi
say 'Listo. Los ajustes se abren en el navegador: http://127.0.0.1:8765' 'Done. The settings open in the browser: http://127.0.0.1:8765'
