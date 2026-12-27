// Code that is fine on one board and wrong on another, said before the compiler gives a harder message
import { ESP_NAME as NAME, type EspBoard, is32 } from './boards.ts'
import { type Scan, scan } from './scan.ts'
import type { CodeProblem } from './types.ts'

const NEWER: EspBoard[] = ['esp32s3', 'esp32c3'], ALL32: EspBoard[] = ['esp32', ...NEWER]
interface Rule { on: EspBoard[]; find: RegExp; say: string; help: string; to?: string }
const RULES: Rule[] = [
  { on: ALL32, find: /#\s*include\s*[<"](Servo\.h)[>"]/, say: 'Servo.h does not work on an ESP32.', help: 'The ESP32 has its own library, called ESP32Servo.h. The rest of your code stays the same.', to: 'ESP32Servo.h' },
  { on: ['esp8266'], find: /#\s*include\s*[<"](ESP32Servo\.h)[>"]/, say: 'ESP32Servo.h is for the ESP32.', help: 'On an ESP8266, use Servo.h.', to: 'Servo.h' },
  { on: ['esp8266'], find: /#\s*include\s*[<"](WiFi\.h)[>"]/, say: 'WiFi.h is for the ESP32.', help: 'On an ESP8266, use ESP8266WiFi.h.', to: 'ESP8266WiFi.h' },
  { on: ALL32, find: /#\s*include\s*[<"](ESP8266WiFi\.h)[>"]/, say: 'ESP8266WiFi.h is for the ESP8266.', help: 'On an ESP32, use WiFi.h.', to: 'WiFi.h' },
  { on: ALL32, find: /#\s*include\s*[<"](ESP8266HTTPClient\.h)[>"]/, say: 'ESP8266HTTPClient.h is for the ESP8266.', help: 'On an ESP32, use HTTPClient.h.', to: 'HTTPClient.h' },
  { on: ['esp8266'], find: /#\s*include\s*[<"](HTTPClient\.h)[>"]/, say: 'HTTPClient.h is for the ESP32.', help: 'On an ESP8266, use ESP8266HTTPClient.h.', to: 'ESP8266HTTPClient.h' },
  { on: ALL32, find: /#\s*include\s*[<"](ESP8266WebServer\.h)[>"]/, say: 'ESP8266WebServer.h is for the ESP8266.', help: 'On an ESP32, use WebServer.h, and the name WebServer.', to: 'WebServer.h' },
  { on: ['esp8266'], find: /#\s*include\s*[<"](WebServer\.h)[>"]/, say: 'WebServer.h is for the ESP32.', help: 'On an ESP8266, use ESP8266WebServer.h, and the name ESP8266WebServer.', to: 'ESP8266WebServer.h' },
  { on: ALL32, find: /\b(ledcSetup|ledcAttachPin)\s*\(/, say: 'This is the old way to dim on an ESP32.', help: 'New versions use ledcAttach(pin, 5000, 8); once, and then ledcWrite(pin, value); Or use analogWrite(pin, value);' },
  { on: ALL32, find: /\b(timerAlarmWrite|timerAlarmEnable|timerAlarmDisable|timerBegin(?=\s*\([^(),]+,))/, say: 'This is the old way to use a timer of the ESP32.', help: 'New versions use timer = timerBegin(1000000); then timerAttachInterrupt(timer, &tick); and then timerAlarm(timer, 200000, true, 0); for every 0.2 seconds.' },
  { on: ALL32, find: /#\s*include\s*[<"](avr\/pgmspace\.h)[>"]/, say: 'avr/pgmspace.h is for the Uno.', help: 'The ESP32 has its own copy, called pgmspace.h. The rest of your code stays the same.', to: 'pgmspace.h' },
  { on: [...ALL32, 'esp8266'], find: /#\s*include\s*[<"](TimerOne\.h)[>"]/, say: 'TimerOne.h does not work on this board.', help: 'On this board, use Ticker.h. For example: Ticker beat; and then beat.attach(0.5, tick);' },
  { on: NEWER, find: /\b(dacWrite)\s*\(/, say: 'This board cannot give any voltage you like.', help: 'Only pins 25 and 26 of the first ESP32 can. Use analogWrite(pin, value); it switches a pin on and off very fast.' },
  { on: NEWER, find: /#\s*include\s*[<"](BluetoothSerial\.h)[>"]/, say: 'This board does not have this kind of Bluetooth.', help: 'Only the first ESP32 has it. The newer ones have Bluetooth LE.' },
  { on: NEWER, find: /#\s*include\s*[<"](BLE\w+\.h|NimBLE\w+\.h)[>"]/, say: 'Banao cannot do Bluetooth on this board yet.', help: 'A real one can. Here, use the first ESP32: its Bluetooth works with the phone in Instruments.' },
  { on: NEWER, find: /#\s*include\s*[<"](esp_now\.h)[>"]/, say: 'Banao cannot do ESP-NOW on this board yet.', help: 'A real one can. Here, use the first ESP32 or an ESP8266.' },
  { on: ['esp32c3'], find: /\b(touchRead|touchAttachInterrupt)\s*\(/, say: 'This board has no touch pins.', help: 'The first ESP32 has them. Here, use a button or the touch sensor.' },
  { on: ['esp32s3'], find: /\b(touchRead|touchAttachInterrupt)\s*\(/, say: 'Banao cannot do touch pins on this board yet.', help: 'A real one can. Here, use the first ESP32, or the touch sensor.' },
  { on: ['esp8266'], find: /\b(ledc\w+|dacWrite)\s*\(/, say: 'Only the ESP32 can do this.', help: 'On an ESP8266, use analogWrite(pin, value);' },
]
/** Things a real ESP can do and Banao cannot yet */
const NOT_HERE = /\b(HTTPUpdate|ArduinoOTA|WebSocketsServer|AsyncWebServer|configTime|getLocalTime|esp_now_\w+|esp_sleep\w*|softAP|ulTaskNotifyTake|xTaskNotify\w*|xEventGroup\w*|timerRead|timerWrite|ESP\.(?!restart|getFreeHeap)\w+|WiFiServer|BluetoothSerial|BLEDevice|esp_deep_sleep\w*|touchRead|SPIFFS|LittleFS|Serial1)\b/

/** The ESP32 has all its serial ports in Banao */
const NOT_ON_32 = new RegExp(NOT_HERE.source.replace('|Serial1', ''))

/** Numbers of the pins that wires can reach, and how to name good ones */
const PINS: Record<EspBoard, { has: number[]; use: string }> = {
  esp32: { has: [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39], use: 'Good pins are 4, 13, 16 to 19, 21 to 23, 25 to 27, 32 and 33.' },
  esp8266: { has: [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17], use: 'Use the names on the board, like D1 or D5.' },
  esp32s3: { has: [...Array.from({ length: 22 }, (_, i) => i), ...Array.from({ length: 14 }, (_, i) => i + 35)], use: 'Good pins are 1, 2, 4 to 18, 21, 38 to 42 and 47.' },
  esp32c3: { has: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 18, 19, 20, 21], use: 'Good pins are 0 to 7 and 10.' },
}
/** Names of pins that other boards have */
const NO_NAME: Record<EspBoard, RegExp> = { esp32: /^(A[12]|D\d)$/, esp8266: /^A[1-7]$/, esp32s3: /^D\d$/, esp32c3: /^(A[6-9]|A1\d|D\d)$/ }
const TAKES_PIN = ['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'tone', 'pulseIn', 'ledcAttach', 'attach', 'DHT']
/** Pins of another board: the first use of a number or name this board does not have */
function strangePins(s: Scan, board: EspBoard): CodeProblem[] {
  const { tokens: T } = s, out: CodeProblem[] = [], own = new Set(s.names.map(n => n.name)), value = new Map<string, { n: number; line: number }>()
  for (const t of T) { const d = t.k === '#' && /^#\s*define\s+(\w+)\s+(\d+)\s*$/.exec(t.v); if (d) value.set(d[1], { n: +d[2], line: t.line }) }
  T.forEach((t, i) => { if (t.k === 'w' && own.has(t.v) && T[i + 1]?.v === '=' && T[i + 2]?.k === 'n' && /^[;,]$/.test(T[i + 3]?.v ?? '') && !value.has(t.v)) value.set(t.v, { n: +T[i + 2].v, line: t.line }) })
  const add = (line: number, pin: string, raw: string) => { if (!out.some(p => p.line === line)) out.push({ line, title: `Line ${line}: the ${NAME[board]} board has no pin ${pin}.`, help: PINS[board].use, raw }) }
  T.forEach((t, i) => {
    if (t.k !== 'w') return
    if (!own.has(t.v) && NO_NAME[board].test(t.v)) return add(t.line, t.v, `no pin ${t.v}`)
    const j = t.v === 'DHT' && T[i + 1]?.k === 'w' ? i + 2 : i + 1
    if (!TAKES_PIN.includes(t.v) || T[j]?.v !== '(' || (t.v === 'attach' && T[i - 1]?.v !== '.') || own.has(t.v)) return
    const p = T[j + 1], at = p?.k === 'n' && /^\d+$/.test(p.v) ? { n: +p.v, line: p.line } : p?.k === 'w' && /^[,)]$/.test(T[j + 2]?.v ?? '') ? value.get(p.v) : undefined
    if (at && !PINS[board].has.includes(at.n)) add(at.line, String(at.n), `no pin ${at.n}`)
  })
  return out
}

/** The same lines, but empty where #ifdef ESP32 and its friends leave them out for this board. Other questions count as yes. */
export function linesFor(code: string, board: EspBoard): string {
  const mine = is32(board) ? ['ESP32', 'ARDUINO_ARCH_ESP32', `CONFIG_IDF_TARGET_${board.toUpperCase()}`] : ['ESP8266', 'ARDUINO_ARCH_ESP8266'], others = ['CONFIG_IDF_TARGET_ESP32', 'CONFIG_IDF_TARGET_ESP32S3', 'CONFIG_IDF_TARGET_ESP32C3', 'ESP32', 'ESP8266', 'ARDUINO_ARCH_ESP32', 'ARDUINO_ARCH_ESP8266', 'ARDUINO_ARCH_AVR', '__AVR__', '__AVR_ATmega328P__'].filter(x => !mine.includes(x))
  /** true, false, or null when it asks something else */
  const one = (q: string): boolean | null => { const m = /^\s*(!?)\s*(?:defined\s*\(?\s*)?(\w+)\s*\)?\s*$/.exec(q); return !m ? null : mine.includes(m[2]) ? !m[1] : others.includes(m[2]) ? !!m[1] : null }
  const ask = (q: string): boolean | null => {
    if (q.includes('||')) { const all = q.split('||').map(one); return all.includes(true) ? true : all.includes(null) ? null : false }
    const all = q.split('&&').map(one); return all.includes(false) ? false : all.includes(null) ? null : true
  }
  /** For each open #if: is this part used, and was one before it surely used? */
  const open: { on: boolean; done: boolean }[] = [], next = (a: boolean | null, done: boolean) => ({ on: !done && a !== false, done: done || a === true })
  return code.split('\n').map(text => {
    const m = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(.*?)\s*(?:\/[/*].*)?$/.exec(text)
    if (!m) return open.every(x => x.on) ? text : ''
    const [, how, q] = m, top = open.at(-1)
    if (how === 'endif') open.pop()
    else if (how === 'else' || how === 'elif') { if (top) open[open.length - 1] = next(how === 'else' ? true : ask(q), top.done) }
    else { const a = ask(q); open.push(next(how === 'ifndef' && a !== null ? !a : a, false)) }
    return ''
  }).join('\n')
}

export function espMistakes(whole: string, board: EspBoard): CodeProblem[] {
  const code = linesFor(whole, board), s = scan(code), lines = code.split('\n'), out: CodeProblem[] = []
  const real = new Set(s.tokens.map(t => t.line))
  lines.forEach((text, i) => {
    const line = i + 1, bare = text.replace(/\/\/.*$/, ''); if (!real.has(line)) return
    for (const r of RULES) { const m = r.on.includes(board) && r.find.exec(bare); if (m) out.push({ line, title: `Line ${line}: ${r.say}`, help: r.help, raw: `not for ${NAME[board]}: ${m[1]}`, ...(r.to ? { fix: { label: `Change it to ${r.to}`, line, text: text.replace(m[1], r.to) } } : {}) }) }
    const no = (is32(board) ? NOT_ON_32 : NOT_HERE).exec(bare.replace(/"[^"]*"/g, x => /^\s*#/.test(bare) ? x : '""'))
    if (no && !out.some(p => p.line === line)) out.push({ line, title: `Line ${line}: Banao cannot do ${no[1]} yet.`, help: `A real ${NAME[board]} can. Here you can use its pins, tasks, timers, Serial, WiFi, HTTPClient, a web server, messages with PubSubClient, and the libraries for sensors, screens, lights and motors.`, raw: `not in Banao: ${no[1]}` })
  })
  for (const p of strangePins(s, board)) if (!out.some(q => q.line === p.line)) out.push(p)
  return out.sort((a, b) => a.line - b.line)
}
