#!/usr/bin/env bash
# fetch-base.sh: download the official Raspberry Pi OS image and check it.
. "$(dirname "$0")/lib.sh"
. "$REPO/config/base-image.env"
mkdir -p "$CACHE"
IMG="$CACHE/raspios.img"
if [ -f "$IMG" ] && echo "$BASE_IMAGE_SHA256  $IMG" | sha256sum --check --quiet 2>/dev/null; then
    say "Base image is present and correct"
    exit 0
fi
say "Downloading $BASE_IMAGE_URL"
curl -fL --retry 5 -C - -o "$IMG.xz" "$BASE_IMAGE_URL"
xz -d -f -T0 "$IMG.xz"
echo "$BASE_IMAGE_SHA256  $IMG" | sha256sum --check --quiet || die "checksum of $IMG is wrong"
say "Base image is correct"
