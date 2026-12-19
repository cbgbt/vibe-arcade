#!/usr/bin/env bash
# sync-kit.sh: copy the shared game kit into each game folder.
#
# games/.kit/ is the one source of the kit (kit.js, kit-audio.js,
# kit-feel.js, kit-keys.js). A game folder must work alone, so each game that uses the kit
# has a copy. The script makes each copy the same as the source and removes a
# kit file that the source no longer has. A game uses the kit when its folder
# has a kit*.js file. scripts/check-games.py fails when a copy is different.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$REPO/games/.kit"
# The selector ships in the image, independently of the games.
cp "$SOURCE/kit-keys.js" "$REPO/rootfs/opt/arcade/selector/kit-keys.js"
for game in "$REPO"/games/*/; do
    compgen -G "$game/kit*.js" > /dev/null || continue
    for old in "$game"/kit*.js; do
        [ -f "$SOURCE/$(basename "$old")" ] || { rm "$old"; echo "removed $old"; }
    done
    for file in "$SOURCE"/kit*.js; do
        cmp -s "$file" "$game/$(basename "$file")" || { cp "$file" "$game/"; echo "copied $(basename "$file") to $(basename "$game")"; }
    done
done
