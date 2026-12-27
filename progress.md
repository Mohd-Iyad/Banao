# Banao: progress

Last updated: 25 December 2026, version 1.5.3.
This file says what is built, what is left and what changed. [design.md](design.md) says what Banao should be.

**How to read the lists**

- [x] built, and backed by tests or by trying it in the app
- [ ] not done, or only partly done. The text says which.

## At a glance

| | Now |
|---|---|
| Version | 1.5.3. It stays the same until the owner asks for a new one: see [Waiting for the next version](#waiting-for-the-next-version) |
| Lessons | 25, in 4 groups, and 5 challenges |
| Boards | Uno-compatible, Nano-compatible, Mega-compatible, ESP32, ESP8266. ESP32-S3 and ESP32-C3 wait for the next version |
| Parts | 109, counting the boards and the breadboards. 11 of them are in the Digital lab. Each has a drawing and a 3D model |
| Example circuits | 63 |
| Type check and build | Pass, on version 1.5.3 |
| Tests | All 4,821 pass on version 1.5.3. 49 more are always skipped. On the simulated chips, 10 tests on the ESP32 and 3 on the ESP8266 still differ from the stand-in |
| Online for students | https://iyadlabs.hubzero.in/projects/banao/live/ |

## Waiting for the next version

The owner decides when the version number goes up. Until then updates are committed on the owner's computer, not pushed, and written here in words for users. When the owner asks for the new version, this whole list becomes its entry in `src/app/Versions.tsx`, the number goes up in `package.json` and `package-lock.json`, everything is pushed together, and the list starts empty again.

- The simulated ESP32 is much lighter while a program waits: for text at the serial port, with `millis()`, with `yield()` or for a pulse. Such programs ran slower than real life on many computers.
- The simulated ESP32 and ESP8266 use the SPI mode and bit order that the program sets. Before, they always sent in mode 0, and the ESP32 always with the highest bit first. The clock also rests at the right level before the first byte.
- **Needs the owner's yes before it goes out**, because design.md says one board at a time: two boards in one circuit on the workbench, each with its own code, serial monitor and Run line. They can talk over wires with pins, Serial, SoftwareSerial and I2C (`Wire.begin(8)`, `onReceive`, `onRequest`), and SPI (`SPI.transfer` on one board, `SPI.attachInterrupt()` or `SPDR` on the other; an ESP board can send but not answer). Both boards may be an ESP32 or ESP8266, and then ESP-NOW works between them, in both directions. On Wi-Fi the second one is 192.168.1.51: one board can open the web page of the other, and both can talk over MQTT. Two new examples: Two boards talk, and Light without a wire.
- **Needs the owner's yes before it goes out**: the ESP32 can be programmed in Python. A choice above the code changes between C++ and Python. It is the official MicroPython on the simulated ESP32, with suggestions, help for words, mistakes in plain words at their line, the Python prompt on the Serial monitor, Wi-Fi, web pages, and libraries for the screens, the distance sensor, the number display and the weather sensor. Three new examples. Run needs 2 MB the first time and no compiler. The folder `esp` on the server grows by 1.2 MB, to about 39 of its 40 MB
- **Needs the owner's yes before it goes out**, because it needs more room on the server: two new boards, ESP32-S3 and ESP32-C3, each with its own pins, colour light, real compiler and simulated chip, in C++ and Python. Two new examples. The files of the two together are 56 MB, so `tools/check-build.ts` has a limit of 60 MB for them, beside the 40 MB for the older boards. A student downloads only those of the board in the circuit, about 10 MB for the S3 and 12 MB for the C3. Not there yet: Bluetooth, sound, touch pins, ESP-NOW, and answering on I2C. The drawings and 3D models follow the old style; Iyad may want to look at them.
- On the simulated ESP32, a wire that several parts pull down (open drain) can be read while it is let go, and light sticks get their first colour right the first time.
- **Needs the owner's yes before it goes out**, because it changes classes and lessons: a teacher's own task can check itself. The teacher adds the finished circuit, and Banao tells each student if their circuit does the same, and what is still different. It works with C++ on every board; circuits in Python are refused with the reason.

The last list became version 1.5.3.

## Planned

[plan.md](plan.md) is the plan for the Digital lab and a better experience. The owner said yes to **A1 only**, on 25 December 2026. A2 waits for the owner and for a test on a school computer. The owner also asked for a light engine: see "Engine efficiency and load" in section 4 of the plan.

**A1 is built, tested and pushed as version 1.5.2**, on 25 December 2026. The Digital lab is free for everybody: the owner decided this on the same day.

## In progress now

Updated at every step. Last change: 24 December 2026, 03:20.

| What | Who | State |
|---|---|---|
| Challenges show what students can type | Claude, for Mohammed Iyad | Done in 0.4.3 |
| Browse examples on the empty table. Written goals | Claude, for Mohammed Iyad | Done in 0.4.3 |
| Hide a fault must not give the answer away | Sallu-k | Done in 0.4.2 |
| Rotary encoder, DHT22, touch, sound, flame and rain sensors | Claude helper | Done in 0.5.0 |
| 74HC595 chip, SD card, lessons 19 (UART) and 20 (SPI) | Claude helper | Done in 0.5.0 |
| Lessons 21 to 25: interrupts, timers, EEPROM, two projects with an unseen fault | Claude helper | Done in 0.5.0 |
| Signal generator and logic analyser | Claude helper | Done in 0.5.0 |
| List of authors and licences, logo check, size check in the build | Claude helper | Done in 0.5.0 |
| Nano and Mega boards | Claude helper | Done in 0.5.0 |
| Ready-made programs for the example circuits | Claude, for Mohammed Iyad | Done in 0.5.0 |
| Clock alarms, and the pins SQW, IRQ and INT | Claude helper | Done in 0.5.0 |
| Scripted student walk-through of all 25 lessons and 5 challenges | Claude, for Mohammed Iyad | Done in 0.5.0 |
| Web pages for the ESP boards: opening them and serving them | Claude, for Mohammed Iyad | Done in 0.6.0 |
| MQTT messages, pasted pages, and a warning when memory is full | Claude, for Mohammed Iyad | Done in 0.7.0 |
| Share links, organiser page with plan and answers, certificate | Claude, for Mohammed Iyad | Done in 0.8.0 |
| Block coding | Claude helper | Done in 0.8.0 |
| 555 timer, five logic gate chips, Zener diode, 7805 and LM317 | Claude helper | Done in 0.8.0 |
| Live classes: one link for the group, and the organiser sees where each student is | Claude, for Mohammed Iyad | Built and tried with one organiser and four students in Edge, with a practice database. It shows on the live site as soon as the owner connects a database |
| The 32K pin, files on the SD card after Stop, 36 servos on the Mega | Claude, for Mohammed Iyad | Done in 0.6.0 |

Sallu-k: please leave the rows above to us, so nothing is built twice.

## Checklist against design.md

### Opening and lessons (section 5)

- [x] Loading screen with real progress
- [x] Home page with the logo in the middle, parts around it and "Let's build"
- [x] Workshop and Advanced as two separate pages, opened only from the home page
- [x] Workshop page with one button for the next lesson, then all lessons with the joining wire, a gap before the challenges, and ticks for that tab only
- [x] Lessons 1 to 9 and the five challenges (stage 1)
- [x] Lessons 10 to 14: two things at once, motor switch, flyback diode, motor speed, relay (stage 2)
- [x] Lessons 15 to 18: screen, motion alarm, ESP32, Wi-Fi (stage 3)
- [x] Eight steps in every lesson, teaching before challenging
- [x] The five challenges also explain their code, then change it in small steps, before asking for something new
- [x] The page points at the exact button, pin, hole or line
- [x] Lessons 19 to 25: Serial, shift register, interrupts, timers, memory, and two projects with an unseen fault
- [x] A scripted student plays all 25 lessons and 5 challenges with the mouse and keyboard, from the first step to the last [tests/browser/lessons.mjs]

### Workspace (section 5)

- [x] 2D wiring: place, snap, wire, bend, move, rotate, undo, copy, and use by keyboard
- [x] 3D view of the same circuit and the same board
- [x] Code box with plain-words mistakes, suggestions and **Reset code**
- [x] Serial monitor and graph
- [x] Run shows its steps: read, check and build, add libraries, start
- [x] **Show all mistakes in the code** (asked for by the owner). Banao repairs each mistake in a hidden copy, compiles that copy and looks again. A missing } can still hide an else without its if, and a box made without a name can hide one unknown word. They show on the next Run
- [x] A panel beside the circuit for every sensor, knob and button while the code runs, in both views
- [x] An object to drag in front of the infrared, motion and distance sensors
- [x] The page highlights a part's own outline
- [x] Running speed: 2x, 1.5x, 1x, 1/10, 1/100 and line by line
- [x] Faults explained beside the part
- [x] Buzzer sound, with a button to switch it off
- [x] Empty table: **Start with Blink**, **Browse examples** and **Open a file**

