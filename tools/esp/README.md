# Making `public/esp` again

`node tools/esp/build.mjs` makes `public/esp/v1` (about four minutes on 12 cores). When something in it changes after it was published, make a new folder `v2` and change the path in `src/compiler/real.ts`.

Before the first time, put these into `.scratch/node_modules/esp`, or into another folder named by `BANAO_ESP`. (Inside a folder called `node_modules`, Vite does not watch its many thousand files.)

| Folder | What | From |
|---|---|---|
| `aw` | arduino-wasm, commit `563b6bb857118ac8216e23e027cd2916263f8f5d` | https://github.com/hfg-protolab/arduino-wasm |
| `pack` | Its release `pack-2026.12.14`, unpacked | the same page, under Releases |
| `brotli` | `js/decode.js` and `LICENSE` of version 1.1.0 | https://github.com/google/brotli |
| `libraries/<folder>` | Each library in `libraries.json`, unpacked. Compare the checksum first | the `url` in that file |

It also needs the ESP32 boards of the Arduino IDE (version 3.3.3), for `objcopy` and `nm`: `esp-x32`, and `esp-rv32` for the ESP32-C3.

## The ESP32-S3 and ESP32-C3

- Each has a list of files of its own, and packs with its name in front, so nobody downloads them for another board.
- `ONLY=esp32-s3 node tools/esp/build.mjs` makes only that board again and keeps the rest. `ONLY=esp32-c3` does the same for the other.
- The ESP32-S3 gets ESP32Servo 6.0.0 in place of the 3.2.1 of arduino-wasm: the old one hangs on that board. `LIBS` in `libs.mjs` says which library is made for which board.

## The scripts

| Script | What it does |
|---|---|
| `libs.mjs` | Compiles the extra libraries once per board. `KEEP_LIBS=1` skips this |
| `collect.mjs` | Compiles one small sketch per library, and writes down which files it needs |
| `reach.mjs` | Finds what the linker can never ask for |
| `pack.mjs` | Puts everything into packs: what every program needs, then one for each library |
| `licences.mjs` | Collects the licence texts |
| `worker.js`, `tool.js`, `unpack.js` | Run in the browser |

The simulated ESP32 in `public/esp/chip` has its own folder, `tools/esp32-chip`.
