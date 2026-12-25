# The Arduino compiler inside Banao

These files turn an Arduino sketch into a program for the ATmega328P, inside the browser. Banao did not write them. `v1` is a pinned copy; a newer copy goes into a new folder, so saved copies in browsers stay correct.

Everything below was read from the files themselves: their comments, the text inside the binaries and the packed headers. Where a file does not say something, this page says so.

## Parts

| File | What it is | Licence stated in the file |
|---|---|---|
| `compiler.js` | Runs the tools in order. **Changed by Banao**, see below | None in the file; GPL-3.0 for the project it comes from |
| `preprocess.js` | Arduino sketch preparation, "ported from arduino-cli 1.1.1" | GPL-3.0 (first line of the file) |
| `cc1plus.wasm`, `cc1plus.mjs` | The C++ compiler of avr-gcc 7.3.0 | The binary has no licence text. Its packed headers name the GNU GPL |
| `as.wasm`, `ld.wasm`, `objcopy.wasm` and their `.mjs` | Assembler, linker and converter of GNU Binutils 2.26.20160125 | GPL version 3 or later |
| `ctags.wasm`, `ctags.mjs` | Exuberant Ctags, copyright 1996-2009 | GNU GPL; the text found names no version |
| All `.mjs` files | Loaders made by Emscripten | None stated |
| `sysroot.bin.gz`: `/hw`, `/megaavr`, `/core` | Arduino core and board files, headers and compiled | LGPL 2.1 or later in the core headers read. `variants/uno2018/timers.h` and `variant.c` state none |
| `sysroot.bin.gz`: `/tc/avr` | avr-libc headers and compiled libraries | Redistribution terms with a copyright notice (BSD style), read in `avr/io.h` |
| `sysroot.bin.gz`: `/tc/lib/gcc` | GCC's own headers and compiled support library | GNU GPL, read in `stddef.h` |
| `libs/libs.json` | List of libraries and their headers. It names more libraries than are here | None stated |

## Libraries in `libs`

Each one holds headers and code already compiled for the Uno.

| Library | Licence stated in its headers |
|---|---|
| Servo | LGPL 2.1 or later. The `stm32f4` and `xmc` headers are MIT. Four headers for other boards state none |
| Wire | LGPL 2.1 or later |
| DHT sensor library | MIT |
| Adafruit Unified Sensor | Apache 2.0 |

## What Banao changed

`v1/compiler.js`, 23 December 2026:

- `compile()` also returns the linked ELF file (`elf`). Banao reads the line numbers in it to show which line of the sketch is running.
- Two more boards, `esp32` and `esp8266`. They are built with the Uno's tools and core, plus a header written by Banao (`src/compiler/headers/esp.ts`), for Banao's own stand-in chip. They do not make programs for real ESP boards.
- Header files given beside the sketch can be included with `< >`.
- `compile()` takes `own`: libraries that a student added. Their files are compiled with the sketch, and the results are kept until the page closes. (25 December 2026)
- `compile()` takes an `onStep` function and tells it when each step begins, for the picture shown after Run.

 A comment at the top of the file says the same. The checksum of the file before the change was `38554a686497e31a71406ddda103c7ce868e4b874b5e3f34a8b0723fd89c1a22`; `SHA256SUMS` holds the new one. No other file was changed.

`SHA256SUMS` covers `compiler.js`, the five `.wasm` files and `sysroot.bin.gz`. It does not cover the `.mjs` files, `preprocess.js` or `libs`. To check: `sha256sum -c SHA256SUMS` inside `v1`.

## Source code

This copy was downloaded on 23 December 2026 from `https://edrys-labs.github.io/avr-gcc-wasm/v1/`, which is published by the project https://github.com/edrys-labs/avr-gcc-wasm (GPL-3.0).

The source, patches and build steps for these files are in that project at commit `8b3c08ab4cffdf85782027c8d545841fbd39e847`, the newest on its main branch on that day:
https://github.com/edrys-labs/avr-gcc-wasm/tree/8b3c08ab4cffdf85782027c8d545841fbd39e847

`fetch.sh`, `build.sh`, `build-all.sh` and `Dockerfile` get the original source of each tool and build it. `arduino/libraries.txt` names the library versions. The only change made by Banao is in `v1/compiler.js`, whose source is the file itself.
