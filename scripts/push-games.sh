#!/usr/bin/env bash
# push-games.sh HOST: put the games of this repo on a kiosk that is on the network.
#
# HOST is the name or address of the Pi, for example gamepi.local. The script
# makes the games on the Pi the same as games/ over SSH. The menu sees the
# change in some seconds; a game that is open continues until it is closed.
# ARCADE_SSH_OPTS adds options to ssh, for example "-p 2222".
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${1:-}"
[ -n "$HOST" ] || { echo "usage: push-games.sh gamepi.local" >&2; exit 1; }
"$REPO/scripts/check-games.py"
rsync -rc --delete --exclude='.*' --chown=root:root --chmod=D755,F644 --out-format='%n' \
    -e "ssh ${ARCADE_SSH_OPTS:-}" --rsync-path='sudo rsync' \
    "$REPO/games/" "pi@$HOST:/opt/arcade/games/"
echo "The games on $HOST are the same as games/."
