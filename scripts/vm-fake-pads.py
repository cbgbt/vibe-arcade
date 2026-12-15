#!/usr/bin/python3
"""fake-pads: test gamepads for the VM.

Makes gamepads that look like physical ones to the kiosk server (each has its own
`phys` text, which stands in for a USB port), then does the actions written to
a named pipe. It runs until it is stopped.

  fake-pads --ports usb-test-2,usb-test-1 &
  echo "usb-test-1 tap a" > /run/fake-pads        # press and release A
  echo "usb-test-2 hold select+start 2.5" > /run/fake-pads
"""
import argparse
import os
import time

from evdev import AbsInfo, UInput
from evdev import ecodes as e

BUTTONS = {
    "a": e.BTN_A, "b": e.BTN_B, "x": e.BTN_X, "y": e.BTN_Y, "l1": e.BTN_TL, "r1": e.BTN_TR,
    "select": e.BTN_SELECT, "start": e.BTN_START, "home": e.BTN_MODE,
}
HAT = {"up": (e.ABS_HAT0Y, -1), "down": (e.ABS_HAT0Y, 1), "left": (e.ABS_HAT0X, -1), "right": (e.ABS_HAT0X, 1)}
FIFO = "/run/fake-pads"


def make(port):
    stick = AbsInfo(0, -32768, 32767, 16, 128, 0)
    hat = AbsInfo(0, -1, 1, 0, 0, 0)
    caps = {e.EV_KEY: sorted(BUTTONS.values()),
            e.EV_ABS: [(e.ABS_X, stick), (e.ABS_Y, stick), (e.ABS_HAT0X, hat), (e.ABS_HAT0Y, hat)]}
    return UInput(caps, name=f"Test Pad {port}", vendor=0x1209, product=0x0001, phys=f"{port}/input0")


def act(pad, names, seconds):
    for name in names:
        if name in BUTTONS:
            pad.write(e.EV_KEY, BUTTONS[name], 1)
        else:
            pad.write(e.EV_ABS, *HAT[name])
    pad.syn()
    time.sleep(seconds)
    for name in names:
        if name in BUTTONS:
            pad.write(e.EV_KEY, BUTTONS[name], 0)
        else:
            pad.write(e.EV_ABS, HAT[name][0], 0)
    pad.syn()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ports", default="usb-test-1,usb-test-2")
    args = parser.parse_args()
    pads = {port: make(port) for port in args.ports.split(",")}
    if not os.path.exists(FIFO):
        os.mkfifo(FIFO)
    os.chmod(FIFO, 0o666)
    print("ready", flush=True)
    while True:
        with open(FIFO) as fifo:
            for line in fifo:
                words = line.split()
                if len(words) < 3 or words[0] not in pads:
                    continue
                seconds = float(words[3]) if len(words) > 3 else 0.15
                act(pads[words[0]], words[2].split("+"), seconds)
                time.sleep(0.15)


if __name__ == "__main__":
    main()
