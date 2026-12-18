"""arcade_pads: reads the gamepads and gives each USB port a fixed player number.

A browser cannot see which USB port a gamepad uses, so in a browser the player
order depends on which gamepad a person presses first. The kiosk does not use
the browser for this. This module reads each gamepad from the kernel, finds
the USB port it is in, and keeps the state of each player in the "standard"
gamepad layout. arcade-server sends that state to the pages, and shim.js
gives it to the games as navigator.getGamepads().

The port-to-player map is /var/lib/arcade/players.json when it is present,
otherwise /opt/arcade/config/players.json. A port that the map does not name
gets the lowest free player number, in sorted port order.
"""
import json
import select
import threading
import time
from pathlib import Path

import evdev
import pyudev
from evdev import ecodes as e

PLAYERS = 4

# Index of each button in the standard layout of the W3C Gamepad specification.
BUTTON = {
    "bottom": 0, "right": 1, "left": 2, "top": 3, "l1": 4, "r1": 5, "l2": 6, "r2": 7,
    "select": 8, "start": 9, "l3": 10, "r3": 11,
    "up": 12, "down": 13, "dleft": 14, "dright": 15, "home": 16,
}

# Gamepads whose driver follows the kernel gamepad layout (PlayStation, Switch).
SPEC_BUTTONS = {
    e.BTN_SOUTH: "bottom", e.BTN_EAST: "right", e.BTN_NORTH: "top", e.BTN_WEST: "left",
    e.BTN_TL: "l1", e.BTN_TR: "r1", e.BTN_TL2: "l2", e.BTN_TR2: "r2",
    e.BTN_SELECT: "select", e.BTN_START: "start", e.BTN_MODE: "home",
    e.BTN_THUMBL: "l3", e.BTN_THUMBR: "r3",
    e.BTN_DPAD_UP: "up", e.BTN_DPAD_DOWN: "down",
    e.BTN_DPAD_LEFT: "dleft", e.BTN_DPAD_RIGHT: "dright",
}
# The Xbox driver uses the X and Y codes the other way round.
XPAD_BUTTONS = {**SPEC_BUTTONS, e.BTN_X: "left", e.BTN_Y: "top"}
# Generic USB gamepads that report joystick button codes (common SNES-style pads).
GENERIC_BUTTONS = {
    0x120: "top", 0x121: "right", 0x122: "bottom", 0x123: "left",
    0x124: "l1", 0x125: "r1", 0x126: "l2", 0x127: "r2",
    0x128: "select", 0x129: "start", 0x12A: "l3", 0x12B: "r3",
}


# The key in pads.json for the entry that applies to every gamepad model
# that has no entry of its own.
ALL_MODELS = "*"


def read_json(path, default):
    """Return the JSON content of `path`, or `default` when it is absent or bad."""
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default


def is_gamepad(dev):
    """A device is a gamepad when it has gamepad or joystick buttons."""
    keys = dev.capabilities().get(e.EV_KEY, [])
    return any(0x120 <= k <= 0x13E for k in keys)


def port_of(dev, udev):
    """Return (port, driver): a name for the USB port `dev` is in, and its driver.

    The port name is the udev ID_PATH without the USB interface number, so it
    is the same on each boot. A device with no ID_PATH (a test device) uses
    its `phys` text.
    """
    try:
        node = pyudev.Devices.from_device_file(udev, dev.path)
        path = node.get("ID_PATH")
        driver = next((p.driver for p in node.ancestors if p.driver), "")
    except (pyudev.DeviceNotFoundError, OSError):
        path, driver = None, ""
    if path:
        return (path.rsplit(":", 1)[0] if path.count(":") >= 2 else path), driver
    return "phys:" + (dev.phys or dev.path).split("/")[0], driver


