# Banao

Banao is an electronics simulator that runs in the browser. You place parts, join them with wires, write real Arduino code, and click Run. It is free, and made for everyone who wants to learn or teach the basics of IoT, electronics and robotics at low cost: enthusiasts, learners, students, and people who run events and workshops. The lessons start from zero, for readers from about ten years old.

- **Lessons:** 25 short lessons and 5 challenges, from a first LED to motors, a screen, the ESP32, Wi-Fi, interrupts and finding faults.
- **Workbench:** build anything you like, in 2D or 3D, with a meter, an oscilloscope, a power supply and a circuit diagram.
- **Boards:** an Uno-compatible board, a Nano-compatible board, a Mega-compatible board, an ESP32 board (30 pins) and an ESP8266 board (NodeMCU style).
- **Parts:** lights, displays, buttons, a keypad, a joystick, a turning knob with clicks, a remote control, a card reader, a clock, sensors, motors, a motor driver, a relay, transistors, a Bluetooth module, a 555 timer, logic gate chips, voltage regulators and more.
- **Blocks:** beginners can snap blocks together on the workbench and see the real code they make.
- **For groups:** choose lessons on the organiser page, send one link, and print a plan, the answers and certificates.
- **Examples:** 51 finished circuits to open, run and change.
- **Honest faults:** a missing resistor, a short circuit or 5 V on a 3.3 V pin gives a warning in plain words, and can burn a part.

There is no account, and no server for circuits or code. The compiler runs in the browser too, and work is saved on the device, shared as a link that holds the whole project, or exported as a Banao file, a PDF, a Word document or Arduino code.

## Start it

