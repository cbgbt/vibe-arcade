#!/bin/bash
# base-setup.sh: runs inside the image (chroot) during the base stage.
#
# It installs the packages the kiosk needs and replaces the first-boot wizard
# with fixed settings: user `pi` logs in to the desktop automatically, has no
# password, and SSH accepts keys only.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

# Packages. No service starts inside the chroot.
printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d
chmod 755 /usr/sbin/policy-rc.d
apt-get update
apt-get install -y --no-install-recommends chromium wtype python3-evdev
rm -f /usr/sbin/policy-rc.d
apt-get clean

# User pi: a shell, no password, sudo without a password (the stock default).
usermod -s /bin/bash pi
passwd -l pi
for group in adm dialout cdrom audio users sudo video games plugdev input gpio spi i2c netdev render lpadmin; do
    getent group "$group" >/dev/null && usermod -aG "$group" pi
done
echo 'pi ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/010_pi-nopasswd
chmod 440 /etc/sudoers.d/010_pi-nopasswd

# No first-boot wizard and no cloud-init: the image has its settings already.
sed -i 's/^#\?autologin-user=.*/autologin-user=pi/' /etc/lightdm/lightdm.conf
grep -q '^autologin-user=pi$' /etc/lightdm/lightdm.conf
rm -f /etc/xdg/autostart/piwiz.desktop /etc/sudoers.d/010_wiz-nopasswd
rm -f /etc/ssh/sshd_config.d/rename_user.conf
userdel -r rpi-first-boot-wizard 2>/dev/null || true
systemctl disable userconfig.service
systemctl mask userconfig.service
touch /etc/cloud/cloud-init.disabled
systemctl enable ssh.service getty@tty1.service
# The text console logs in as pi too (the stock image logs in the wizard user
# there). An admin with a keyboard gets a shell when the desktop does not start.
sed -i 's/--autologin rpi-first-boot-wizard/--autologin pi/' /etc/systemd/system/getty@tty1.service.d/autologin.conf
! grep -rq rpi-first-boot-wizard /etc/systemd /etc/lightdm /etc/sudoers.d

# The kiosk web server runs as its own user.
useradd --system --home-dir /opt/arcade --shell /usr/sbin/nologin arcade
install -d -o arcade -g arcade /var/lib/arcade

# US English text.
sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen
locale-gen
update-locale LANG=en_US.UTF-8
