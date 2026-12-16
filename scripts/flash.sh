#!/usr/bin/env bash
# flash.sh DEVICE [--yes]: write out/gamepi.img to an SD card and add the site settings.
#
# DEVICE is the whole card, for example /dev/sdb. Everything on the card is
# erased. The script refuses a device that is not removable, is in use, or is
# larger than 300 GB, and it reads the card back to check the write.
. "$(dirname "$0")/lib.sh"
DEVICE="${1:-}"
[ -n "$DEVICE" ] || die "usage: flash.sh /dev/sdX [--yes]   (find the card with: lsblk -o NAME,SIZE,RM,TRAN,MODEL)"
IMG="$OUT/gamepi.img"
[ -f "$IMG" ] || die "out/gamepi.img is missing; run: just build"
[ -f "$REPO/config/site.env" ] || die "config/site.env is missing; copy config/site.env.example"

check_card "$DEVICE"
SIZE="$(lsblk -bdno SIZE "$DEVICE")"
[ "$SIZE" -le 300000000000 ] || die "$DEVICE is larger than 300 GB; refusing"
[ "$SIZE" -ge "$(stat -c %s "$IMG")" ] || die "the card is smaller than the image"

lsblk -o NAME,SIZE,RM,TRAN,MODEL)"
IMG="$OUT/gamepi.img"
[ -f "$IMG" ] || die "out/gamepi.img is missing; run: just build"
[ -f "$REPO/config/site.env" ] || die "config/site.env is missing; copy config/site.env.example"

NAME="$(basename "$DEVICE")"
[ "$(lsblk -dno TYPE "$DEVICE")" = disk ] || die "$DEVICE is a partition; give the whole card"
[ "$(cat "/sys/block/$NAME/removable")" = 1 ] || die "$DEVICE is not removable; this is not an SD card reader"
SIZE="$(lsblk -bdno SIZE "$DEVICE")"
[ "$SIZE" -gt 0 ] || die "$DEVICE has no card in it"
[ "$SIZE" -le 300000000000 ] || die "$DEVICE is larger than 300 GB; refusing"
[ "$SIZE" -ge "$(stat -c %s "$IMG")" ] || die "the card is smaller than the image"
if lsblk -no MOUNTPOINTS "$DEVICE" | grep -q .; then
    die "$DEVICE has mounted partitions; unmount them first"
fi

lsblk -o NAME,SIZE,RM,TRAN,MODEL,FSTYPE,LABEL "$DEVICE"
if [ "${2:-}" != "--yes" ]; then
    read -r -p "Erase $DEVICE and write the kiosk image? Type yes: " answer
    [ "$answer" = yes ] || die "stopped"
fi

say "Writing $(du -h --apparent-size "$IMG" | cut -f1) to $DEVICE"
sudo dd if="$IMG" of="$DEVICE" bs=4M oflag=direct conv=fsync status=progress

say "Reading the card back"
BYTES="$(stat -c %s "$IMG")"
WANT="$(sha256sum < "$IMG" | cut -d' ' -f1)"
GOT="$(sudo dd if="$DEVICE" bs=4M iflag=direct,count_bytes count="$BYTES" status=none | sha256sum | cut -d' ' -f1)"
[ "$WANT" = "$GOT" ] || die "the card does not match the image; the card or the reader is bad"

say "Adding the site settings"
sudo partprobe "$DEVICE"
sudo udevadm settle
mount_root "$(partitions_of "$DEVICE")"
"$REPO/scripts/apply-site.sh" "$ROOT"
sudo sync
release
sudo eject "$DEVICE" 2>/dev/null || true
say "Done. Put the card in the Pi and connect power."