### Advanced mode (sections 5 and 10)

- [x] Power supply, multimeter, two-channel oscilloscope, circuit diagram
- [x] Motor, relay, 9 V battery, MOSFETs, transistors, diode, capacitors, inductor, op-amp
- [x] Two screens, number display, motor driver, slide switch, and motion, soil, gas and LM35 sensors
- [x] Keypad, remote control, 16-pin screen, colour lights, dot display, stepper motor and Bluetooth module
- [x] Joystick, 4-digit number display, clock module, card reader with a card and a tag, and tilt sensor
- [x] ESP32 and ESP8266 on a stand-in chip, with a practice Wi-Fi network. The limits are in design.md section 15
- [x] Libraries: Servo, DHT, Wire, EEPROM, NewPing, Bounce2, ezButton, LiquidCrystal_I2C, Adafruit_SSD1306, U8g2 and U8x8
- [x] Libraries: Keypad, Stepper, IRremote, Adafruit_NeoPixel, LedControl, LiquidCrystal, SoftwareSerial, SPI, ArduinoJson, and Serial2 on the ESP32
- [x] Libraries: RTClib, TM1637Display, MFRC522, MPU6050, Adafruit_MPU6050, FastLED and AccelStepper
- [x] Nano-compatible and Mega-compatible boards
- [x] Rotary encoder, DHT22, touch, sound, flame and rain sensors, 74HC595, SD card and signal generator
- [x] Logic analyser that reads Serial, I2C and SPI
- [x] Libraries: Encoder, SD and TimerOne
- [x] Sensors: DS18B20, BME280 and BMP280, BH1750, INA219, thermistor, Hall, heartbeat, water, shaking, force pad, GPS and scale (HX711) [src/parts/measuring.ts, src/parts/models/measuring.ts]
- [x] Slide potentiometer, 8 small switches, light ring, screen with 4 lines [src/parts/more-controls.ts]
- [x] Big stepper motor (NEMA 17), A4988, L293D, servo board (PCA9685), 74HC165, ADS1115 and Nokia 5110 screen [src/parts/drivers.ts, src/parts/models/step-driver.ts, bus-boards.ts]
- [x] Libraries: OneWire, DallasTemperature, Adafruit_BME280, Adafruit_BMP280, HX711, BH1750, Adafruit_INA219, TinyGPSPlus, Adafruit_PWMServoDriver, Adafruit_ADS1X15 and Adafruit_PCD8544. The real ones on the ESP boards, and Banao's own on the others
- [ ] Colour touch screen (ILI9341). Its library is there for the ESP boards, the part is not: 76,800 coloured dots need another way of drawing, and the way to the screen must be many times faster
- [ ] Camera (ESP32-CAM), microphone (INMP441), and two boards in one circuit
- [x] Clock alarms, and the pins SQW, IRQ and INT. The pin 32K ticks 32768 times a second when a wire is on it
- [x] ESP sketches open web pages of the real internet with HTTPClient
- [x] ESP sketches serve their own web page with WebServer, shown in Instruments, tab "Web page"
- [x] Files on the SD card stay after Stop, until another circuit is opened or the page is closed
- [x] Up to 36 servos on the Mega

### What makes Banao different (section 5)

- [x] Pointing at the exact thing
- [x] Slow motion with moving current dots
- [x] Hide a fault. During the game, warnings beside the parts, in the Problems list and in the code are hidden. Danger still shows, without its cause: hidden faults are always safe, so danger comes from the person's own changes
- [x] Build it for real: one page to print
- [x] For the ESP boards, a check with the compiler of the real board, on that page
- [x] A switch on that page, on at first: Run on a simulated ESP32 or ESP8266, with the program that a real board gets
- [x] Add a library: any Arduino library from its .zip file, on every board. It stays in the project
- [ ] Added libraries in C that a compiler for C++ refuses, such as NimBLE-Arduino, on the ESP boards. It needs a second compiler, several MB more
- [ ] Memory card on the simulated ESP32: `SD.h` works. It is slow: about 10 KB in a second on this computer
- [ ] Serial2 of an ESP32: the stand-in chip uses pins 16 and 17, a real board with today's ESP32 package uses 4 (RX) and 25 (TX). The simulated ESP32 does it like the real one
- [x] A written goal: **Extras**, then **Write a goal**. It is shown above the circuit and saved in the file

### Blocks, links and groups (section 5)

- [x] Block coding on the workbench, with the real code beside it [src/blocks, tests/blocks]
- [x] Live classes: joining, progress, asking for help, changed plans [server/, src/live, tests/live]
- [ ] The database connected on the live site, and a live class with real students
- [x] Share: one link that holds the circuit and its code [src/share]
- [x] Organiser page: choose lessons, one link, plan, answers, blank certificate [src/organise]
- [x] The organiser page opens with a code, for ten hours in that tab. `npm run codes` makes and stops codes [src/organise/access.ts, tools/codes.ts]
- [ ] Subscription for organisers: shown as not available yet. It needs a payment service and a server
- [x] Certificate for finished lessons
- [x] 555 timer, logic gates, Zener diode, 7805 and LM317, with four examples [src/parts/chips.ts, src/parts/regulators.ts, tests/sim/chips.test.ts]

### Saving and offline (sections 5 and 7)

- [x] Saving in the browser, and My projects
- [x] Export asks for a name and a type: Banao, PDF, Word or Arduino code
- [x] Open `.banao` files, with damaged and hostile files refused
- [x] Offline use and "Prepare for workshop"

### Rules and quality (sections 3, 11 and 13)

- [x] GPL-3.0 licence, public source, Credits page, README
- [x] No Arduino or other company logo. All models and drawings were looked at
- [x] A list of who made every image, model, sound and font, on the Credits page. The build fails if one is missing
- [x] A build that fails when the site gets too heavy. The first visit is 1.34 MB of the 5 MB allowed (25 December 2026)
- [x] Circuit results compared with ngspice 47: 46 circuits, 89 voltages, largest difference 1.5 mV [tests/circuit/ngspice.test.ts]
- [x] Three lessons played from start to end in Chrome 159: 1, 7 and 15
- [x] Ready-made programs for the example circuits on the Uno, so the first Run is quicker

### Only people with real classes and parts can check these

- [ ] Five students from grade 5 to 10 using it without help
- [ ] A normal classroom laptop, and classroom Wi-Fi with a full class
- [ ] A few lessons built with real parts and compared
- [ ] Lessons 17 and 18 compared with a real ESP32

Also not checked yet: Firefox, screen readers, a real printer.

## Where design.md and the app do not match

