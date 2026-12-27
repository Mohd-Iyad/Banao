# The simulated ESP32, ESP32-S3 and ESP32-C3

`public/esp/chip/v2/chip.pack` holds a simulated ESP32 and what a real one has in it before a program: its built-in ROM, the bootloader, the table of parts and the file that says where the program starts. It runs the same program that the Arduino IDE puts on a real board. The compiler in `public/esp/v1` makes that program. `chip-esp32s3.pack` and `chip-esp32c3.pack` beside it are the same for the ESP32-S3 and the ESP32-C3.

The chip is [esp32sim](https://github.com/mikroverk/esp32sim) (MIT), commit `8c40715c6dab566327b8f96c13f387eb8a11d57c`, with changes.

| File | What it is |
|---|---|
| `esp32sim.patch` | Banao's changes to esp32sim: pull-up resistors on every pin, voltages from outside, a warning when the stack is full, places where the page may listen in, exact waiting, and less work for the browser: faster memory, and only code that runs often is compiled. Also light sleep, waking by several pins or a touch, touch interrupts, sound out over I2S, and motor timers on the pins |
| `src/lib.rs`, `Cargo.toml` | The part that joins the chip to a circuit: pins, PWM, serial, SPI, I2C, analog, light strips, Wi-Fi, sound and Bluetooth |
| `src/page.rs` | What the board talks to over Wi-Fi: the page |
| `new/` | The same part for the ESP32-S3 and ESP32-C3: `src/lib.rs` for both, `src/s3.rs` and `src/c3.rs` for what differs. It has no Bluetooth, sound, touch pins, ESP-NOW and answering on I2C |
| `net/` | The same practice Wi-Fi alone, for the simulated ESP8266 |
| `files.mjs` | Which file goes where |
| `build.mjs` | Makes the three chips again |
| `pack.mjs` | Puts the five files together. `build.mjs` calls it |
| `save.mjs` | Copies changes from the working folder back to here |

On Banao's side, `src/sim/board/esp32.ts` joins it to the circuit, `src/sim/board/peers.ts` is what it talks to over Wi-Fi, and `src/compiler/realChip.ts` fetches it.

## Making it again

It needs Git and [Rust](https://rustup.rs) with the target `wasm32-unknown-unknown`, version 1.100.1. A Rust in `.scratch/node_modules/rust` is used first, if it is there.

```
node tools/esp32-chip/build.mjs
```

The first time, this fetches esp32sim into `.scratch/node_modules/esp/esp32sim` and puts the changes in. A folder that is already there is used as it is. Change the chip in that folder, build, try it, and then run `node tools/esp32-chip/save.mjs`.

When the chip changes after it was published, put it into a new folder `v2`, and change the path in `src/compiler/realChip.ts` and `pack.mjs`.

## Good to know

- The functions that the page listens to are in `CALLS` in `src/compiler/elf.ts`. `src/lib.rs` counts on their order.
- Bluetooth LE: the program talks to its radio through a few functions, `BLE` in `src/compiler/elf.ts`, and the chip answers in place of the radio. Bluetooth serial goes one step higher: the functions of the class BluetoothSerial are in `CALLS` too. `src/sim/phone.ts` is the phone.
- The practice Wi-Fi `Banao-WiFi` takes any password: the chip puts the right one in its place.
- A safe page (https) needs keys and a server with a certificate. Nothing leaves the page here, so the safe part of the library is skipped, and its words go over a plain connection inside Banao. The browser then opens the real page over https.
- The other four files are the same for every program. The ROM is `esp32_rev300_rom.elf` from [esp-rom-elfs](https://github.com/espressif/esp-rom-elfs), release 20260528. The two newer chips have the ROM of their own from there. The rest comes from the Arduino core for the ESP32. `build.mjs` takes them from the pack that is there, and compares their checksums.
