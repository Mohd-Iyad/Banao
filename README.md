# Banao

Banao is an electronics simulator that runs in the browser. You place parts, join them with wires, write real Arduino code, and click Run. It is free, and made for everyone who wants to learn or teach the basics of IoT, electronics and robotics at low cost: enthusiasts, learners, students, and people who run events and workshops. The lessons start from zero, for readers from about ten years old.

- **Lessons:** 25 short lessons and 5 challenges, from a first LED to motors, a screen, the ESP32, Wi-Fi, interrupts and finding faults.
- **Workbench:** build anything you like, in 2D or 3D, with a meter, an oscilloscope, a power supply and a circuit diagram.
- **Python:** the ESP32, ESP32-S3 and ESP32-C3 also run MicroPython, beside C++.
- **Boards:** an Uno-compatible board, a Nano-compatible board, a Mega-compatible board, an ESP32 board (30 pins), an ESP8266 board (NodeMCU style), an ESP32-S3 board (44 pins) and an ESP32-C3 board (30 pins).
- **Parts:** lights, displays, buttons, a keypad, a joystick, a turning knob with clicks, a remote control, a card reader, a clock, sensors, motors, a motor driver, a relay, transistors, a Bluetooth module, a 555 timer, logic gate chips, voltage regulators and more.
- **Blocks:** beginners can snap blocks together on the workbench and see the real code they make.
- **For groups:** choose lessons on the organiser page, send one link, and print a plan, the answers and certificates.
- **Examples:** 63 finished circuits to open, run and change.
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
| `node tools/esp/build.mjs` | Makes the files of the real ESP compiler again. See `tools/esp/README.md` first |
| `node tools/esp32-chip/build.mjs` | Makes the simulated ESP32 again. See `tools/esp32-chip/README.md` first |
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

## What the ESP boards can and cannot do

Banao builds ESP code for a **stand-in chip**, so it starts at once and needs no large download: it runs the instructions of the Uno's chip, with more memory, and has the pins of the ESP board. The program it makes cannot be put on a real board, but the same sketch can be uploaded with the Arduino IDE once the board and its libraries are installed there.

To see if a real board accepts the code too, open **Extras**, **Build it for real**, and click **Check my code**. That downloads the compiler of the real ESP boards (about 10 MB the first time) and runs it in the browser.

