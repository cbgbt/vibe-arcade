#!/usr/bin/env bash
# card-games.sh DEVICE: put the games of this repo on a kiosk SD card.
#
# DEVICE is the whole card, for example /dev/sdb, or an image file. The card
# must have the kiosk image on it already (just flash). The script makes the
# games on the card the same as games/ and changes nothing else, so it takes
# seconds where a flash takes minutes.
. "$(dirname "$0")/lib.sh"
TARGET="${1:-}"
[ -n "$TARGET" ] || die "usage: card-games.sh /dev/sdX"
"$REPO/scripts/check-games.py"

if [ -f "$TARGET" ]; then
    attach "$TARGET"
    PART="${LOOP}p"
else
    check_card "$TARGET"
    PART="$(partitions_of "$TARGET")"
fi
mount_root "$PART"
[ -f "$ROOT/etc/arcade-release" ] || die "$TARGET does not have the kiosk image; run: just flash $TARGET"

say "Copying the games to $TARGET (kiosk image $(cat "$ROOT/etc/arcade-release"))"
copy_games
sudo sync
COUNT="$(find "$ROOT/opt/arcade/games" -mindepth 2 -maxdepth 2 -name index.html | wc -l)"
release
[ -f "$TARGET" ] || sudo eject "$TARGET" 2>/dev/null || true
say "Done. The card has $COUNT games."
