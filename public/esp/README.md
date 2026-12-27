# The compiler of the real ESP boards

These files turn a sketch into a program for a real ESP32, ESP8266, ESP32-S3 or ESP32-C3, inside the browser. Banao uses them on the page **Build it for real**: a button checks if the code fits the real board, and with **Run on a simulated ESP32** (or another of the four) they build the program for that chip. Without that choice the simulation does not use them. Nothing is sent to a board.

They are downloaded only when somebody asks for one of the two. The first check needs about 10 MB for the ESP32, 6 MB for the ESP8266, 9 MB for the ESP32-S3 and 11 MB for the ESP32-C3. The browser keeps them.

Banao wrote only a small part. `v1` is a pinned copy; a newer one goes into a new folder, so saved copies in browsers stay correct.

## Files in `v1`

| File | What it is |
|---|---|
| `worker.js` | [arduino-wasm](https://github.com/hfg-protolab/arduino-wasm) (MIT) and `tools/esp/worker.js` of Banao |
| `tool.js` | Runs one tool, then ends |
| `unpack.js` | Fetches and unpacks files with the Brotli decoder of Google (MIT), then ends |
| `*.pack` | GCC and GNU Binutils as WebAssembly, the Arduino cores, ESP-IDF and the libraries. Packed with Brotli. Those with `esp32s3` or `esp32c3` in their name are only for that board |
| `LICENCES.txt` | Every part with its version, its source and its licence text |
| `SHA256SUMS` | To check: `sha256sum -c SHA256SUMS` inside `v1` |

The folder `chip` holds the simulated ESP32 (`chip.pack`), ESP32-S3 (`chip-esp32s3.pack`) and ESP32-C3 (`chip-esp32c3.pack`), up to 1 MB each, and the simulated ESP8266 (`chip8266.pack`, 0.1 MB). Their licences are in `chip/LICENCES.txt`. `tools/esp32-chip` and `tools/esp8266-chip` in the repository of Banao make them again.

The folder `python` holds the official files of MicroPython 1.29.0 for the ESP32, ESP32-S3 and ESP32-C3, unchanged and packed smaller (1.1 to 1.2 MB each). One comes at the first Run of a program in Python, with the simulated board but without the compiler. Their licences are in `python/LICENCES.txt`. `tools/micropython` makes them again.

The board for the ESP32 is DOIT ESP32 DEVKIT V1, for the ESP8266 NodeMCU 1.0. The two newer ones are the DevKits of Espressif: ESP32-S3-DevKitC-1 and ESP32-C3-DevKitM-1.

## What Banao changed

- `arduino-wasm`: each tool, the linker too, runs in a worker of its own, so its memory is free at once, and unpacked files are handed over without being copied. `tools/esp/build.mjs` makes these changes.
- Headers and object files that no usual sketch needs are left out or are in packs of their own. The programs stay the same, byte for byte, as with the full download. This was compared for 275 sketches: 272 are the same, and three use Banao's own `LiquidCrystal_I2C.h`, see below.
- Not here: the C compiler (sketches are C++), the parts for Matter, Zigbee, cameras and speech, and the largest fonts of U8g2, mostly Chinese and Korean.
- The ESP32-S3 has the library ESP32Servo in version 6.0.0, unchanged. With version 3.2.1, which arduino-wasm brings, a program with a servo hangs on the simulated board. By its code (it reads one place before a list) a real one does too; this was not tried on one.
- `LedControl.h` includes `<pgmspace.h>` in place of `<avr/pgmspace.h>`, which the ESP32 does not have.
- `LiquidCrystal_I2C.h` and `NewPing.h` are not the well-known ones. Banao wrote its own, with the same words, because the licences of those two are missing or do not allow changed copies.

## Source code

The compilers are GPL-3.0-or-later. Their exact sources, patches and build steps are in arduino-wasm at commit `563b6bb857118ac8216e23e027cd2916263f8f5d`:
https://github.com/hfg-protolab/arduino-wasm/tree/563b6bb857118ac8216e23e027cd2916263f8f5d/toolchains

`tools/esp` in the repository of Banao makes this folder again, and its README says how.