Run builds the program that a real board gets, with the real libraries, and a simulated ESP32 ([esp32sim](https://github.com/mikroverk/esp32sim), with changes) or ESP8266 ([esp8266-emulator](https://github.com/digitake/esp8266-emulator), with changes) runs it in the browser. The switch on the same page, **Run on a simulated ESP32** or **ESP8266**, turns this off for both, and the stand-in chip runs instead. It starts as off on computers with 4 GB of memory or less, and where the browser is set to save data. What to know about it:

- It downloads about 11 MB once for the ESP32, 6 MB for the ESP8266, 10 MB for the ESP32-S3 and 12 MB for the ESP32-C3. Building takes a few seconds longer each time the code changes, and it needs a computer that is not too slow.
- Code that a real board does not accept does not start, and the real compiler says why.
- Mistakes show as on a real board. When a function calls itself without end, the Serial monitor shows the crash report and the board starts again.
- Joining the Wi-Fi takes about three seconds on the ESP32, as the real library needs that long.
- https works, but over a plain connection inside Banao: certificates are not checked. The browser opens the real page.
- What the stand-in chip does not know, such as file storage or an added library for ESP boards, still runs here: the real compiler has the last word.
- Hidden checks in lessons use the stand-in chip, and so do programs with `SD_MMC.h` or `SdFat.h`. `SD.h` works on both chips. When the real program cannot be built, the stand-in chip runs too, and the page Build it for real says why.
- **Bluetooth** on the ESP32, both kinds: Bluetooth LE with `BLEDevice.h`, and `BluetoothSerial.h`. The phone is in Instruments, on the tab "Phone", which only appears when the code uses Bluetooth. It connects, reads, writes and listens. It is inside Banao and not joined to a real phone. A board that scans finds one other device, `Banao-BT`, a battery. Pairing is missing, and so are `NimBLE-Arduino` and the callback of `BluetoothSerial`.
- **Sound** on the ESP32 over I2S, with `ESP_I2S.h` or the older `driver/i2s.h`, and the part "Speaker (MAX98357A)". When the simulation runs slower than real time, the sound has gaps. An I2S microphone is missing.
- **Touch pins** on the ESP32: when the code uses `touchRead` or `touchAttachInterrupt`, buttons for a finger on each touch pin show up under "Sensors and controls".
- **Sleep:** light sleep and deep sleep work on the ESP32, with a timer, a button (EXT0 and EXT1) or a touch to wake it. What is in `RTC_DATA_ATTR` stays.
- **Motor control:** the ESP32's motor timers (MCPWM) drive pins, without dead time and carrier, and its pulse counter (PCNT) counts pins.
- The **ESP32-S3 and ESP32-C3** run on a simulated chip in the same way, with their own pins, a colour light on the board, Wi-Fi, web pages, MQTT and Python. Not there yet on these two: Bluetooth, sound over I2S, touch pins, ESP-NOW, and answering on I2C (`Wire.begin(8)`).
- There is no camera: `esp_camera.h` needs another board (ESP32-CAM), and that board is not in Banao.
- Deep sleep works on the simulated ESP8266. Connect D0 to RST, as on a real board, or it does not wake up.

What follows the real boards, on the stand-in chip:

- pin names and numbers, and which pins can only listen, measure or give a steady voltage;
- 3.3 V pins that are harmed by 5 V, and the pins that stop the board from starting;
- `analogRead` from 0 to 4095 on the ESP32, and from 0 to 1023 on the ESP8266;
- `analogWrite`, `ledcAttach` and `ledcWrite`, `dacWrite`, `tone`, interrupts, servo, DHT11 and I2C screens;
- 32-bit `int`, and pins that cannot measure while the ESP32 uses Wi-Fi;
- timers, `Ticker`, `EEPROM` and `Preferences`, which keep their values through a restart of the board, but not after Stop;
- FreeRTOS tasks, queues and semaphores, and C++ lists such as `std::vector` and `std::map`.

What is different on the stand-in chip. The points about the practice network, web pages and messages are true for both:

- **The Wi-Fi network is a practice one.** It is called `Banao-WiFi`, and any password works.
- **Web pages of the real internet** open with `HTTPClient` (`ESP8266HTTPClient` on the ESP8266): GET, POST, PUT and headers. The browser fetches the page, so its rules count. Only http and https work, no cookies are sent, and the site must allow other pages to read it (CORS). A sketch gets the first 12,000 bytes, and can ask at most once a second. On the live site, http addresses are changed to https. In hidden checks there is no internet, so GET gives -1.
- **A sketch can serve its own web page** with `WebServer` (`ESP8266WebServer` on the ESP8266). It shows in Instruments, on the tab "Web page", which only appears when the code uses it. Links, forms, `fetch` and `XMLHttpRequest` in the page go to the sketch. On the simulated chips, `WebSocket` and `EventSource` do too, and the page gets its style and script files from the board, but no pictures. The page runs in a closed frame. Its address, 192.168.1.50, works only inside Banao, not on a phone or in another browser tab.
- **MQTT messages** with `PubSubClient`. They go through a practice server inside Banao, whatever name stands in `setServer`. In Instruments, Messages, you can choose the public server instead (broker.hivemq.com, test.mosquitto.org or broker.emqx.io): then everybody can read along.
- **A page that does not open** (CORS, or no internet) can be opened by hand and pasted in Instruments, Blocked page.
- **A Wi-Fi of the board itself** (`WiFi.softAP`, WiFiManager), on the simulated chips: a practice phone joins it, and the tab "Web page" opens http://192.168.4.1. It does not find the page by itself, as a real phone does with a captive portal.
- Still missing on the network: raw `WiFiClient` connections to other computers, and updates over the air (OTA). The stand-in chip also has no web sockets, ESPAsyncWebServer and access point.
- **ESP-NOW** starts and sends, but there is only one board, so nobody hears it. The program is told that the message arrived. Banao says so under Problems.
- The stand-in chip has no built-in Bluetooth (the Bluetooth module works), no touch pins, no I2S sound, no deep sleep and no file storage. The simulated chips have them, as far as the real board does.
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

**Your own libraries.** Open **Extras**, **Add a library**, and choose the `.zip` file of an Arduino library, for example from GitHub (Code, Download ZIP). It works for all boards. The library stays in the project and in its saved file. If it needs another library, Banao names the file that is missing, and you add that library the same way. What to know about it:

- A project has room for about 1.5 MB of packed libraries.
- A library made for one kind of board does not build on another, and Banao says so.
- On the simulated ESP32 and ESP8266, a library with parts in C works only if the compiler for C++ accepts them too. NimBLE-Arduino does not work for this reason.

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
- The Bluetooth module comes with its own phone on the table. It is not joined to a real phone, and neither is the phone in Instruments.

Electrical values of all parts are typical ones, and a real part can differ. Before you build a circuit with a motor or a strong battery, ask someone who knows.

## Licence

Banao is free software under the [GNU General Public License 3.0](LICENSE) only. The Credits page in the app lists everything it uses that others made, and [public/compiler/README.md](public/compiler/README.md) covers the compiler.

Banao is independent. It is not endorsed by Arduino or Espressif, and their names are only used to say which code and boards fit.
