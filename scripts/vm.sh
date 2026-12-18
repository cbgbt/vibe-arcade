#!/usr/bin/env bash
# vm.sh prepare|start|stop|shot FILE|ssh ...: boot the kiosk image in QEMU.
#
# QEMU has no Raspberry Pi 5 machine, so the test machine is a generic arm64
# machine with the same root filesystem and a Debian kernel. It tests all the
# software above the kernel: login, the desktop, Chromium, the selector, the
# gamepad daemon and the USB game update. It does not test the Pi firmware,
# the Pi kernel, Wi-Fi, or the first-boot partition resize.
. "$(dirname "$0")/lib.sh"
VM="$OUT/vm"
SSH_PORT=2222
QMP="$VM/qmp.sock"
SSH=(ssh -p "$SSH_PORT" -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR pi@127.0.0.1)

prepare() {
    [ -f "$OUT/gamepi.img" ] || die "out/gamepi.img is missing; run: just build"
    mkdir -p "$VM"
    say "Copying the image and adding a kernel for the test machine"
    cp --reflink=auto "$OUT/gamepi.img" "$VM/vm.img"
    attach "$VM/vm.img"
    mount_root "${LOOP}p"
    printf 'virtio_blk\nvirtio_pci\nvirtio_gpu\nvirtio_net\next4\n' | sudo tee -a "$ROOT/etc/initramfs-tools/modules" >/dev/null
    echo 'MODULES=most' | sudo tee "$ROOT/etc/initramfs-tools/conf.d/vm.conf" >/dev/null
    in_chroot /bin/sh -c 'export DEBIAN_FRONTEND=noninteractive; apt-get update -q && apt-get install -y -q --no-install-recommends linux-image-arm64'
    sudo sh -c "cp $ROOT/boot/vmlinuz-*-arm64 '$VM/vmlinuz'; cp $ROOT/boot/initrd.img-*-arm64 '$VM/initrd'; chown $(id -u) '$VM/vmlinuz' '$VM/initrd'"
    # Test settings: no Wi-Fi, Chromium with a debug port.
    printf 'ARCADE_HOSTNAME=gamepi-vm\nTIMEZONE=UTC\n' > "$VM/site.env"
    SITE_ENV="$VM/site.env" "$REPO/scripts/apply-site.sh" "$ROOT"
    # Only the test machine has an SSH server, with this user's key, so that
    # a test can run commands in it. The kiosk card has none.
    sudo install -d -m 700 -o 1000 -g 1000 "$ROOT/home/pi/.ssh"
    cat "$(ls "$HOME"/.ssh/*.pub | head -1)" | sudo tee "$ROOT/home/pi/.ssh/authorized_keys" >/dev/null
    sudo chown 1000:1000 "$ROOT/home/pi/.ssh/authorized_keys"
    sudo chmod 600 "$ROOT/home/pi/.ssh/authorized_keys"
    sudo systemctl --quiet --root="$ROOT" unmask ssh.service
    sudo systemctl --quiet --root="$ROOT" enable ssh.service
    sudo install -d "$ROOT/etc/arcade" "$ROOT/opt/arcade-test"
    echo 'ARCADE_CHROMIUM_FLAGS="--remote-debugging-port=9222 --remote-allow-origins=*"' | sudo tee "$ROOT/etc/arcade/kiosk.env" >/dev/null
    sudo install -m 755 "$REPO/scripts/vm-fake-pads.py" "$ROOT/opt/arcade-test/fake-pads"
    grep -o 'PARTUUID=[0-9a-f-]*' "$ROOT/boot/firmware/cmdline.txt" > "$VM/rootdev"
    release
    say "Test machine is ready: just vm-start"
}

start() {
    [ -f "$VM/vm.img" ] || prepare
    [ -S "$QMP" ] && die "the test machine runs already; just vm-stop"
    say "Starting the test machine (emulated arm64; the boot takes some minutes)"
    qemu-system-aarch64 -M virt -cpu max -accel tcg,thread=multi -smp 8 -m 4096 \
        -kernel "$VM/vmlinuz" -initrd "$VM/initrd" \
        -append "root=$(cat "$VM/rootdev") rootfstype=ext4 rootwait console=ttyAMA0 fsck.repair=yes quiet splash plymouth.ignore-serial-consoles logo.nologo vt.global_cursor_default=0" \
        -drive if=none,file="$VM/vm.img",format=raw,id=card -device virtio-blk-pci,drive=card \
        -device virtio-gpu-pci,xres=1280,yres=720 -device virtio-rng-pci \
        -device qemu-xhci,id=usb -device usb-kbd -device usb-tablet \
        -netdev user,id=net,hostfwd=tcp:127.0.0.1:$SSH_PORT-:22 -device virtio-net-pci,netdev=net \
        -display none -serial "file:$VM/serial.log" -qmp "unix:$QMP,server,nowait" \
        -pidfile "$VM/pid" -daemonize
    say "Started. Serial log: out/vm/serial.log. Screenshot: just vm-shot out/vm/screen.png"
}

# qmp JSON: send one command to the running machine.
qmp() {
    python3 - "$QMP" "$1" <<'PY'
import json, socket, sys
sock = socket.socket(socket.AF_UNIX)
sock.connect(sys.argv[1])
stream = sock.makefile("rw")
stream.readline()
for command in ('{"execute": "qmp_capabilities"}', sys.argv[2]):
    stream.write(command + "\n")
    stream.flush()
    while True:
        reply = json.loads(stream.readline())
        if "return" in reply or "error" in reply:
            break
if "error" in reply:
    sys.exit(str(reply["error"]))
PY
}

case "${1:-}" in
    prepare) prepare ;;
    start) start ;;
    stop) [ -S "$QMP" ] && qmp '{"execute": "quit"}' || true; rm -f "$QMP" "$VM/pid" ;;
    shot) qmp "{\"execute\": \"screendump\", \"arguments\": {\"filename\": \"$(realpath "$2")\", \"format\": \"png\"}}" ;;
    usb) # usb IMAGE_FILE: connect a raw image file as a USB drive.
        qmp "{\"execute\": \"blockdev-add\", \"arguments\": {\"driver\": \"raw\", \"node-name\": \"stick\", \"file\": {\"driver\": \"file\", \"filename\": \"$(realpath "$2")\"}}}"
        qmp '{"execute": "device_add", "arguments": {"driver": "usb-storage", "id": "stick-dev", "drive": "stick", "bus": "usb.0"}}' ;;
    usb-remove)
        qmp '{"execute": "device_del", "arguments": {"id": "stick-dev"}}'; sleep 1
        qmp '{"execute": "blockdev-del", "arguments": {"node-name": "stick"}}' ;;
    ssh) shift; "${SSH[@]}" "$@" ;;
    *) die "usage: vm.sh prepare|start|stop|shot FILE|usb IMAGE|usb-remove|ssh [COMMAND]" ;;
esac
