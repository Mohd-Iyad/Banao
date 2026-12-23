# Banao Simulator Implementation Plan

> **For agentic workers:** the owner asked for this to be built without waiting for more input, using parallel agents. Each task owns its files; nobody else edits them. Do not commit: the lead checks and commits.

**Goal:** The whole Banao simulator, stages 1 and 2 of `design.md`: wire a circuit, run real Arduino C++ on it, learn from nine lessons and five challenges, and use an advanced workbench.

**Architecture:** One plain-data `Project` is the source of truth. The page (Preact and signals) edits it. A worker runs the compiled program on avr8js together with our own circuit engine and sends a `Frame` about 30 times a second. A second worker compiles the code with avr-gcc in WebAssembly.

**Tech stack:** TypeScript, Vite, Preact, SVG, Three.js, CodeMirror 6, avr8js, avr-gcc-wasm, Blender, Vitest, playwright-core with the installed Edge (`channel: 'msedge'`).

**Spec:** `design.md` (read sections 1 to 6 and 16 before starting). **Look:** `mockup/index.html`, `mockup/parts.js` and http://localhost:4792/. The owner loves that look: match it, do not redesign it.

## Global constraints

- Users are students in grades 5 to 10 with weak computer skills. Plain, short words. Sentence case. No jargon without explaining it.
- Every instruction points at the exact button, pin, hole or line. Messages appear beside the thing clicked. Related things stay together.
- Never use the Arduino logo or any other company's logo, or copy artwork, code or text from other simulators. The word "Arduino" only describes compatibility. The board is the "Uno-compatible board".
- Never show a made-up number. If the circuit cannot be solved, say so and pause.
- Colours only from `src/styles/tokens.css`. Danger red only for errors and damage. A line is only ever a wire, the Guide Wire or a border.
- Text at least 13 px, lesson text 16, controls 15 and 36 px high, code 14. WCAG AA contrast. Full keyboard use. Visible focus. Reduced motion respected.
- Works at 1366x720 and 1920x1080 in Chrome, Edge and Firefox. Phones see "This site works only on desktop".
- First download at most 5 MB compressed, compiler at most 6.5 MB, Advanced at most 1 MB. No requests to other sites.
- 1 unit = one breadboard hole spacing; drawings use 10 SVG units per hole. Pin ids are the ones in `src/parts/*.ts`.
- `npx tsc --noEmit` stays clean. Tests go in `tests/<area>/`.

## Contracts (already in the code; the lead changes them, others ask)

`src/model/types.ts`, `src/model/geometry.ts`, `src/model/nets.ts`, `src/parts/def.ts`, `src/sim/protocol.ts`, `src/sim/circuit/types.ts`, `src/sim/board/types.ts`, `src/compiler/types.ts`, `src/lessons/types.ts`, `src/app/store.ts`, `src/app/bridge.ts`.

## Pin ids

| Type | Pins |
|---|---|
| `uno` | `0`..`13`, `A0`..`A5`, `5V`, `3V3`, `VIN`, `GND.1`, `GND.2`, `GND.3`, `AREF`, `IOREF`, `RESET` |
| `esp32` (30 pins) | `1`..`5`, `12`..`19`, `21`..`23`, `25`..`27`, `32`..`36`, `39`, `3V3`, `VIN`, `EN`, `GND.1`, `GND.2` |
| `esp8266` (NodeMCU) | `D0`..`D8`, `A0`, `RX`, `TX`, `3V3`, `3V3.2`, `3V3.3`, `VIN`, `EN`, `RST`, `GND.1`..`GND.4`, `CLK`, `CMD`, `SD0`..`SD3`, `RSV.1`, `RSV.2` |
| `breadboard` | `a1`..`j30`; rails `tp1`..`tp25` (top +), `tn1`.. (top -), `bn1`.. , `bp1`.. (bottom) |
| `led` | `A`, `K` · `rgbled` `R`, `K`, `G`, `B` |
| `resistor`, `capacitor`, `inductor` | `1`, `2` · `diode` `A`, `K` · `ecap` `+`, `-` |
| `button` | `1a`, `1b`, `2a`, `2b` (1a-1b joined, 2a-2b joined) |
| `potentiometer` | `VCC`, `SIG`, `GND` |
| `ldr` (module) | `VCC`, `GND`, `DO`, `AO` · `ir` `VCC`, `GND`, `OUT` |
| `buzzer` (passive, or active with `kind`) | `+`, `-` · `servo` `GND`, `V+`, `SIG` |
| `hcsr04` | `VCC`, `TRIG`, `ECHO`, `GND` · `dht11` (3-pin module) `VCC`, `DATA`, `GND` |
| `battery9v`, `motor` | `+`, `-` · `supply` (bench supply) `+`, `-` |
| `npn`, `pnp` | `C`, `B`, `E` · `nmos`, `pmos` `G`, `D`, `S` · `opamp` (8-pin dual) `1OUT`,`1IN-`,`1IN+`,`V-`,`2IN+`,`2IN-`,`2OUT`,`V+` |
| `relay` (module) | `VCC`, `GND`, `IN`, `COM`, `NO`, `NC` |
| `lcd1602` (I2C, address 0x27) | `GND`, `VCC`, `SDA`, `SCL` |
| `oled` (I2C, address 0x3C) | `GND`, `VCC`, `SCL`, `SDA` |
| `sevenseg` | `A`..`G`, `DP`, `COM.1`, `COM.2` (joined) |
| `pir` | `VCC`, `OUT`, `GND` · `soil` `GND`, `VCC`, `AO` · `lm35` `VCC`, `OUT`, `GND` |
| `gas` | `VCC`, `GND`, `DO`, `AO` · `switch` `1`, `2`, `3` |
| `l298n` | `12V`, `GND`, `5V`, `ENA`, `IN1`..`IN4`, `ENB`, `OUT1`..`OUT4` |