| design.md or the owner's request | The app | What to do |
|---|---|---|
| Revision 5 marks the ESP boards as the owner's request **[You]** | The owner's earlier decision was "ESP32 later" | **Owner to confirm** |

## What the owner asked Sallu-k for, and what has arrived

Sallu-k's updates contained numbers 3 and 12, and part of 11. The owner then asked Claude to build the rest, and it is in version 0.2.0.

| | Asked for | Now |
|---|---|---|
| 1 | Clicking the logo opens a home page | Done |
| 2 | A home page: logo in the centre, parts around it, a "Let's build" button, then Workshop or Advanced | Done. The parts can also be pushed around |
| 3 | Footer: licence left, version in the centre, developer right | Done on the home and workshop pages. In the workspace the left side holds the Instruments and Problems buttons |
| 4 | Clicking the version twice opens a list of versions | Done. Enter works too |
| 5 | Export asks for a name and a type: PDF, .ino, .banao or .docx | Done |
| 6 | Workshop and Advanced as separate pages, opened only from the home page | Done. There is no switch, and "Open in workbench" is gone from the lessons |
| 7 | Show a part's own outline instead of a circle round it | Done. Pins and holes keep a small ring |
| 8 | Controls must not cover the parts while running | Done, with the side panel |
| 9 | An object to move for the infrared and motion sensors, or one panel for all sensors | Done, both |
| 10 | Sensor controls that stay in the 3D view, in a side panel | Done |
| 11 | A slower compile and upload animation | Done. About 3 seconds in all, before it was about 1 |
| 12 | Faster engine | Done by Sallu-k. See "Circuit engine and speed" below |

## Everything in Sallu-k's two updates

`de900ce` changed 152 files and `3453f01` changed 38. This list was made by reading the changes.

### Boards
- New board: ESP32 (30-pin DevKit style), with its own pins, pin names and pin help [src/parts/esp.ts, src/parts/esp-layout.ts]
- New board: ESP8266 (NodeMCU style), with D0-D8 names and one measuring pin, A0 [src/parts/esp.ts, src/parts/esp-layout.ts]
- Both work at 3.3 V. The blue light is on pin 2 (ESP32) or D4 (ESP8266, where it lights when the pin is LOW) [src/parts/models/esp.ts]
- ESP32 pins 34, 35, 36 and 39 can only listen. Pins 25 and 26 can give a steady in-between voltage [src/sim/board/specs.ts]
- Some ESP32 pins cannot measure while Wi-Fi is on, as on a real board [src/sim/world.ts]
- Pin current limits: 40 mA on the ESP32, 12 mA on the ESP8266 [src/parts/models/esp.ts]
- Pins that must be free at start-up now stop the board from starting if they are wired wrong (ESP32 pin 12; ESP8266 D3, D4, D8, TX) [src/parts/models/esp.ts]
- The EN / RST pin restarts the board [src/parts/models/esp.ts]
- Too much voltage on a pin, VIN or 3V3 gives a warning or damages the board. 5 V from a distance sensor's ECHO pin gets advice about two resistors [src/parts/models/esp.ts]
- One shared helper file replaces the old "is it the Uno?" checks across the app [src/parts/boards.ts]
- Only the first board in a project runs the code [src/parts/boards.ts]

### New parts
The commit message says "11 new parts". That is 9 parts plus the 2 boards.
- LCD screen, 2 rows of 16 letters, I2C address 0x27, needs about 5 V; own characters, scrolling and backlight work [src/parts/displays.ts, src/parts/models/displays.ts]
- OLED screen, 128 x 64 dots, I2C address 0x3C, works from 3 to 5.5 V; can invert, dim and flip [same files]
- Number display (one digit and a dot); option: shared minus or shared plus leg [same files]
- Slide switch with three legs, left or right [src/parts/inputs.ts]
- Motion sensor (PIR) with a "Movement" switch; its output stays on for 3 seconds [src/parts/more-sensors.ts]
- Soil sensor with a dry-to-wet slider [src/parts/more-sensors.ts]
- Gas sensor (MQ-2) with an "Air" slider and a second slider for the level where DO switches [src/parts/more-sensors.ts]
- LM35 temperature sensor with a 0 to 100 °C slider, 10 mV per degree [src/parts/more-sensors.ts]
- L298N motor driver: two motors, both directions, speed control, own 5 V output; loses about 2 V and can burn [src/parts/switching.ts]
- Buzzer has a new "Kind" option: passive (plays notes, the default) or active (beeps by itself when powered) [src/parts/movement.ts, src/parts/models/movement.ts]
- Help texts of older parts now also name the ESP power pins 3V3 and VIN [src/parts]

### 3D models and 3D view
- 11 new Blender models: esp32, esp8266, gas, l298n, lcd1602, lm35, oled, pir, sevenseg, soil, switch [public/models]
- The new parts change while running: screens show text and dots, the switch slides, soil looks wet, and so on [src/view3d/looks.ts]
- 3D drawing now has three quality levels (see "Speed") [src/view3d/View3D.tsx]

### Displays and letters
- One small letter set (5 x 7 dots), used by the 2D screens, the 3D screens and the OLED library [src/parts/letters.ts]
- The LCD accepts 8 custom characters [src/parts/letters.ts, src/parts/models/displays.ts]

### Compiler
- Code is built for the chosen board, and the real steps (read, build, add libraries) are reported to the page [src/compiler/queue.ts, public/compiler/v1/compiler.js]
- ESP code is built with the same Arduino compiler for a stand-in chip. It is not a real ESP32 build [src/compiler/build.ts, src/compiler/boards.ts]
- On ESP boards `int` has 32 bits, as on the real chip. Since 3453f01, sums with small numbers also count in 32 bits [src/compiler/boards.ts]
- ESP functions: analogRead 0-4095, analogReadMilliVolts, ledc functions, dacWrite, printf, tone, pin interrupts, ESP.restart and more [src/compiler/headers/esp.ts]
- Servo / ESP32Servo, DHT11 / DHT22 and Wire for the ESP boards [src/compiler/headers/esp.ts]
- Practice Wi-Fi: a pretend network "Banao-WiFi" that accepts any password and joins after about 2 seconds. It did not use the real internet then. Since 0.6.0 sketches can open web pages [src/compiler/headers/esp.ts]
- LCD library LiquidCrystal_I2C for all boards [src/compiler/headers/lcd.ts]
- OLED libraries Adafruit_GFX and Adafruit_SSD1306 for all boards [src/compiler/headers/oled.ts]
- EEPROM and NewPing for all boards (3453f01) [src/compiler/headers/more.ts]
- Short versions of std string, vector, array, map, function, unique_ptr and common list functions for ESP code (3453f01) [src/compiler/headers/std.ts]
- FreeRTOS tasks that take turns, queues, locks, ESP32 hardware timers, Ticker and Preferences (3453f01) [src/compiler/headers/tasks.ts]
- Friendly messages for ESP mistakes: wrong Servo or Wi-Fi library (one-click fix), old ledc functions, pins the board does not have [src/compiler/esp.ts]
- Clear messages for things Banao cannot do: web requests, web server, MQTT, Bluetooth, deep sleep, touch pins, files, Serial2, internet time. Web requests and a web server work since 0.6.0, MQTT since 0.7.0 [src/compiler/esp.ts]
- The Uno now explains ESP-only code, for example "this board has no Wi-Fi" [src/compiler/explain.ts]
- 10 more ready-built programs, so the new examples start without waiting [public/programs]
- Compiler time limit raised from 20 to 60 seconds (3453f01) [src/compiler/queue.ts]

### Board simulation
- An I2C bus with real byte timing for all boards. A screen only works if SDA and SCL are wired correctly [src/sim/board/bus.ts, src/sim/world.ts]
- A stand-in ESP chip: 16 MHz, room for 128 KB of code, PWM, tone, servo pulses, steady voltage out, interrupts, restart [src/sim/board/esp.ts]
- 8 timer alarms and 4096 bytes of lasting memory (3453f01). The memory survives a reset, but is cleared by Stop or by loading new code [src/sim/board/esp.ts]

