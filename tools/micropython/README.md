# MicroPython for the simulated ESP32, ESP32-S3 and ESP32-C3

`node tools/micropython/build.mjs` fetches the official file of MicroPython for each board, checks it, and packs it as `public/esp/python/v1/<board>.pack`. Nothing in them is changed.

## Another version

1. Change `VERSION` and the checksums in `build.mjs`, and the folder `v1` to `v2` there and in `src/python/firmware.ts`, so saved copies in browsers stay correct. Change the version in `public/esp/python/LICENCES.txt` and `public/esp/README.md`.
2. Find the four addresses of each board in `CALLS_AT` (`src/python/firmware.ts`) again. The file has no names in it. They were found by running small programs on the simulated chip and writing down which functions the chip enters (`call8` and `callx8`; on the ESP32-C3 `jal` and `jalr`) with which arguments:
   - the settings of the Wi-Fi: the function that gets a block with the name and the password during `connect("name", "password")`
   - `esp_timer_get_time`: called once for each `time.ticks_us()`
   - the function behind `time.ticks_ms()`: called once for each one, and by nothing else in a loop with only that
   - `gpio_get_level`: called once for each `Pin.value()`, with the number of the pin
   Without the first, only the practice Wi-Fi's own password would work. Without the others, a program that waits keeps the computer busy.
3. Run `npx vitest run tests/python`.
