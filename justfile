# Vibe Arcade: build the SD card image, test it in a VM, flash it.

# List the recipes.
default:
    @just --list

# Build out/gamepi.img (the first build downloads the OS and takes some minutes).
build:
    scripts/build-image.sh

# Erase an SD card and write the image and the site settings, for example: just flash /dev/sdb
flash device: build
    scripts/flash.sh {{device}}

# Put the games on a mounted USB drive, for example: just usb /run/media/$USER/DRIVE
usb folder:
    scripts/usb-games.sh {{folder}}

# Put the games on a kiosk SD card without a new flash, for example: just card-games /dev/sdb
card-games device:
    scripts/card-games.sh {{device}}

# Put the games on a Pi that is on the network, for example: just push-games gamepi.local
push-games host:
    scripts/push-games.sh {{host}}

# Examine each game in games/ against docs/game-standard.md, and test the game kit.
check:
    scripts/check-games.py
    for f in games/.kit/*.js games/*/*.js; do node --check "$f"; done
    node --test games/.kit/tests/*.test.mjs games/*/tests/*.test.mjs
    for f in scripts/*.sh; do bash -n "$f"; done
    python3 -m py_compile rootfs/opt/arcade/bin/arcade-server rootfs/opt/arcade/bin/arcade_pads.py scripts/check-games.py
    for f in rootfs/opt/arcade/selector/*.js rootfs/opt/arcade/selector/js/*.js rootfs/opt/arcade/selector/ui/*.js; do node --check "$f"; done

# Run the slow tests of the games (games/*/tests/*.slow.mjs), for example the proof that every course of Rooftop Dash can be run (about 50 s).
check-slow:
    node --test games/*/tests/*.slow.mjs

# Copy the game kit from games/.kit/ into each game folder.
kit:
    scripts/sync-kit.sh

# Measure the songs and effects of each game against docs/sound-and-feel.md, for example: just measure-audio pad-test
measure-audio *args:
    node scripts/measure-audio.mjs {{args}}

# Render the songs of each game to WAV files in out/audio/ to listen to them (--effects: the effects too), for example: just render-audio rooftop-dash
render-audio *args:
    node scripts/render-audio.mjs {{args}}

# Open each game in Chromium and Firefox, join by keyboard, and check that the round starts (needs Playwright; not in just check)
smoke *args:
    node scripts/smoke-games.mjs {{args}}

# Run the selector and the games on this computer at http://localhost:8080/
dev:
    ARCADE_ROOT=rootfs/opt/arcade ARCADE_CONFIG=config ARCADE_GAMES=games ARCADE_RUN=out/run ARCADE_STATE=out/state python3 rootfs/opt/arcade/bin/arcade-server

# Copy the player order that was set on the Pi into this repo, for example: just players gamepi.local
players host:
    ssh pi@{{host}} 'cat /var/lib/arcade/players.json' > config/players.json
    @cat config/players.json

# Make the test machine from the built image.
vm-prepare: build
    scripts/vm.sh prepare

# Start the test machine (SSH: just vm-ssh).
vm-start:
    scripts/vm.sh start

# Stop the test machine.
vm-stop:
    scripts/vm.sh stop

# Save a screenshot of the test machine, for example: just vm-shot out/vm/screen.png
vm-shot file:
    scripts/vm.sh shot {{file}}

# Run a command in the test machine, or open a shell.
vm-ssh *command:
    scripts/vm.sh ssh {{command}}