### Circuit engine and speed (the "engine optimisation")
There are two real speed changes, both in 3453f01:
- **Circuit answers are remembered.** If a circuit goes back to exactly the same state, the old answer is reused instead of being worked out again. Up to 256 answers are kept [src/sim/circuit/engine.ts, src/sim/circuit/devices.ts]
  - It helps LEDs that blink or fade with analogWrite.
  - It only works for circuits made of resistors, power sources and at least one diode or LED. Circuits with capacitors, coils, transistors, MOSFETs or op-amps get no gain.
- **3D quality steps down on slow computers.** Three levels: sharp, plain, coarse (half resolution). At the coarse level it draws at most about 12 pictures a second while running, so the simulation gets more time. The sharp picture returns when things are still [src/view3d/View3D.tsx]
- The README gives the contributor's own numbers ("Measured on a 12-core PC. A slow laptop has about a third of this"): about 400 blinking LEDs, 120 or more fading LEDs, about 2 to 4 motors with transistor and diode on analogWrite. These are limits, not before-and-after results [README.md]
- There are no before-and-after speed numbers in the repo, so "how much faster" cannot be stated.

### Faults and warnings
- New warnings: a start-up pin is held wrong, and a pin is used for something it cannot do [src/sim/faults.ts, src/sim/protocol.ts]
- Power checks cover the new parts and name the right pin (5V, VIN, 3V3 or battery +) [src/parts/models/power-check.ts]

### Wiring editor
- Only small changes: example pin names in the From / To boxes fit the board, and the first board gets a simple id [src/editor/words.ts, src/editor/ops.ts, src/editor/Beside.tsx]

### Code box
- Suggestions and word help for the LCD, the OLED, Wi-Fi and ESP functions; help text depends on the board [src/code/words.ts, src/code/suggest.ts, src/code/wordHelp.ts]
- A moving bar goes over the code while it is read and built [src/code/editor.ts, src/code/code.css]

### Instruments and schematic
- The meter, oscilloscope point boxes and circuit diagram work with the ESP boards [src/instruments/circuit.ts, src/instruments/meter.ts, src/instruments/PointField.tsx]
- New schematic symbols for the number display and the motor driver; the other new parts use a plain block [src/instruments/schematic/symbols.ts]

### Extras
- Examples went from 12 to 22 [src/extras/examples.ts]
- New examples: hello-screen, oled-ball, digit-counter, motion-alarm, plant-watcher, two-way-motor, esp32-blink, wifi-light, esp8266-night-light, esp32-weather
- "Hide a fault" works with the ESP boards and new parts [src/extras/hideFault.ts, src/extras/mistakes.ts]
- "Build it for real" has shopping, safety, upload and trouble tips for the new boards and parts [src/extras/realBuild.ts]

### Lessons
- New group "Screens, sensors and Wi-Fi" with 4 lessons, so 18 lessons in all [src/lessons/data, src/lessons/state.ts]
- Lesson 15, Words on a screen: use a library and write text on the LCD. Challenge: a tank meter
- Lesson 16, Motion alarm: motion sensor, active buzzer, `!=`, remembering the last value. Challenge: count visitors
- Lesson 17, Meet the ESP32: 3.3 V, readings from 0 to 4095, listen-only pins. Challenge: a dimmer
- Lesson 18, Join the Wi-Fi: join the practice network, check the status, show the address. Challenge: an honest status light
- Lesson helpers now work with any board, and lessons can check text on a screen [src/lessons/data/helpers.ts, src/lessons/expect.ts]
- Challenge "Lucky button": one check now waits 0.85 s instead of 0.9 s [src/lessons/data/c5-lucky-button.ts]

### App and screens
- New card after Run with four steps: Read, Check and build, Add libraries, Start. It stops and names the line if the code has a mistake [src/app/MakingCard.tsx, src/app/making.ts]
- The card shows download progress the first time the compiler is loaded [src/app/MakingCard.tsx]
- Buzzers can be heard, with a sound on/off button that is remembered [src/app/sound.ts, src/app/RunRow.tsx]
- Version number "Banao v0.1.0" in the footer, taken from package.json [src/app/FootBar.tsx]
- Credits page has a new part about the ESP boards [src/app/Credits.tsx]

### Bug fixes to older code
- Interrupts: one more instruction now runs after interrupts are switched on, as on a real chip. Before, code with big local lists could break [src/sim/board/core.ts]
- A circuit with no resistor and no plain source (for example a lone diode) is now solved [src/sim/circuit/engine.ts]
- 3D displays no longer get a dark line round each stroke [src/view3d/circuit.ts]
- Code is built again if the board changed in the meantime [src/app/actions.ts]
- Trouble in the compiler itself is no longer shown as a mistake in the student's code [src/compiler/queue.ts, src/app/actions.ts]
- The commit message also says "fixes found while testing as a student". It does not list them, so only the fixes above can be confirmed

### Tests
- New tests for sound, the ESP chip, interrupts, remembered answers, board compiling, ESP circuits, new parts and the new lessons [tests/app, tests/board, tests/circuit, tests/compiler, tests/sim, tests/lessons]
- New "stress" tests build and run whole sketches and check what they print, or that a clear message appears [tests/stress/sketches.ts]
- **The commit says "317 sketches". It is really 147 different sketches. Run on every board they fit, they make 317 tests:**

| File | Sketches | Tests |
|---|---|---|
| beginner.txt | 30 | 83 |
| medium.txt | 32 | 85 |
| advanced.txt | 37 | 77 |
| esp.txt | 31 | 42 |
| tricky.txt | 17 | 30 |
| **Total** | **147** | **317** |

### Docs and tools
- New README with what Banao does and how much it can take [README.md]
- Design document (revision 5), compiler notes and lesson wording notes updated [design.md, public/compiler/README.md, tests/lessons/wording.md]
- The ready-built program tool knows about boards [tools/precompile.ts]
- New Blender script for the 11 models [tools/blender/more.py]

### Limits to remember
- The A4988 is always set to 0.4 A, which the big stepper motor needs. A real one has a small screw for it
- ALRT of the ADS1115 does nothing. The PCF8574 has no library of its own: use Wire, or add one from its .zip file
- The current meter and the servo board both have the address 0x40, so they cannot be used together
- SoftwareSerial, Serial1 and Serial2 cannot listen while they send
- A dot display works alone, not in a chain. The Bluetooth module talks to a phone drawn on the table, not to a real one
- With more than about 8 motors the circuit runs slower than real time
- The clock starts with the computer's time, and forgets `rtc.adjust` at the next start. What is written on a card is also gone then
- FastLED drives only lights on one wire, such as WS2812B. The new libraries have the usual commands, not all of them
- The clock and the tilt sensor have the same address. To use both, join AD0 of the tilt sensor to VCC and use 0x69. Banao warns about it
- The README says `sleep_mode()` does not stop the Uno yet

## What the owner asked Claude for

