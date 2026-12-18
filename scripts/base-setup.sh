#!/bin/bash
# base-setup.sh: runs inside the image (chroot) during the base stage.
#
# It installs the packages the kiosk needs and replaces the first-boot wizard
# with fixed settings: user `pi` logs in to the desktop automatically, has no
# password, and no SSH server runs.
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
# No SSH server: the kiosk is on shared networks, and an admin uses a
# keyboard at the cabinet. (The stock image has it off; this makes sure.)
# ssh.socket would start a server on a connection, and sshswitch turns the
# server on when the card's boot partition has a file named ssh.
systemctl disable ssh.service ssh.socket sshswitch.service
systemctl mask ssh.service ssh.socket sshswitch.service
# The text console that logs in as pi is the second one (Ctrl+Alt+F2), for an
# admin with a keyboard when the desktop does not start. The first console
# has no login: the boot splash is on it, and a login there shows text for a
# moment between the splash and the desktop. (The stock image logs in the
# wizard user on the first console.)
sed -i 's/--autologin rpi-first-boot-wizard/--autologin pi/' /etc/systemd/system/getty@tty1.service.d/autologin.conf
mv /etc/systemd/system/getty@tty1.service.d /etc/systemd/system/getty@tty2.service.d
systemctl disable getty@tty1.service
systemctl mask getty@tty1.service
systemctl enable getty@tty2.service
! grep -rq rpi-first-boot-wizard /etc/systemd /etc/lightdm /etc/sudoers.d

# The kiosk web server runs as its own user.
useradd --system --home-dir /opt/arcade --shell /usr/sbin/nologin arcade
install -d -o arcade -g arcade /var/lib/arcade

# The boot shows the arcade splash and nothing else: no firmware test picture,
# no kernel logo, no text cursor. The splash theme is in the image already
# (build-base.sh copies it); the initramfs must have it too, because the
# splash starts before the card's file system is available.
grep -q '^Theme=arcade$' /etc/plymouth/plymouthd.conf
sed -i -e 's/ *logo\.nologo//; s/ *vt\.global_cursor_default=[0-9]//' \
    -e '1s/$/ logo.nologo vt.global_cursor_default=0/' /boot/firmware/cmdline.txt
grep -q '^disable_splash=1$' /boot/firmware/config.txt || printf '\n[all]\ndisable_splash=1\n' >> /boot/firmware/config.txt
update-initramfs -u -k all

# US English text.
sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen
locale-gen
update-locale LANG=en_US.UTF-8
