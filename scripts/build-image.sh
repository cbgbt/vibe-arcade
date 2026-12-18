#!/usr/bin/env bash
# build-image.sh: make out/gamepi.img, the image that goes on the card.
#
# It copies the base stage and adds the files of this repo: the rootfs/ tree,
# the games, and the config. This stage takes seconds, so run it after each
# change. The image has no site secrets; flash.sh adds those to the card.
. "$(dirname "$0")/lib.sh"
"$REPO/scripts/build-base.sh"

say "Adding the kiosk files"
cp --reflink=auto "$OUT/base.img" "$OUT/gamepi.img.tmp"
attach "$OUT/gamepi.img.tmp"
mount_root "${LOOP}p"

sudo rsync -a --exclude=__pycache__ --chown=root:root "$REPO/rootfs/" "$ROOT/"
sudo chown -R 1000:1000 "$ROOT/home/pi"
sudo install -d "$ROOT/opt/arcade/config"
copy_games
sudo install -m 644 "$REPO/config/players.json" "$REPO/config/pads.json" \
    "$REPO/config/kiosk-version" "$REPO/config/games-source.env" "$ROOT/opt/arcade/config/"
# The kiosk checks games that come from the network with its own copy of the checker.
sudo install -m 755 "$REPO/scripts/check-games.py" "$ROOT/opt/arcade/bin/arcade-check-games"
sudo systemctl --quiet --root="$ROOT" enable arcade-server.service arcade-git-sync.timer

RELEASE="$(git -C "$REPO" describe --always --dirty 2>/dev/null || echo untracked) $(date +%Y-%m-%d)"
echo "$RELEASE" | sudo tee "$ROOT/etc/arcade-release" >/dev/null

release
mv "$OUT/gamepi.img.tmp" "$OUT/gamepi.img"
say "Image done: out/gamepi.img ($RELEASE)"