You need [Node.js](https://nodejs.org). Banao is made with version 24.

```
npm install
npm run dev
```

Then open http://localhost:4793.

| Command | What it does |
|---|---|
| `npm run dev` | Starts Banao while you work on it |
| `npm run build` | Checks the types and makes the finished site in `dist` |
| `npm run preview` | Shows the finished site on http://localhost:4794 |
| `npm run check` | Only checks the types |
| `npm test` | Runs all tests. Many use the real compiler, so this takes some minutes |
| `npx vitest run tests/code` | Runs the tests of one folder |
| `npm run codes -- 5 "Science fair"` | Makes five codes that open the organiser page. They are written to `organiser-codes.csv`, which stays on your computer. `npm run codes -- stop ABCDE-23456` ends one. Publish the site afterwards |
| `npm run server` | Packs the small server of live classes into one file |
| `node tools/precompile.ts` | Compiles the programs of the lessons and examples in advance. Run it after changing the code in one of them |
| `node tools/blender/build.mjs` | Makes the 3D parts again. Add part names to make only those, such as `led esp32` |

The 3D parts need [Blender](https://www.blender.org). The script looks for Blender 5.3 in its usual Windows folder. For another place or version, put the full path of the program in the environment variable `BLENDER`. The finished models are in `public/models`, so most changes do not need Blender.

## Live classes

An organiser can open a live class and see where each student is, and who asks for help. This is the only part of Banao that needs a server. It is one small file beside the site, `/api/banao`, with a free Upstash Redis database.

- **What it keeps:** the first name a student types, their lesson, step and ticks. Never code, circuits, mail addresses or passwords. All of it is deleted when the organiser ends the class, and by itself a few days after the workshop.
- **Who can open one:** only somebody with an organiser code, which is early access to Banao Pro. The server checks it, so changing the page in the browser does not help. A right code lasts ten hours.
- **To set it up on Vercel:** put the packed file at `api/banao.mjs`, connect an Upstash Redis database in the Storage tab of the project, and publish again. The key of the database is a setting there and never stands in a repository.
- Without the server everything else works, and the live class does not show.
- `npm run dev` has a practice server with a database that forgets.

## How it is put together

| Folder | What is in it |
|---|---|
| `src/model` | The circuit as plain data: parts, wires and code |
| `src/parts` | Every part: its pins, picture and settings. `models/` says how it behaves electrically |
| `src/sim` | The simulation. `board/` runs the program, `circuit/` works out volts and amps, and `world.ts` joins them |
| `src/compiler` | Turns a sketch into a program, and explains mistakes in plain words |
| `src/usb` | Sends the program over the USB cable to a real Uno or Nano |
| `src/code` | The code box: colours, suggestions and help for each word |
| `src/editor`, `src/view3d` | The 2D wiring table and the 3D view |
| `src/instruments` | Meter, oscilloscope, serial text, graph and circuit diagram |
| `src/lessons` | The lessons, as data files |
| `src/blocks` | Block coding: the blocks, and the Arduino code made from them |
| `src/share`, `src/organise` | Links that hold a project or a workshop, the organiser page, printed sheets and the certificate |
| `src/extras` | Examples, fault hunts and other extras |
| `src/app`, `src/guide`, `src/save`, `src/styles` | The page around it, pointing at things, saving, and looks |
| `public/compiler` | The Arduino compiler for the browser. Its own README lists where each file comes from |

The simulation runs in a worker, so the page stays quick. When a program reads a pin, the circuit first catches up to that exact moment. [design.md](design.md) explains the choices.

**To add a part,** describe it in `src/parts`, give it a behaviour in `src/parts/models`, add both to the two `index.ts` files, and make its 3D shape in `tools/blender`. **To add an example,** add it to `src/extras/examples.ts` or one of the files beside it; the tests then compile it, run it and check its wires.

## Putting a program on a real board

**Extras, Put it on a real board** sends the program over the USB cable to an Arduino Uno or Nano. The same button is on the page Build it for real. Nothing goes over the internet.

- **Browser:** it needs Web Serial, which Chrome and Edge on a computer have, and a page on https or on this computer.
- **What happens:** the browser asks which port to use. Banao restarts the board through the cable, checks that its chip is an ATmega328P, writes the program, reads every byte back and starts it. Both starter programs (bootloaders) are found: 115200 baud on the Uno and newer Nanos, 57600 baud on older Nanos.
- **Other boards:** the Mega, Uno R4 and ESP boards need the Arduino IDE. The program Banao makes for an ESP board runs only on its stand-in chip.
- **Libraries:** most of them are written for Banao (see below) and have been tried only in the simulator. If a module acts strangely on the real board, upload the same sketch with the Arduino IDE, which uses the original libraries.
- **How it is tested:** `tests/usb` runs Arduino's own two starter programs on a simulated chip, and pulls out the cable, stops halfway, breaks a byte and more. **It has not been tried on a real board yet.**

## What the ESP boards can and cannot do

No complete ESP32 or ESP8266 simulator that is small enough for this site was found. So Banao builds ESP code for a **stand-in chip**: it runs the instructions of the Uno's chip, with more memory, and has the pins of the ESP board. The program it makes cannot be put on a real board, but the same sketch can be uploaded with the Arduino IDE once the board and its libraries are installed there.

What follows the real boards:

- pin names and numbers, and which pins can only listen, measure or give a steady voltage;
- 3.3 V pins that are harmed by 5 V, and the pins that stop the board from starting;
- `analogRead` from 0 to 4095 on the ESP32, and from 0 to 1023 on the ESP8266;
- `analogWrite`, `ledcAttach` and `ledcWrite`, `dacWrite`, `tone`, interrupts, servo, DHT11 and I2C screens;
- 32-bit `int`, and pins that cannot measure while the ESP32 uses Wi-Fi;
- timers, `Ticker`, `EEPROM` and `Preferences`, which keep their values through a restart of the board, but not after Stop;
- FreeRTOS tasks, queues and semaphores, and C++ lists such as `std::vector` and `std::map`.

What is different:

- **The Wi-Fi network is a practice one.** It is called `Banao-WiFi`, and any password works.
- **Web pages of the real internet** open with `HTTPClient` (`ESP8266HTTPClient` on the ESP8266): GET, POST, PUT and headers. The browser fetches the page, so its rules count. Only http and https work, no cookies are sent, and the site must allow other pages to read it (CORS). A sketch gets the first 12,000 bytes, and can ask at most once a second. On the live site, http addresses are changed to https. In hidden checks there is no internet, so GET gives -1.
- **A sketch can serve its own web page** with `WebServer` (`ESP8266WebServer` on the ESP8266). It shows in Instruments, on the tab "Web page", which only appears when the code uses it. Links, forms, `fetch` and `XMLHttpRequest` in the page go to the sketch. The page runs in a closed frame. Its address, 192.168.1.50, works only inside Banao, not on a phone or in another browser tab.
- **MQTT messages** with `PubSubClient`. They go through a practice server inside Banao, whatever name stands in `setServer`. In Instruments, Messages, you can choose the public server instead (broker.hivemq.com, test.mosquitto.org or broker.emqx.io): then everybody can read along.
- **A page that does not open** (CORS, or no internet) can be opened by hand and pasted in Instruments, Blocked page.
- Still missing on the network: web sockets, ESPAsyncWebServer, raw `WiFiClient` connections, an access point and updates over the air (OTA).
- There is no built-in Bluetooth (the Bluetooth module works), and no touch pins, deep sleep or file storage.
- FreeRTOS tasks take turns: another task runs only when one waits, for example with `delay` or `vTaskDelay`. On a real ESP32, two can run at the same time.
- It is slower than a real ESP, so long calculations take more time.
- `double` is only as exact as `float`, about 7 digits.
- There is less room for the program and its variables than on a real board.
- The ESP32 measures in a straight line here. A real one is less exact near 0 V and 3.3 V.

## How much it can take

Measured on a 12-core PC. A slow laptop has about a third of this. When a project is too heavy, it still runs correctly, but slower than real time, and Banao shows the speed beside Run.

| Project | Runs at real speed up to |
|---|---|
| LEDs that blink | about 400 |
| LEDs that fade with `analogWrite` | 120 or more |
| Motors with a transistor and a diode, on `analogWrite` | about 4 to 8 |
| `ledcAttach` at 20 kHz on the ESP32 | fewer than 8 pins at once |
| Switching a pin through `PORTB` without a pause | always slower, about 0.15x |

On the Uno, `sleep_mode()` does not stop the board yet. It also slows down when parts ask for more power than the USB cable gives.

## Libraries

| For | Libraries |
|---|---|
| Movement | Servo, Stepper, AccelStepper |
| Screens and lights | LiquidCrystal_I2C, LiquidCrystal, Adafruit_SSD1306, U8g2 (with U8x8), Adafruit_NeoPixel, FastLED, LedControl, TM1637Display |
| Sensors and buttons | DHT, NewPing, Bounce2, ezButton, Encoder, Keypad, IRremote |
| Talking to other parts | Wire, SPI, SoftwareSerial |
| Time, cards and tilt | RTClib, MFRC522, SD, MPU6050, Adafruit_MPU6050 |
| Data | ArduinoJson, EEPROM |
| Only on the Uno, Nano and Mega | TimerOne |
| Only on the ESP boards | WiFi, HTTPClient (ESP8266HTTPClient), WebServer (ESP8266WebServer), Ticker, Preferences, `Serial2` (ESP32) |

Servo, Wire, DHT and ArduinoJson are the original libraries. The others are written for Banao with the same names and commands, but not every command they have. A sketch that needs another library gets a message that names it.

What is different from the real ones:

- `SoftwareSerial`, and `Serial1` and `Serial2` of the ESP32, cannot listen while they send. One board cannot test them by talking to itself.
- On the Mega, Servo, Wire and DHT are small versions written for Banao, because the original ones here are built for the Uno's chip. Servo uses timer 5, so pins 44 to 46 cannot dim while a servo is attached, and up to 36 servos work. Wire can only lead, not answer as a second board.
- On the Mega, `SoftwareSerial` can listen only on pins 10 to 15, 50 to 53 and A8 to A15, as on the real board.
- Banao's U8g2 is a small version: it is for the SSD1306 screen on SDA and SCL, all its letters have one shape in the size the font's name says, and it has no fonts with small pictures.
- `LedControl` works with one dot display, not with several in a row.
- The clock starts with the time of the computer. `rtc.adjust` works until the next start. Its alarms and the pin SQW work. The pin 32K ticks 32768 times a second when a wire is on it. The simulation then runs at about 2.6 times real speed at most, against 6.5 times without that wire.
- The card reader has one card and one tag. What a sketch writes on them is gone at the next start. The MinimalInterrupt example of its library waits forever in `setup`: take out the `do … while (!bNewInt)` loop.
- Files on the SD card stay after Stop. They are gone when another circuit is opened or the page is closed.
- The pin INT of the tilt sensor tells of new readings and of motion, not of free fall. Its own tilt calculations (DMP) are missing.
- FastLED can drive lights such as WS2812B on one wire, not those with a clock wire.
- The Bluetooth module comes with its own phone on the table. It is not joined to a real phone.

Electrical values of all parts are typical ones, and a real part can differ. Before you build a circuit with a motor or a strong battery, ask someone who knows.

## Licence

Banao is free software under the [GNU General Public License 3.0](LICENSE) only. The Credits page in the app lists everything it uses that others made, and [public/compiler/README.md](public/compiler/README.md) covers the compiler.

Banao is independent. It is not endorsed by Arduino or Espressif, and their names are only used to say which code and boards fit.
