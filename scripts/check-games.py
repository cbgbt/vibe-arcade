#!/usr/bin/python3
"""check-games.py [FOLDER]: examine each game folder against docs/game-standard.md.

FOLDER defaults to games/. The script prints one line for each defect and
exits with status 1 when it finds one. A game that uses the shared kit (its
folder has a kit*.js file) must have the same kit files as FOLDER/.kit/, and
its index.html must load them in the kit order, then sound.js if the game has
one, then game.js (docs/sound.md, "The sound part of the kit").
scripts/sync-kit.sh makes the copies.
"""
import json
import re
import struct
import sys
from pathlib import Path

COVER_NAMES = ("cover.png", "cover.webp", "cover.jpg", "cover.svg")
DEMO_NAMES = ("demo.webm", "demo.mp4")
COVER_MAX_BYTES = 1_000_000
DEMO_MAX_BYTES = 8_000_000
COVER_RATIO = 3 / 4
PLAYERS = re.compile(r"^[1-4](-[2-4])?$")
ACCENT = re.compile(r"^#[0-9a-fA-F]{6}$")
ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")
# A src or href that leaves the folder for the network.
REMOTE = re.compile(r"""(?:src|href)\s*=\s*["'](?:https?:)?//""", re.IGNORECASE)
LIMITS = {"title": 24, "description": 60}
KNOWN = {"title", "players", "description", "genre", "year", "author", "accent", "cover", "demo", "requires"}
# Version 1 cards reject updates unless these are the only kit*.js files.
# Additional shared scripts must use other names.
KIT_ORDER = ("kit-audio.js", "kit-feel.js", "kit.js")
SCRIPT = re.compile(r"""<script[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.IGNORECASE)


def picture_size(path):
    """Return (width, height) of a PNG or an SVG with a viewBox, else None."""
    if path.suffix == ".png":
        head = path.read_bytes()[:24]
        if head[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", head[16:24])
    if path.suffix == ".svg":
        box = re.search(r'viewBox\s*=\s*["\']\s*[\d.+-]+[\s,]+[\d.+-]+[\s,]+([\d.]+)[\s,]+([\d.]+)',
                        path.read_text(errors="replace"))
        if box:
            return float(box.group(1)), float(box.group(2))
    return None


def check_game(folder):
    """Return the list of defects of one game folder."""
    defects = []
    if not ID.match(folder.name):
        defects.append("folder name must be lower-case letters, digits and '-'")
    page = folder / "index.html"
    if REMOTE.search(page.read_text(errors="replace")):
        defects.append("index.html loads a file from the network")
    for src in SCRIPT.findall(page.read_text(errors="replace")):
        if not src.startswith("/") and "//" not in src and not (folder / src).is_file():
            defects.append(f"index.html loads {src}, which is not in the folder")

    meta = {}
    meta_file = folder / "game.json"
    if meta_file.is_file():
        try:
            meta = json.loads(meta_file.read_text())
        except ValueError as err:
            return defects + [f"game.json is not valid JSON: {err}"]
        if not isinstance(meta, dict):
            return defects + ["game.json must be an object"]
    for key in sorted(set(meta) - KNOWN):
        defects.append(f"game.json: field '{key}' is not in the standard")
    for key, limit in LIMITS.items():
        if len(str(meta.get(key, ""))) > limit:
            defects.append(f"game.json: {key} is longer than {limit} characters")
    if "players" in meta and not PLAYERS.match(str(meta["players"])):
        defects.append('game.json: players must be like "1", "2", "1-2" or "1-4"')
    if "accent" in meta and not ACCENT.match(str(meta["accent"])):
        defects.append("game.json: accent must be a color like #ffcf3f")
    if "requires" in meta:
        requires = meta["requires"]
        newest = newest_kiosk(folder.parent)
        if not isinstance(requires, int) or isinstance(requires, bool) or requires < 1:
            defects.append("game.json: requires must be a kiosk version: a whole number, 1 or more")
        elif newest is not None and requires > newest:
            defects.append(f"game.json: requires is {requires}, but the newest kiosk version is {newest} (config/kiosk-version)")

    cover = meta.get("cover") or next((n for n in COVER_NAMES if (folder / n).is_file()), None)
    if cover:
        path = folder / cover
        if not path.is_file():
            defects.append(f"cover '{cover}' is not in the folder")
        else:
            if path.stat().st_size > COVER_MAX_BYTES:
                defects.append(f"{cover} is larger than 1 MB")
            size = picture_size(path)
            if size and abs(size[0] / size[1] - COVER_RATIO) > 0.01:
                defects.append(f"{cover} is {size[0]:g} x {size[1]:g}; the cover shape is 3:4")

    demo = meta.get("demo") or next((n for n in DEMO_NAMES if (folder / n).is_file()), None)
    if demo and demo != "attract":
        path = folder / demo
        if not path.is_file():
            defects.append(f"demo '{demo}' is not in the folder")
        elif path.stat().st_size > DEMO_MAX_BYTES:
            defects.append(f"{demo} is larger than 8 MB")
    if demo == "attract" and "arcade" not in page.read_text(errors="replace"):
        # The page must read navigator.arcade.attract to know that it is a demo.
        pages = "".join(p.read_text(errors="replace") for p in folder.rglob("*.js"))
        if "arcade" not in pages:
            defects.append('demo is "attract" but the game does not read navigator.arcade.attract')
    return defects + check_kit(folder, page.read_text(errors="replace"))


def newest_kiosk(games):
    """Return the kiosk version of the repository that `games` is in, or None when it is not in one."""
    try:
        return int((games.parent / "config" / "kiosk-version").read_text().strip())
    except (OSError, ValueError):
        return None


def check_kit(folder, html):
    """Return the defects of the kit copy and the script order of a game that uses the kit."""
    if not any(folder.glob("kit*.js")):
        return []
    defects = []
    source = folder.parent / ".kit"
    names = sorted(p.name for p in source.glob("kit*.js"))
    if sorted(KIT_ORDER) != names:
        return [f"{source} must have exactly {', '.join(KIT_ORDER)}"]
    order = list(KIT_ORDER)
    if (source / "arcade-keys.js").is_file():
        order.insert(order.index("kit.js"), "arcade-keys.js")
    for name in order:
        copy = folder / name
        if not copy.is_file():
            defects.append(f"{name} is missing; run scripts/sync-kit.sh")
        elif copy.read_bytes() != (source / name).read_bytes():
            defects.append(f"{name} is not the same as games/.kit/{name}; change the kit in games/.kit/, then run scripts/sync-kit.sh")
    for extra in sorted(p.name for p in folder.glob("kit*.js") if p.name not in names):
        defects.append(f"{extra} is not a kit file; run scripts/sync-kit.sh")
    expected = [*order, *(["sound.js"] if (folder / "sound.js").is_file() else []), "game.js"]
    scripts = [src for src in SCRIPT.findall(html) if src in expected]
    if scripts != expected:
        defects.append(f"index.html must load {', '.join(expected)} in this order")
    return defects


def main():
    root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "games")
    games = sorted(f for f in root.iterdir() if (f / "index.html").is_file() and not f.name.startswith("."))
    failed = 0
    for folder in games:
        for defect in check_game(folder):
            print(f"{folder.name}: {defect}")
            failed += 1
    print(f"{len(games)} games, {failed} defects")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