| Asked for | Now |
|---|---|
| A light simulator for workshops, from beginner to advanced, planned first | Built in stages, see the checklist |
| One simulator with two modes: guided lessons, and a free workbench with MOSFETs, an oscilloscope and a power supply | Done |
| Part models made in Blender | Done |
| No Arduino logo, and nothing copyrighted | Kept as a rule. The list of authors is still to do |
| Phones say "This site works only on desktop" | Done |
| No server: export and open a file. The compiler loads in the background | Done |
| Public source code | Done, GPL-3.0 |
| Badge logo, and "Who is using Banao?" at the start | Done. The home page replaced the question |
| Point at the exact control, keep related things together, show the other lessons | Done |
| Teach before the challenge, and a code box with typing and a cursor | Done |
| The same board and circuit in the wiring and 3D views | Done |
| Lessons page: clean outline, visible wire, a gap before the challenges, ticks for one session | Done |
| Build all of it, checked against the design | Mostly done. Open points are in the checklist |
| Show compile progress, then run | Done, by Sallu-k |
| Show every mistake in the code | Done, by Sallu-k in 0.4.1 |
| Developer's name in the footer, on the right | Done. Now lighter, without the line under it. It reads "Designed & Developed by Mohd Iyad". The rule for names is in design.md, under Shared layout |
| Pull the updates, check them against design.md, and write this file | Done |
| Fix narrow windows | Done, from 360 pixels wide. The home page, the lessons page and the Banao Pro page from 280 |
| The logo must not move during startup | Done. It keeps one place and size from the first moment to the home page |
| Fix the footer's layout | Done |
| Running speeds 1.5x and 2x | Done |
| The missing requests from the list for Sallu-k | Done, see the table above |
| Challenges must explain the code first | Done, for all five |
| Logo in the middle of the home page | Done |
| More libraries, first U8g2 | U8g2, U8x8, Bounce2 and ezButton are in, in 0.3.0 those for the seven new parts, and in 0.4.0 those for five more, with FastLED and AccelStepper. Most others need a new part first |
| Banao on iyadlabs, updated from this repo | See "How the live site is updated" |

## How the live site is updated

The live copy is in the owner's `iyadlabs` repo, at `projects/banao/live/`. Once an hour, a job in that repo looks for a new commit on `main` here. If there is one, it checks the types, builds Banao and publishes it. If the build fails, the old version stays online. The job does not run the tests, so run them before pushing to `main`.

## Unfinished work on the owner's computer

On the local branch `unfinished-before-pull`, not on GitHub: an earlier compiler change that lists every mistake. It is no longer needed: version 0.4.1 does this with a new `src/compiler/all.ts`. Do not merge the old branch over it.

## Next steps

1. The checks that need people: real students, a classroom laptop, classroom Wi-Fi and real parts.
2. Look at Banao in Firefox, with a screen reader and on a real printer.

## Log of changes

All on 23 December 2026, except the rows that say 24 or 25 December. Newest first.

