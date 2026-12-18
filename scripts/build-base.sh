#!/usr/bin/env bash
# build-base.sh: make out/base.img, the stock OS plus packages and OS settings.
#
# This is the slow stage (it runs apt for arm64 through qemu-user). Its result
# is kept and made again only when the base image, scripts/base-setup.sh, or
# the boot splash changes. The boot splash is in this stage because it goes
# into the initramfs, which only this stage makes.
. "$(dirname "$0")/lib.sh"
"$REPO/scripts/fetch-base.sh"
mkdir -p "$OUT"
SPLASH=(rootfs/usr/share/plymouth rootfs/etc/plymouth)
STAMP="$(tree_hash config/base-image.env scripts/base-setup.sh scripts/build-base.sh "${SPLASH[@]}")"
if [ -f "$OUT/base.img" ] && [ "$(cat "$OUT/base.stamp" 2>/dev/null)" = "$STAMP" ]; then
    say "Base stage is up to date"
    exit 0
fi
[ -e /proc/sys/fs/binfmt_misc/qemu-aarch64 ] || die "arm64 emulation is not set up: sudo dnf install qemu-user-static-aarch64"

say "Copying the stock image and adding 2 GB for packages"
rm -f "$OUT/base.img" "$OUT/base.stamp"
cp --reflink=auto "$CACHE/raspios.img" "$OUT/base.img.tmp"
truncate -s +2G "$OUT/base.img.tmp"
echo ', +' | sfdisk --quiet -N 2 "$OUT/base.img.tmp"
attach "$OUT/base.img.tmp"
sudo e2fsck -fy "${LOOP}p2" >/dev/null || [ $? -le 1 ]
sudo resize2fs "${LOOP}p2" >/dev/null

say "Installing packages and OS settings in the image"
mount_root "${LOOP}p"
for part in "${SPLASH[@]}"; do
    sudo rsync -a --chown=root:root "$REPO/$part/" "$ROOT/${part#rootfs/}/"
done
sudo install -m 755 "$REPO/scripts/base-setup.sh" "$ROOT/root/base-setup.sh"
in_chroot /bin/bash /root/base-setup.sh
sudo rm -f "$ROOT/root/base-setup.sh"
release
mv "$OUT/base.img.tmp" "$OUT/base.img"
echo "$STAMP" > "$OUT/base.stamp"
say "Base stage done: out/base.img"