## Part state keys (simulation -> drawing, 3D, checks)

`led` `bright` 0..1, `broken` · `rgbled` `r`,`g`,`b`,`broken` · `button` `down` · `potentiometer` `turn` · `buzzer` `hz`,`loud` · `servo` `angle` · `hcsr04` `cm` · `dht11` `temp`,`hum` · `ldr` `light`,`on` · `ir` `near`,`on` · `motor` `rpm`,`angle` · `relay` `on` · `supply` `volts`,`amps`,`limiting` · `uno` `on`,`L`,`TX`,`RX`,`broken` · `esp32`, `esp8266` `on`,`L`,`broken` · `lcd1602` `text`,`glyphs`,`light` · `sevenseg` `a`..`g`,`dp` · `pir` `move`,`on` · `soil` `wet` · `lm35` `temp` · `gas` `gas`,`on` · `switch` `right` · `l298n` `on` · any damaged part `broken: true`.

Controls: `potentiometer.turn`, `button.down`, `ldr.light`, `ldr.level`, `hcsr04.cm` (0 = nothing), `dht11.temp`, `dht11.hum`, `ir.near`, `supply.volts`, `supply.limit`, `supply.on`, `pir.move`, `soil.wet`, `lm35.temp`, `gas.gas`, `gas.level`, `switch.right`.

## Tasks

- [ ] **A. Compiler** `src/compiler/*`, `public/compiler/*`, `tools/precompile.ts`, `public/programs/*`, `tests/compiler/*`. `compile(code)`, `preloadCompiler()`, progress in `store.compiler`, plain-words problems with safe fixes, code line map from debug information, ready-made programs for lesson code. Proof: Blink, Servo+DHT, 25 typical student mistakes.
- [ ] **B. Board** `src/sim/board/*`, `tests/board/*`. avr8js Uno behind `Board`. Proof: blink timing, PWM at 490 and 980 Hz, `analogRead` asks at the exact cycle, `Serial` both ways, `millis`, `tone` within 1%, `pulseIn`, Servo pulses, pin change exactness, real time or better.
- [ ] **C. Circuit engine** `src/sim/circuit/*`, `tests/circuit/*`. Proof: textbook circuits within 5% or 20 mV, RC and RL curves, diode clamp, MOSFET switch, motor with and without flyback diode, 200 random circuits with no freeze or invalid number, speed.
- [ ] **D. Parts and 2D drawings** `src/parts/*.ts` (not models). All types above. Proof: every pin on the grid, a page showing all of them, no logos.
- [ ] **E. Wiring editor** `src/editor/*`, `tests/editor/*`. Place, snap, wire, bend, move, rotate, undo, copy, keyboard, From/To boxes, hover, current dots, faults beside parts, controls on parts. Fills `canvasBridge`.
- [ ] **F. 3D** `tools/blender/*`, `public/models/*`, `src/view3d/*`. One GLB per part, built from the same positions as D. Live wires, lights, knob, servo, motor.
- [ ] **G. App shell, lessons page, lesson panel, guide** `src/app/*` (not store and bridge), `src/guide/*`, `src/lessons/*` (not types and data), `src/styles/*`, `index.html`. Fills nothing, uses both bridges.
- [ ] **H. Code and serial** `src/code/*`. CodeMirror, problems beside lines, running line, slow motion trail, serial monitor, graph, input box. Fills `codeBridge`.
- [ ] **I. Simulation** `src/sim/world.ts`, `worker.ts`, `client.ts`, `faults.ts`, `src/parts/models/*`, `tests/sim/*`. Joins B, C and the parts. Proof: every part model, timed parts to the limits in design section 10, all faults, hidden checks.
- [ ] **J. Saving and files** `src/save/*`, `tests/save/*`, `public/sw.js`. Autosave, My projects, export, open, hostile files, offline, "Prepare for workshop".
- [ ] **K. Instruments** `src/instruments/*`. Power supply panel, multimeter, oscilloscope, schematic, inputs panel, problems list.
- [ ] **L. Lessons** `src/lessons/data/*`, `tests/lessons/*`. Nine lessons, five challenges, then the stage 2 lessons. Proof: every model answer passes, every broken start fails, nothing is asked before it is taught.
- [ ] **M. Stand-out features** Hide a fault, Build it for real. `src/extras/*`.
- [ ] **N. Final checks** student walk-through, keyboard, contrast, weight, speed, originality list, README, licence, credits.

## Review focus

1. A student edits code, clicks Run before the compiler has arrived: progress shows beside Run and it runs by itself when ready.
2. A sketch with no `delay` that prints constantly: the page stays smooth and the serial text is capped.
3. Two wires short 5V to GND: a clear message, no freeze, no made-up reading.
4. Deleting the breadboard while parts are plugged in: parts become loose, nothing disappears, one undo brings it all back.
5. Opening a damaged, hostile or newer `.banao` file: current work is untouched and the message says what is wrong.
