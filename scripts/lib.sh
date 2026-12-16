# lib.sh: shared steps of the image scripts. Source it; do not run it.
#
# An image file is attached to a loop device, its root partition is mounted at
# a work folder and its boot partition at boot/firmware below that. `release`
# undoes all of it, and runs on every exit.
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE="$REPO/.cache"
OUT="$REPO/out"
LOOP=""
ROOT=""

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

# attach IMAGE: make the image's partitions available as ${LOOP}p1 and ${LOOP}p2.
attach() {
    LOOP="$(sudo losetup --find --partscan --show "$1")"
}

# mount_root DEVICE_PREFIX: mount root and boot partitions at $ROOT.
# DEVICE_PREFIX is a loop device with a `p` suffix, or a disk such as /dev/sdb.
mount_root() {
    ROOT="$(mktemp -d "${TMPDIR:-/tmp}/gamepi-root.XXXXXX")"
    sudo mount "${1}2" "$ROOT"
    sudo mount "${1}1" "$ROOT/boot/firmware"
}

# in_chroot COMMAND...: run a command inside the mounted image (arm64, through
# qemu-user) with network access.
in_chroot() {
    for fs in proc sys dev dev/pts; do sudo mount --bind "/$fs" "$ROOT/$fs"; done
    sudo mv "$ROOT/etc/resolv.conf" "$ROOT/etc/resolv.conf.gamepi" 2>/dev/null || true
    sudo cp -L /etc/resolv.conf "$ROOT/etc/resolv.conf"
    local status=0
    sudo chroot "$ROOT" /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME=/root "$@" || status=$?
    sudo rm -f "$ROOT/etc/resolv.conf"
    sudo mv "$ROOT/etc/resolv.conf.gamepi" "$ROOT/etc/resolv.conf" 2>/dev/null || true
    for fs in dev/pts dev sys proc; do sudo umount -l "$ROOT/$fs"; done
    return $status
}

# check_card DEVICE: stop unless DEVICE is a whole removable disk with a card
# in it and no mounted partitions.
check_card() {
    [ -b "$1" ] || die "$1 is not a device (find the card with: lsblk -o NAME,SIZE,RM,TRAN,MODEL)"
    [ "$(lsblk -dno TYPE "$1")" = disk ] || die "$1 is a partition; give the whole card"
    [ "$(cat "/sys/block/$(basename "$1")/removable")" = 1 ] || die "$1 is not removable; this is not an SD card reader"
    [ "$(lsblk -bdno SIZE "$1")" -gt 0 ] || die "$1 has no card in it"
    if lsblk -no MOUNTPOINTS "$1" | grep -q .; then
        die "$1 has mounted partitions; unmount them first"
    fi
}

# partitions_of DEVICE: print the prefix that a partition number follows,
# for example /dev/sdb or /dev/mmcblk0p.
partitions_of() {
    case "$1" in *[0-9]) echo "${1}p" ;; *) echo "$1" ;; esac
}

# copy_games: make the games of the kiosk mounted at $ROOT the same as games/.
copy_games() {
    sudo install -d "$ROOT/opt/arcade/games"
    sudo rsync -rc --delete --exclude=".*" --chown=root:root --chmod=D755,F644 \
        "$REPO/games/" "$ROOT/opt/arcade/games/"
}

release() {
    if [ -n "$ROOT" ]; then
        sudo umount -R "$ROOT" 2>/dev/null || true
        rmdir "$ROOT" 2>/dev/null || true
        ROOT=""
    fi
    if [ -n "$LOOP" ]; then
        sudo losetup -d "$LOOP" 2>/dev/null || true
        LOOP=""
    fi
}
trap release EXIT

# tree_hash PATH...: one hash for the content of files and folders.
tree_hash() {
    (cd "$REPO" && find "$@" -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16)
}
