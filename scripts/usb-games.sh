#!/usr/bin/env bash
# usb-games.sh FOLDER: put the games of this repo on a mounted USB drive.
#
# FOLDER is where the drive is mounted. The script makes FOLDER/arcade-games
# the same as games/. Put the drive in the Pi; the Pi copies the games and
# shows a message on the menu.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${1:-}"
[ -d "$TARGET" ] || { echo "usage: usb-games.sh /run/media/$USER/DRIVE" >&2; exit 1; }
mkdir -p "$TARGET/arcade-games"
"$REPO/scripts/check-games.py"
rsync -rc --delete --exclude='.*' --out-format='%n' "$REPO/games/" "$TARGET/arcade-games/"
sync
echo "arcade-games on $TARGET has $(ls -d "$TARGET"/arcade-games/*/ | wc -l) games. Unmount the drive, then put it in the Pi."
