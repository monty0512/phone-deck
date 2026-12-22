#!/bin/sh
# Removes Phone Deck. Your settings stay, unless you add --all.
set -eu
target=$(cd "$(dirname "$0")" && pwd)
[ -f "$target/app/agent/main.ts" ] || { echo "Phone Deck is not here: $target" >&2; exit 1; }
# Closes it, and undoes what it changed outside its folder: the start with the system and Claude Code's hooks.
"$target/node/node" "$target/app/agent/main.ts" --remove
if [ "$(uname -s)" = Darwin ]; then
  rm -rf "$HOME/Applications/Phone Deck.app"
  data="$HOME/Library/Application Support/DeskPilot"
else
  rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/phone-deck.desktop"
  data="${XDG_CONFIG_HOME:-$HOME/.config}/deskpilot"
fi
[ "${1:-}" != --all ] || rm -rf "$data"
cd /
rm -rf "$target"
echo 'Phone Deck: listo / done.'