class Source:
    """One physical gamepad and its state in the standard layout."""

    def __init__(self, dev, port, driver, models):
        self.dev, self.port = dev, port
        self.model = f"{dev.info.vendor:04x}:{dev.info.product:04x}"
        self.buttons = [0.0] * 17
        self.axes = [0.0] * 4
        caps = dev.capabilities(absinfo=True)
        keys = caps.get(e.EV_KEY, [])
        self.abs = dict(caps.get(e.EV_ABS, []))
        model = models.get(self.model) or models.get(ALL_MODELS, {})
        custom = model.get("buttons")
        if custom:
            self.table = {int(k, 0): v for k, v in custom.items()}
        elif any(0x130 <= k <= 0x13E for k in keys):
            self.table = XPAD_BUTTONS if driver == "xpad" else SPEC_BUTTONS
        else:
            self.table = GENERIC_BUTTONS
        spec = self.table is not GENERIC_BUTTONS
        # "rename" moves buttons after the table gave them names. It is how the
        # cabinet puts the main action on the button where the hand rests.
        rename = model.get("rename", {})
        if rename:
            self.table = {code: rename.get(name, name) for code, name in self.table.items()}
        self.has_hat = e.ABS_HAT0X in self.abs
        # Z and RZ are triggers on a gamepad-layout device with a right stick
        # on RX and RY; on other devices Z and RZ are the right stick.
        self.analog_triggers = spec and e.ABS_Z in self.abs and e.ABS_RX in self.abs

    def unit(self, code, value, low=-1.0):
        """Scale an axis value to the range low..1."""
        info = self.abs[code]
        span = (info.max - info.min) or 1
        return round(low + (value - info.min) * (1.0 - low) / span, 4)

    def apply(self, ev):
        """Update the state for one kernel event. Return True when it changed."""
        before = (list(self.buttons), list(self.axes))
        if ev.type == e.EV_KEY and ev.value in (0, 1):
            name = self.table.get(ev.code)
            if name in BUTTON:
                self.buttons[BUTTON[name]] = float(ev.value)
        elif ev.type == e.EV_ABS and ev.code in self.abs:
            code, value = ev.code, ev.value
            if code == e.ABS_HAT0X:
                self.buttons[14], self.buttons[15] = float(value < 0), float(value > 0)
            elif code == e.ABS_HAT0Y:
                self.buttons[12], self.buttons[13] = float(value < 0), float(value > 0)
            elif code in (e.ABS_X, e.ABS_Y):
                axis = 0 if code == e.ABS_X else 1
                self.axes[axis] = self.unit(code, value)
                if not self.has_hat:
                    # A gamepad with no d-pad axis reports the d-pad as a stick.
                    low, high = (14, 15) if axis == 0 else (12, 13)
                    self.buttons[low] = float(self.axes[axis] < -0.5)
                    self.buttons[high] = float(self.axes[axis] > 0.5)
            elif self.analog_triggers and code in (e.ABS_Z, e.ABS_RZ):
                self.buttons[6 if code == e.ABS_Z else 7] = self.unit(code, value, 0.0)
            elif self.analog_triggers and code in (e.ABS_RX, e.ABS_RY):
                self.axes[2 if code == e.ABS_RX else 3] = self.unit(code, value)
            elif not self.analog_triggers and code in (e.ABS_Z, e.ABS_RX):
                self.axes[2] = self.unit(code, value)
            elif not self.analog_triggers and code in (e.ABS_RZ, e.ABS_RY):
                self.axes[3] = self.unit(code, value)
        return before != (self.buttons, self.axes)


class Pads(threading.Thread):
    """Reads all gamepads in a thread and keeps the state of each player."""

    def __init__(self, baked_players, saved_players, pad_models):
        super().__init__(daemon=True, name="pads")
        self.baked_players, self.saved_players = Path(baked_players), Path(saved_players)
        self.models = read_json(pad_models, {})
        self.udev = pyudev.Context()
        self.sources = {}        # device path -> Source
        self.player = {}         # port -> player number (1-based)
        self.config = {}         # configured port -> player number
        self.config_stamp = None
        self.changed = threading.Condition()
        self.version = 0

    def port_map(self):
        """Return the configured {port: player number} map."""
        saved = read_json(self.saved_players, None)
        config = saved if saved is not None else read_json(self.baked_players, {})
        return {str(k): int(v) for k, v in config.get("ports", {}).items()}

    def assign(self):
        """Give each connected port its player number."""
        self.config = self.port_map()
        ports = sorted({s.port for s in self.sources.values()})
        numbers = range(1, PLAYERS + 1)
        taken = {self.config[p] for p in ports if p in self.config}
        # Numbers that the map gives to a port that is not connected are last.
        free = [n for n in numbers if n not in taken and n not in self.config.values()]
        free += [n for n in numbers if n not in taken and n not in free]
        self.player = {}
        for port in ports:
            if self.config.get(port) in numbers:
                self.player[port] = self.config[port]
            elif free:
                self.player[port] = free.pop(0)

    def scan(self):
        """Open gamepads that are new. Return True when one was added."""
        added = False
        for path in evdev.list_devices():
            if path in self.sources:
                continue
            try:
                dev = evdev.InputDevice(path)
            except OSError:
                continue
            if not is_gamepad(dev):
                dev.close()
                continue
            port, driver = port_of(dev, self.udev)
            self.sources[path] = Source(dev, port, driver, self.models)
            print(f"gamepad added: {dev.name} ({self.sources[path].model}) on {port}", flush=True)
            added = True
        return added

    def run(self):
        next_scan = 0.0
        while True:
            dirty = False
            now = time.monotonic()
            if now >= next_scan:
                next_scan = now + 1.0
                stamp = tuple(p.stat().st_mtime if p.exists() else 0
                              for p in (self.saved_players, self.baked_players))
                if self.scan() or stamp != self.config_stamp:
                    self.config_stamp = stamp
                    self.assign()
                    dirty = True
            devices = {s.dev.fd: s for s in self.sources.values()}
            ready, _, _ = select.select(list(devices), [], [], 0.25)
            for fd in ready:
                source = devices[fd]
                try:
                    for ev in source.dev.read():
                        dirty |= source.apply(ev)
                except OSError:
                    # The gamepad was removed.
                    self.sources.pop(source.dev.path, None)
                    source.dev.close()
                    print(f"gamepad removed: {source.dev.name} from {source.port}", flush=True)
                    self.assign()
                    dirty = True
            if dirty:
                with self.changed:
                    self.version += 1
                    self.changed.notify_all()

    def snapshot(self):
        """Return the state of each player: a list of PLAYERS entries, None when absent."""
        players = [None] * PLAYERS
        for source in list(self.sources.values()):
            number = self.player.get(source.port)
            if number:
                players[number - 1] = {
                    "player": number, "port": source.port, "name": source.dev.name,
                    "model": source.model, "configured": source.port in self.config,
                    "buttons": list(source.buttons), "axes": list(source.axes),
                }
        return players

    def wait(self, seen, timeout):
        """Wait until the state is newer than version `seen`. Return the version."""
        with self.changed:
            if self.version == seen:
                self.changed.wait(timeout)
            return self.version
