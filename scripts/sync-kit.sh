#!/usr/bin/env bash
# sync-kit.sh: copy the shared game kit into each game folder.
#
# Game folders must work alone. Only folders that already contain kit*.js
# get a copy; scripts/check-games.py checks those copies against games/.kit/.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$REPO/games/.kit"
# The selector ships in the image, independently of the games.
cp "$SOURCE/arcade-keys.js" "$REPO/rootfs/opt/arcade/selector/arcade-keys.js"
for game in "$REPO"/games/*/; do
    compgen -G "$game/kit*.js" > /dev/null || continue
    for old in "$game"/kit*.js; do
        [ -f "$SOURCE/$(basename "$old")" ] || { rm "$old"; echo "removed $old"; }
    done
    for file in "$SOURCE"/kit*.js "$SOURCE/arcade-keys.js"; do
        cmp -s "$file" "$game/$(basename "$file")" || { cp "$file" "$game/"; echo "copied $(basename "$file") to $(basename "$game")"; }
    done
done
