#!/usr/bin/env bash
# apply-site.sh ROOT: write the site settings into a mounted kiosk image.
#
# The settings are in config/site.env (or the file in $SITE_ENV): the name of
# the Pi, Wi-Fi, SSH keys, timezone, keyboard, and the HDMI port of the screen. flash.sh calls this for the
# card, and vm.sh for the test machine.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$1"
SITE_ENV="${SITE_ENV:-$REPO/config/site.env}"
[ -f "$SITE_ENV" ] || { echo "error: $SITE_ENV is missing; copy config/site.env.example" >&2; exit 1; }
# shellcheck disable=SC1090
. "$SITE_ENV"
: "${ARCADE_HOSTNAME:=gamepi}" "${WIFI_SSID:=}" "${WIFI_PASSWORD:=}" "${WIFI_COUNTRY:=US}"
: "${SSH_PUBLIC_KEYS:=}" "${TIMEZONE:=UTC}" "${KEYBOARD_LAYOUT:=us}"
: "${HDMI_OUTPUT:=}" "${HDMI_MODE:=1920x1080@60}"

echo "$ARCADE_HOSTNAME" | sudo tee "$ROOT/etc/hostname" >/dev/null
sudo sed -i "s/^127\.0\.1\.1.*/127.0.1.1\t$ARCADE_HOSTNAME/" "$ROOT/etc/hosts"

[ -f "$ROOT/usr/share/zoneinfo/$TIMEZONE" ] || { echo "error: unknown timezone $TIMEZONE" >&2; exit 1; }
sudo ln -sf "/usr/share/zoneinfo/$TIMEZONE" "$ROOT/etc/localtime"
echo "$TIMEZONE" | sudo tee "$ROOT/etc/timezone" >/dev/null

sudo sed -i "s/^XKBLAYOUT=.*/XKBLAYOUT=\"$KEYBOARD_LAYOUT\"/" "$ROOT/etc/default/keyboard"
for env in "$ROOT/etc/xdg/labwc/environment" "$ROOT/etc/xdg/labwc-greeter/environment"; do
    [ -f "$env" ] && sudo sed -i "s/^XKB_DEFAULT_LAYOUT=.*/XKB_DEFAULT_LAYOUT=$KEYBOARD_LAYOUT/" "$env"
done

# The screen. Without this, the Pi turns an HDMI port on only when it finds a
# screen there. A TV that starts after the Pi is then found late: the picture
# comes, but the sound device of that port was not usable at the start and
# the sound stays off until a restart. With HDMI_OUTPUT set, that port is
# always on, with one fixed mode, so picture and sound do not depend on when
# the TV starts. (A forced port with no screen on it would be a second,
# invisible screen: force only the port that the screen is in.)
sudo sed -i -e 's/ *video=HDMI-A-[0-9]:[^ ]*//g' "$ROOT/boot/firmware/cmdline.txt"
KANSHI="$ROOT/home/pi/.config/kanshi/config"
sudo rm -f "$KANSHI"
if [ -n "$HDMI_OUTPUT" ]; then
    case "$HDMI_OUTPUT" in HDMI-A-1|HDMI-A-2) ;; *) echo "error: HDMI_OUTPUT must be HDMI-A-1 or HDMI-A-2" >&2; exit 1 ;; esac
    # The D at the end forces the port on as a digital output.
    sudo sed -i -e "1s/\$/ video=$HDMI_OUTPUT:${HDMI_MODE}D/" "$ROOT/boot/firmware/cmdline.txt"
    # The desktop uses the same mode, also when the TV offers a larger one.
    sudo install -d -o 1000 -g 1000 "$(dirname "$KANSHI")"
    printf 'profile kiosk {\n\toutput %s enable mode %sHz\n}\n' "$HDMI_OUTPUT" "$HDMI_MODE" | sudo tee "$KANSHI" >/dev/null
    sudo chown 1000:1000 "$KANSHI"
fi

# Wi-Fi is off until the kernel knows the country.
sudo sed -i -e 's/ *cfg80211\.ieee80211_regdom=[^ ]*//' \
    -e "1s/\$/ cfg80211.ieee80211_regdom=$WIFI_COUNTRY/" "$ROOT/boot/firmware/cmdline.txt"

CONNECTION="$ROOT/etc/NetworkManager/system-connections/site-wifi.nmconnection"
sudo rm -f "$CONNECTION"
# The OS image has Wi-Fi off in two places, until a person turns it on in the
# desktop: the kernel blocks all radios at start, and NetworkManager's saved
# state has the Wi-Fi radio off. A site with a Wi-Fi network turns both on.
RADIO=0
[ -n "$WIFI_SSID" ] && RADIO=1
echo "options rfkill default_state=$RADIO" | sudo tee "$ROOT/etc/modprobe.d/rfkill_default.conf" >/dev/null
printf '[main]\nWirelessEnabled=%s\n' "$([ "$RADIO" = 1 ] && echo true || echo false)" \
    | sudo tee "$ROOT/var/lib/NetworkManager/NetworkManager.state" >/dev/null
if [ -n "$WIFI_SSID" ]; then
    {
        printf '[connection]\nid=site-wifi\ntype=wifi\nautoconnect=true\nautoconnect-retries=0\n\n'
        printf '[wifi]\nmode=infrastructure\nssid=%s\n\n' "$WIFI_SSID"
        [ -n "$WIFI_PASSWORD" ] && printf '[wifi-security]\nkey-mgmt=wpa-psk\npsk=%s\n\n' "$WIFI_PASSWORD"
        printf '[ipv4]\nmethod=auto\n\n[ipv6]\nmethod=auto\n'
    } | sudo tee "$CONNECTION" >/dev/null
    sudo chmod 600 "$CONNECTION"
fi

sudo install -d -m 700 -o 1000 -g 1000 "$ROOT/home/pi/.ssh"
# shellcheck disable=SC2086
cat $SSH_PUBLIC_KEYS 2>/dev/null | sudo tee "$ROOT/home/pi/.ssh/authorized_keys" >/dev/null
sudo chown 1000:1000 "$ROOT/home/pi/.ssh/authorized_keys"
sudo chmod 600 "$ROOT/home/pi/.ssh/authorized_keys"

echo "site: $ARCADE_HOSTNAME, wifi '${WIFI_SSID:-none}' ($WIFI_COUNTRY), $(sudo grep -c . "$ROOT/home/pi/.ssh/authorized_keys") ssh key(s), $TIMEZONE, keyboard $KEYBOARD_LAYOUT, screen ${HDMI_OUTPUT:-found by the Pi}${HDMI_OUTPUT:+ $HDMI_MODE}"
