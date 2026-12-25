# The simulated ESP8266

`public/esp/chip/v1/chip8266.pack` holds a simulated ESP8266 and its practice Wi-Fi. It runs the same program that the Arduino IDE puts on a real board. The compiler in `public/esp/v1` makes that program.

The chip is [esp8266-emulator](https://github.com/digitake/esp8266-emulator) (MIT), commit `c4c840d59b6081c01cab56c6079fc089243c294d`, with changes. It has no code of Espressif in it: the built-in ROM is written again in C.

| File | What it is |
|---|---|
| `banao.c` | Takes the place of the emulator's own `main.c`, and joins the chip to a circuit: pins, serial, SPI, I2C, analog, waiting and Wi-Fi |
| `emulator.patch` | Banao's changes to the other files: exact places where the page may listen in, resting while a program waits, SPI and serial at their real speed, and a Wi-Fi name that does not exist |
| `build.mjs` | Makes `chip8266.pack` again |
| `save.mjs` | Copies changes from the working folder back to here |

The practice Wi-Fi is that of the simulated ESP32: `tools/esp32-chip/net`. On Banao's side, `src/sim/board/esp8266.ts` joins it to the circuit, and `src/compiler/realChip.ts` fetches it.

## Making it again

It needs Git and [Zig](https://ziglang.org) 0.17.1, for its C compiler. A Zig in `.scratch/node_modules/zig/ziglang` is used first, if it is there.

```
node tools/esp32-chip/build.mjs
node tools/esp8266-chip/build.mjs
```

The first command makes the practice Wi-Fi. The second fetches the emulator into `.scratch/node_modules/esp8266/emu` and puts the changes in. A folder that is already there is used as it is. Change the chip in that folder, build, try it, and then run `node tools/esp8266-chip/save.mjs`.

When the chip changes after it was published, put it into a new folder `v2`, and change the path in `src/compiler/realChip.ts` and `build.mjs`.

## Good to know

- The functions that the chip listens to are in `CALLS_8266` in `src/compiler/elf.ts`. `banao.c` and the emulator's `net.c` count on their order.
- The practice Wi-Fi `Banao-WiFi` takes any password. Another name is not found.
- A safe page (https) needs keys and a server with a certificate. Nothing leaves the page here, so the words of the library go over a plain connection inside Banao. The browser then opens the real page over https.
- The two-wire bus moves whole bytes, at the speed of 100 kHz. The library of a real board moves the wires itself.
- In deep sleep only the clock goes on. At the end D0 gives LOW for a moment, and a wire to RST starts the board again.
- A program that breaks its stack stands still, and the watchdog starts the board again after 6 seconds.
- Time is counted at two clock cycles for each instruction, about as on a real board.