| Time | Who | Commit | What changed |
|---|---|---|---|
| 27 December | Sallu-k | Waits for the next version | Self-checking tasks, Python and the two new boards are joined with two boards in one circuit. A self-checking task refuses Python with the reason, in the finished circuit, in the one that students get and in the student's own |
| 27 December | Sallu-k | Waits for the next version | A teacher's own task can check itself [src/lessons/goal.ts, src/lessons/goalCheck.ts, src/organise/OwnCircuits.tsx, server/classes.ts, tests/lessons/goal.test.ts]. The rules are in design.md, with the teacher's own circuits |
| 27 December | Sallu-k | Waits for the next version | ESP32-S3 and ESP32-C3 [src/sim/board, src/parts/esp-layout.ts, tools/esp, tools/esp32-chip/new, src/extras/examples-newer.ts, tests/compiler/newer.test.ts, tests/python/newer.test.ts]. The rules are in section 15 of design.md. The library ESP32Servo 3.2.1 hangs on the simulated ESP32-S3, and by its code on a real one too (not tried); Banao has 6.0.0 for that board, which works |
| 27 December | Sallu-k | Waits for the next version | Python on the ESP32 [src/python, src/sim/board/python.ts, tools/micropython, tests/python]. The rules are in section 15 of design.md. The pins of the simulated chip that are open drain, and pixels sent with RMT, are fixed [tools/esp32-chip] |
| 27 December | Sallu-k | Waits for the next version | Waiting costs less on the simulated ESP32 [tools/esp32-chip/src/lib.rs, src/compiler/elf.ts, src/sim/board/esp32.ts]. A program that waits rests, and the longer it waits, the longer it rests. The clock tick of the chip, 1,000 times a second, started this again each time, a look at the serial port was not seen as waiting, and noise on loose pins ended it too. Milliseconds of computer time for one simulated second, before and after, on a PC with 32 GB: `readStringUntil` 1,097 and 305, `while (!Serial.available())` 964 and 163, the same with `yield()` 1,120 and 258, `millis()` 908 and 331, `pulseIn` 495 and 347. Work between two looks keeps its time. A letter that comes in ends the rest at once. A program that only counts how often it can read the clock counts less than before: 15,000 in 0.2 seconds, not 50,000. The chip is in the new folder `public/esp/chip/v2` |
| 25 December | Sallu-k | No new version | The credit line names only Mohd Iyad now, in the footer, the menu and the Credits page. Both agreed that Salsabeel K. is named as co-developer or not at all. The rule is in design.md and CLAUDE.md |
| 25 December | Sallu-k | Version 1.5.3 | Joins the work of Sallu-k since 1.5.1, in the rows below, with 1.5.2. It was made as nine local versions, 1.6.0 to 1.14.0, that were never on GitHub. Both sides had made a PCF8574 and a bar of ten LEDs: those of 1.5.2 stay, and the bar also counts in Hide a fault now [src/extras/behaviour.ts] |
| 25 December | Sallu-k | Part of 1.5.3 | 25 new parts and the libraries they need: sensors, controls, bigger displays and boards that drive motors [src/parts/measuring.ts, src/parts/more-controls.ts, src/parts/drivers.ts]. Five new examples [src/extras/examples-measure.ts, src/extras/examples-drivers.ts]. A warning when the servo board and the current meter share address 0x40 [src/sim/faults.ts]. The new parts were also tried with their real libraries on both simulated ESP chips. The new drawings and 3D shapes follow the old style; Iyad may want to look at them |
| 25 December | Sallu-k | Part of 1.5.3 | Faster ESP builds, measured on a computer with 32 GB. ESPAsyncWebServer: 36 seconds before, about 16 now, and about 7 after a reload with changed code. 38 of its 56 compiler runs were tries that each found one missing header; now the headers are looked up first [tools/esp/build.mjs], and files are built side by side when there is memory for it [tools/esp/worker.js]. Run builds the real program at the same time as Banao's own compiler looks for mistakes: Blink 7.0 to 5.3 seconds the first time and 2.3 to 2.0 after a change [src/app/actions.ts, src/compiler/realChip.ts]. The 23 programs that were compared came out byte for byte the same. Also fixed: a page of the board that sends JSON, and XMLHttpRequest with more than one listener [src/instruments/WebPage.tsx, src/sim/board/peers.ts] |
| 25 December | Sallu-k | Part of 1.5.3 | 30 advanced projects of the kind that people build, chosen before the first try (10 for the Uno, 14 for the ESP32, 6 for the ESP8266). 17 worked at once, and 28 work now. Not possible: a camera, and two boards that talk over ESP-NOW. They used web sockets, live pages, WiFiManager, MQTT, Bluetooth, deep sleep, FreeRTOS, OLED screens, motors and files. What they showed and what was fixed: WebSocket and EventSource [src/sim/socket.ts], files of a page, a Wi-Fi of the board itself [src/sim/board/peers.ts, tools/esp32-chip, tools/esp8266-chip], ledcWrite, and four projects that Banao's own compiler stopped too early [src/app/actions.ts]. Built libraries stay in the browser [tools/esp/worker.js]: ESPAsyncWebServer takes 36 seconds the first time and about 14 after a reload |
| 25 December | Sallu-k | Part of 1.5.3 | Advanced things on the simulated ESP32. Bluetooth LE and Bluetooth serial with a phone in Instruments [src/sim/phone.ts, src/instruments/Phone.tsx], sound over I2S with a new speaker part (MAX98357A) that people hear [src/parts/movement.ts, src/app/sound.ts], touch pins with fingers [src/instruments/panel.ts], light sleep, waking by EXT1 and by touch, and motor timers (MCPWM) on the pins [tools/esp32-chip/esp32sim.patch]. FreeRTOS, deep sleep, LittleFS, ESP-NOW (starting and sending), DAC, RMT sending, the pulse counter, an access point, mDNS and UDP were tried and worked already. Not there: camera, I2S microphone, pairing, NimBLE-Arduino |
| 25 December | Sallu-k | Part of 1.5.3 | Students add their own Arduino libraries: Extras, Add a library, with the .zip file [src/libraries]. The library is packed into the project and its file. The compiler of Banao builds it with the sketch and keeps the result [public/compiler/v1/compiler.js], and the compiler of the real ESP boards gets it too [tools/esp/worker.js]. On ESP boards, when the stand-in chip may only know too little, the real compiler has the last word [src/app/actions.ts], so file storage and deep sleep get through. Tried with 26 real libraries from GitHub: 14 programs on the Uno, 20 on the ESP32 and 20 on the ESP8266 build, among them TinyGPSPlus, HX711, OneWire with DallasTemperature, RF24, LoRa, ESPAsyncWebServer, WebSockets, WiFiManager and a Telegram bot. NimBLE-Arduino does not: part of it is C that a compiler for C++ refuses |
| 25 December | Sallu-k | Part of 1.5.3 | The ESP8266 also runs the program of a real board, on a simulated chip [src/sim/board/esp8266.ts, src/compiler/realChip.ts, public/esp/chip, tools/esp8266-chip]: esp8266-emulator (MIT), with changes. Joined to the circuit: pins, PWM, analog, serial, SPI, I2C and Wi-Fi, with web pages (https too), a web server, MQTT and the time. EEPROM and LittleFS stay through a restart, deep sleep needs a wire from D0 to RST, and a full memory or a crash shows as on a real board. The first Run downloads about 6 MB. The memory card has a partition table and two file tables now, as real cards do: the real SD library of the ESP8266 asks for them [src/parts/models/realcard.ts]. Of the 454 tests in the files that use an ESP8266, 451 also pass on the simulated chip; in the other 3 it does what the real library does, such as the real letters of U8g2 |
| 25 December | Sallu-k | Part of 1.5.3 | The simulated ESP32 is on by default, except with 4 GB of memory or less and where the browser saves data [src/app/chip.ts]. It is faster: only code that runs often is compiled, the page looks only at the exact places it asked for, and the key of a Wi-Fi password is made in one go [tools/esp32-chip]. On 13 programs, loading took 7.1 seconds before and 2.9 now, and the first second of the program 14.3 before and 8.9 now, all added up. A mistake is gone: after `delayMicroseconds` the chip went on a little too early, so the DHT library read nothing. Tried on an imitated weak laptop, with a quarter of the computing time of 2 cores: the first Run takes 12 to 16 seconds, the next ones 1.4, and the Wi-Fi example then runs at full speed. Not tried on a real weak laptop. Of the 1,414 tests in the files that use an ESP32, 1,404 also pass on the simulated chip; in the other 10 it does what a real board does and the stand-in chip does not, such as pins 4 and 25 for Serial2 |
| 25 December | Sallu-k | Part of 1.5.3 | Run on a simulated ESP32, a choice on the page Build it for real, off at first [src/app/chip.ts, src/compiler/realChip.ts, src/sim/board/esp32.ts, peers.ts, public/esp/chip, tools/esp32-chip]. The real compiler makes the program of a real board, and esp32sim, with changes, runs it on the circuit: pins, PWM, serial, SPI, I2C, light strips, voltages and Wi-Fi, with web pages (https too) and MQTT. It needs about 11 MB once. The memory card also speaks the language of a real one, for SD.h [src/parts/models/realcard.ts]. The stand-in chip stays for everything else and for the ESP8266. Light stick: a pin that was HIGH before the program used it no longer changes the first colour [src/parts/models/more-lights.ts] |
| 24 December | Sallu-k | Part of 1.5.3 | Check my code, on the page Build it for real: the compiler of the real ESP32 and ESP8266 runs in the browser and says if it accepts the code [src/compiler/real.ts, src/extras/RealCheck.tsx, public/esp, tools/esp]. It loads only after a click: 9.9 MB for the first ESP32 check, 5.9 MB for the ESP8266, and 36 MB lie on the server. All 282 ESP programs of the lessons, examples, blocks and tests went through it: 275 are accepted, 4 are wrong on purpose, and 3 showed that Banao was too kind. So the old timer commands and `avr/pgmspace.h` now get a message on the ESP32. The third, `max()` with two kinds of number, only the check finds. Tried on an imitated weak laptop, 2 cores at half speed: a first check takes about 8 seconds and at most 740 MB of memory, and when the memory runs out it does not blame the code. The dots on the wires now move 30 times a second, because each step paints the whole circuit again [src/editor/live.ts]. Still too slow there: the 3D view without a graphics card, and the first run of changed code, about 3 seconds. Not tried on a real weak laptop |
| 25 December | Mohammed Iyad | No new version | The home page broke in a very narrow window, found by the owner at 315 pixels. The button about teaching a group could not wrap, so it made the column wider than the window and pushed the logo and the text off the side. It wraps now. The parts end where the footer starts, however tall it is [src/styles/app.css]. Also mended there: the words on the three choices touched the line beside the picture, and a button left the box of Join a class. Checked in Edge: six pages at 21 widths from 280 to 1920 and two heights, nothing leaves the window |
| 24 December | Sallu-k | Version 1.5.1 | Uploading from the browser, added in 1.4.0, is taken out again: src/usb, its tests and both buttons. Students should learn to put code on a board with the Arduino IDE. Build it for real keeps its steps for that |
| 24 December | Mohammed Iyad | Version 1.5.0 | A teacher's own circuits in a class or a workshop, asked for by the owner. On the planning page a teacher adds up to 5 projects, from My projects or a .banao file, each with a name, a task and a tick for "Students make the wires themselves" (`src/organise/OwnCircuits.tsx`). `src/lessons/own.ts` turns each one into an ordinary lesson: Build with one task for every wire, Run, and Your task, which the student ends with a button because Banao cannot check it. Ticks, the list of students, help, printed answers and certificates work as for every lesson. The server keeps the files beside the class, so that the class itself stays small. The link for a group carries the circuits inside it and warns when it gets long. Also fixed: the last button of a class without certificates said Get your certificate. Walked through as teacher and student, with a circuit without a board and one with 18 wires. Tests: `tests/live/own.test.ts` |
| 24 December | Sallu-k | Version 1.4.0 | Put it on a real board: upload to a real Uno or Nano from the browser with Web Serial, from Extras and from Build it for real [src/usb, src/extras/UploadDialog.tsx]. It checks the chip, reads every byte back, finds both speeds, and explains in plain words what to do when something fails. Tested with Arduino's own bootloaders on a simulated chip [tests/usb], and in Edge |
| 24 December | Mohammed Iyad | Version 1.3.0 | The owner asked how to share certificates that already carry each student's name. The certificate sheet of a class now gives the names as a CSV file, takes a ZIP or single pictures back, matches them by name or number and shows every match before anything is given (`src/live/EachOwn.tsx`, `names.ts`, `zip.ts`; PNG, JPG and WebP, no PDF). A class can be without certificates. An ended class keeps its lessons, by link for 60 days. The help box stands above the footer. The top bar has page buttons and a menu (`src/app/SiteNav.tsx`), the loading wire wriggles, and the phone page has its wires in order. Both the site and `api/banao.mjs` changed. Not tried yet: a real phone, real Canva files, a real printer. Tests: `tests/live/classes.test.ts`, `tests/live/names.test.ts` |
| 24 December | Mohammed Iyad | Version 1.2.3 | Two faults the owner saw in a picture: the ticks on finished lessons were white on white since 1.0.0, and the button Show all lessons touched the card below it |
| 24 December | Mohammed Iyad | Version 1.2.2 | The owner found the certificate page of 1.2.1 out of place: a header of its own, and a certificate that was too big. It was drawn again as a draft with the measures of the planning page, approved, and built in. The page name in the top bar is level with the logo on every page |
| 24 December | Mohammed Iyad | Version 1.2.1 | The page behind the link of a certificate (`src/cert.tsx`, `src/cert.css`) has the bold look: a blue top, one yellow button, an ink frame, and a link to Banao. The certificate itself is unchanged, and its print no longer has a white strip on the left. New credit line in the footer, chosen by the owner |
| 24 December | Mohammed Iyad | Version 1.2.0 | Phones get a page of their own, `phone.html` with `src/phone`, in the bold look: a yellow button wakes an LED, a motor and a screen one by one, and a second button sends the link to a computer. It is about 240 KB and loads nothing of the simulator. The links of classes and circuits keep working through it. A walk as a student and as an organiser found more spots like the Back button, now fixed: coming back from a lesson lost the place in the list, the workbench had no Back button, the browser's Back left planning from a sheet or a class, a reload closed the class and Build it for real, a ready-made set wiped out an own choice, and an organiser who tried a plan kept seeing only its lessons. Tests: `tests/app/phone.test.ts` |
| 24 December | Mohammed Iyad | Version 1.1.0 | Back from planning and the credits goes to the page somebody came from, at the same height. Pop-ups, instruments, sensors and fields follow the bold look. It came out together with 1.0.0 |
| 24 December | Mohammed Iyad | Version 1.0.0 | The owner chose "Same theme, bolder", clicked through a mockup and asked for it on the real site. It is in `src/styles/look.css`: ink outlines, push buttons, a blue top bar, yellow for what starts something, and wire colours for lessons, parts and sets. The tag `v0.9.2` is the last version with the old look. Versions have one digit in each place, so this follows 0.9.2 |
| 24 December | Mohammed Iyad | Version 0.9.2 | The owner's browser still showed 0.2.2. The offline copy waited for every Banao tab to close before it changed to a new version, so with two tabs it never did. Now a new version takes over at once, and an old tab keeps the pieces it still needs. Tested from the published 0.2.2 and 0.9.1, with one tab and with two (`tests/save/update.test.ts`) |
| 24 December | Mohammed Iyad | Version 0.9.1 | The owner's film showed a blink that ran too fast: after 2^31 clock cycles, 2 minutes 14 seconds, a held-back interrupt became a very long burst. Fixed in `src/sim/board/core.ts`, with a test that starts a chip late (`tests/sim/long.test.ts`). Wiring steps name the parts and what a wire is for. Name page and workshop page stand in the middle, footer at the bottom. A second board asks which one to use. Planning a workshop and Banao Pro are one page, and an organiser code is early access. The footer credit now reads "Designed & Developed by Mohd Iyad · Additional Testing by Salsabeel K." Join a class by code from the home page, Leave the class, back buttons on the left, the same footer on every page, and a project name that looks like a box with a cross to clear it. |
| 24 December | Mohammed Iyad | Version 0.9.0 | Three inspections of the whole site (workbench, lessons, speed) and their fixes: 17 bugs, smooth panel dragging (slowest frames 50-83 ms before, 17 ms now), home page opens without waiting for the 3D files. Certificates only from an organiser, with own picture, email and WhatsApp messages and a page for phones. Working parts on the home page, a lamp for a finished lesson, new Banao Pro section. After the owner played a class as a student: no step can be skipped or done for the student, a tick needs every step, a workshop counts only the chosen lessons, the last one leads to the certificate, and "Ask your teacher" no longer covers that button. Six planned features in Banao Pro. The organiser's picture is deleted with the class when no certificate uses it. Not tested: Firefox, a real printer, a screen reader, real students |
| 24 December | Mohammed Iyad | Version 0.8.1 | The panels can be resized by dragging the line between them: lesson, parts, code, blocks, sensors and instruments [src/app/Sizer.tsx, sizes.ts]. The sizes stay on the computer, and the circuit always keeps 320 pixels. The blue outline is drawn inside the box it means, always 3 pixels thick, and follows the edge of a part closely [src/guide]. In 3D, wires no longer go through parts or other wires: they find a way over them or round them. In the examples 129 places touched before, and none do now [src/view3d/ways.ts, tests/view3d/clash.ts]. The Banao Pro card shows the real class page and has one button that writes an email; it promises only what exists, with no countdown and no invented numbers [src/organise/Pro.tsx] |
| 24 December | Mohammed Iyad | `ac0e52c` | Live classes [server/, src/live]: one link, a first name to join, and the organiser sees the step of each student and who needs help. The server checks the organiser code. It is on the live site and waits for its database. The hourly job in `iyadlabs` now packs the server too. Known: on slow internet the blocks can take about ten seconds the first time, because the compiler is downloading as well |
| 24 December | Mohammed Iyad | Version 0.8.0 | Block coding with the real code beside it [src/blocks]. Share: one link holds the circuit, the code and the blocks [src/share]. A page to plan a workshop, with a link for the group, a plan, answers and certificates to print [src/organise]. That page opens with a code, for ten hours in one tab [src/organise/access.ts, tools/codes.ts]. New parts: 555 timer, 74HC08, 74HC32, 74HC04, 74HC00, 74HC86, Zener diode, 7805 and LM317, and four examples. The question "Where do you want to go?" has a way back, and the way to the organiser page. New words in the footer |
| 24 December | Mohammed Iyad | Version 0.7.0 | MQTT messages with PubSubClient on the ESP boards, with a practice server inside Banao and, by choice and after a warning, a free public server [src/sim/mqtt.ts, src/instruments/Messages.tsx, publicServer.ts]. Tab "Blocked page" to paste the text of a site that does not let Banao read it [src/instruments/ShutPage.tsx]. A warning when memory is almost full or has run out, on every board [src/sim/board/core.ts, src/compiler/elf.ts]. Site and documents now speak to all learners and teachers. All 30 lessons and challenges were played in the browser; fixed: nothing was pointed at for a moment after typing, and two labels overlapped in lesson 1 |
| 24 December | Mohammed Iyad | Bug hunt for 0.6.0 | Three testers used the finished build as a beginner, an advanced user and a troublemaker. Fixed 23 problems. Lessons: hints and answers below the edge of the panel, no way out of a wire in the wrong hole, the wire message over the hole to click, help that vanished after a typing mistake, no way back after deleting a wire of the lesson, a cut off voltage, labels over the part to click, an untrue message in Lucky Button, a circuit that did not fit at 1024 pixels, and "Click Run" while still typing [src/lessons, src/guide]. Web page tab: `#` links, Open while building, the page lost after a look at another tab, Line by line, wrong advice for code of the other board [src/instruments/WebPage.tsx, src/compiler/explain.ts]. App: code out of reach at 200% zoom, Line by line too wide, messages over Run, Back wiped Undo, pasted line numbers, a frozen editor, a silent Serial monitor without Serial.begin, and extra warnings during a short circuit |
| 24 December | Mohammed Iyad | Version 0.6.0 | ESP sketches open web pages of the real internet with HTTPClient, and serve their own page with WebServer, shown in Instruments, tab "Web page" [src/compiler/headers/net.ts, src/instruments/WebPage.tsx]. The 32K pin of the clock ticks when a wire is on it. Files on the SD card stay after Stop. Up to 36 servos on the Mega, before it was 12. Two examples: "Web page switch" and "Weather from the internet" |
| 24 December | Mohammed Iyad | Compared with ngspice | 46 circuits give the same voltages as ngspice. Lessons 1, 7 and 15 work in Chrome. Nothing in the app had to change |
| 21:19 | Mohammed Iyad | Version 0.5.0 | Lessons 19 to 25 [src/lessons/data]. Nano-compatible and Mega-compatible boards [src/sim/board, src/parts/avr-boards.ts]. Nine parts, with drawings, 3D models and libraries. Signal generator and logic analyser [src/instruments]. Clock alarms and the pins SQW, INT and IRQ. Ready-made programs for the Uno examples. List of makers and licences, and a build that checks it and the size [src/app/credits.ts, tools/check-build.ts]. 3D models of parts that no lesson uses load after the page works. Fixed: lesson 12 had no oscilloscope, a warning mark covered the wires to repair, the "Click the pin" message was squeezed on narrow windows, lessons 15 and 17 pointed at a pin instead of the knob, a right answer in lesson 15 could be judged wrong, and Hide a fault gave a misleading message for circuits that wait for typed text. New words in the footer. Sallu-k's work up to 54554f4 is included |
| 20:35 | Mohammed Iyad | Version 0.4.3 | Every lesson and challenge has **What you can type**: each new piece of code, what it does, and where to type it. After the third hint, **Type it for me** fills in the answer. Skipping a code step now fills in its code, because the next step needs it [src/lessons]. Browse examples on the empty table. Written goals [src/extras/Goal.tsx] |
| 20:14 | Sallu-k | Version 0.4.2 | Hide a fault no longer gives the answer away. The bar says "Warnings are hidden" all through the game, so that it does not tell whether there is one. Everything shows again when the fault is found, the answer is shown or the game stops [src/app/store.ts, src/extras/hunt.ts] |
| 18:40 | Sallu-k | Version 0.4.1 | Run lists all the mistakes it finds, each on its own line, on all three boards [src/compiler/all.ts]. ESP mistakes no longer hide the others. Repairing one mistake used to wipe the messages of all the others; now they stay [src/app/actions.ts]. New tests mix known mistakes at random and check that each is found and nothing extra is said |
| 18:01 | Sallu-k | Version 0.4.0 | Five parts, each with a drawing, a 3D model and an example: joystick, 4-digit display, clock, card reader and tilt sensor. Their libraries, and FastLED and AccelStepper. Six examples. Dragging the joystick moves it both ways, and it springs back. A clock and a tilt sensor on the same address get a warning. A clock starts at a fixed time in Hide a fault, so that answers can be compared |
| 17:14 | Sallu-k | Version 0.3.0 | Seven parts, each with a drawing, a 3D model and an example, and their libraries. Motors run faster. Fixed: false pin warnings when USB power runs short. In the sensor panel, a part with many buttons shows them as a small grid |
| 18:40 | Sallu-k | `6b0bb0f` | Version 0.4.1: Run lists all mistakes in the code. Repairing one keeps the messages of the others |
| 18:01 | Sallu-k | `ea65ae6` | Version 0.4.0: joystick, 4-digit display, clock, card reader and tilt sensor with their libraries, FastLED, AccelStepper, six examples |
| 17:14 | Sallu-k | `0a48fbe` | Version 0.3.0: joins the new parts and faster motors with 0.2.0 to 0.2.2. Parts with many buttons show as a grid |
| 16:58 | Sallu-k | `8bfd733` | Keypad, remote control, 16-pin screen, colour lights, dot display, stepper motor, Bluetooth, and 8 libraries. No more false pin warnings when USB power runs short |
| 14:12 | Sallu-k | `11b7068` | Circuits with motors run faster |
| 16:50 | Mohammed Iyad | Version 0.2.2 | Labels on the table no longer cover other cards: each takes the nearest free place. While the code runs, the name of what you point at shows at the top left. New footer line |
| 16:20 | Mohammed Iyad | Version 0.2.1 | Libraries U8g2 and U8x8 for the OLED, Bounce2 and ezButton for the push button. A sketch that names `SPI.h` without using it works. A U8g2 name for another screen gets a button that puts in the right name. A quick Enter in the Export window no longer closes it |
| 16:05 | Mohammed Iyad | Version 0.2.0 | Home page, with Workshop and Advanced as separate pages. Sensor panel, and an object to move in front of sensors. Export as Banao, PDF, Word or Arduino code. Outlines instead of circles. List of versions. Slower steps after Run. All five challenges explain their code first. Credit for Salsabeel K. Fixed: the cursor jumped after typing a closing brace, extra closing braces, a page error in the Serial monitor, and the cut-off sound button |
| 15:26 | Mohammed Iyad | `f291491` | Two faster running speeds: 1.5x and 2x |
| 15:23 | Mohammed Iyad | `2e66097` | Narrow windows fixed on every screen. The logo stays still from startup to the first question. New footer layout. Phones recognised better. Tidier motor wiring, and lesson 11 waits for a full on, off, on. File messages go away after 5 seconds. Clearer power rail names in Hide a fault. Link preview tags. This file |
| 13:47 | Sallu-k | `3453f01` | Fixed interrupt timing, ESP maths and slow 3D. Added tasks, timers and C++ lists. 317 sketches kept as tests |
| 12:43 | Sallu-k | `de900ce` | ESP32 and ESP8266 boards, visible steps after Run, 9 more parts, lessons 15 to 18, 10 examples, buzzer sound, version number, README, design.md revision 5 |
| 11:06 | Mohammed Iyad | `9df8e92` | Footer on one line: credits left, developer right |
| 11:04 | Mohammed Iyad | `ce56a3d` | Developer's name in the footer |
| 10:54 | Mohammed Iyad | `f03239f` | First extras (Hide a fault, Build it for real, Examples), and fixes from student testing |
| 10:45 | Mohammed Iyad | `80730df` | 14 lessons and 5 challenges, each proven in the simulation |
| 10:41 | Mohammed Iyad | `74beedc` | Files stay the same on every computer. File menu key press fixed |
| 10:37 | Mohammed Iyad | `cb63a18` | Instruments finished. Ammeter, oscilloscope trigger and cancelling a check fixed |
| 10:36 | Mohammed Iyad | `2228264` | Screens, lesson steps and pointing |
| 10:31 | Mohammed Iyad | `455cd9d` | Simulation joined: chip, circuit, parts, faults |
| 10:26 | Mohammed Iyad | `2bbdeb2` | 3D view with 26 models, saving, files, offline use |
| 10:22 | Mohammed Iyad | `7440e10` | Wiring editor |
| 10:16 | Mohammed Iyad | `1b5e09f` | Compiler and circuit engine. GPL-3.0 licence |
| 10:08 | Mohammed Iyad | `ad4c8b6` | Code box, Serial monitor and graph |
| 10:04 | Mohammed Iyad | `2d8b0d8` | First version of most areas, still in progress |
| 05:20 | Mohammed Iyad | `acee005` | The Uno's chip: timing, serial, analog input |
| 05:14 | Mohammed Iyad | `6b86a6b` | 26 parts with pins, help and drawings |
| 05:03 | Mohammed Iyad | `e679f59`, `bb570a1` | Mockup: 3D matches the wiring, typed code runs, teach before challenging |
| 03:58 | Mohammed Iyad | `d1d680b` | Design audited, foundation of the simulator |
| 03:28 | Mohammed Iyad | `28d5f7a`, `5091f71` | Badge logo, "Who is using Banao?", eight fixes from a student test |
| 03:23 | Mohammed Iyad | `db0c114`, `abb0d44` | Clickable mockup. Design written for grade 5 to 10 |
| 03:09 | Mohammed Iyad | `bdb8b3b` | Design document |

## Keeping this file up to date

With each push, raise the version in `package.json` if students will notice the change and add it to `src/app/Versions.tsx`. Then add a line at the top of the log, tick what is finished, and change the numbers under "At a glance".
