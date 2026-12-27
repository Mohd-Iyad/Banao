// Compiles the extra libraries for one board: node libs.mjs <board> [names]
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { base, binutil, HERE, json, reader, walk, whole } from './common.mjs'
const { compileFirmware, libraryFromPackage } = await import(whole)
const [board, ...only] = process.argv.slice(2), SRC = join(HERE, 'libraries'), out = join(HERE, 'libs', board), esp32 = board !== 'nodemcu'; mkdirSync(out, { recursive: true })
const OBJCOPY = binutil(board, 'objcopy')
/** The board without the libraries that arduino-wasm brings in another version, or the compiler takes those */
const without = name => { const f = `boards/${board}.json`, m = json(f); m.libraries = m.libraries.filter(l => l.name !== name); return new Map([[f, Buffer.from(JSON.stringify(m))]]) }
/** Folder, and the header that a sketch includes */
const LIBS = { PubSubClient: 'PubSubClient.h', ezButton: 'ezButton.h', Stepper: 'Stepper.h', RTClib: 'RTClib.h', MPU6050: 'MPU6050.h', MFRC522: 'MFRC522.h', LiquidCrystal: 'LiquidCrystal.h', LedControl: 'LedControl.h', Keypad: 'Keypad.h', IRremote: 'IRremote.hpp', Encoder: 'Encoder.h', Bounce2: 'Bounce2.h', ArduinoJson: 'ArduinoJson.h', Adafruit_MPU6050: 'Adafruit_MPU6050.h', AccelStepper: 'AccelStepper.h', TM1637: 'TM1637Display.h', ...esp32 && { EspSoftwareSerial: 'SoftwareSerial.h' }, /* 3.2.1, which arduino-wasm brings, hangs on the S3 */ ...board === 'esp32-s3' && { ESP32Servo: 'ESP32Servo.h' }, OneWire: 'OneWire.h', DallasTemperature: 'DallasTemperature.h', Adafruit_BME280_Library: 'Adafruit_BME280.h', Adafruit_BMP280_Library: 'Adafruit_BMP280.h', HX711_Arduino_Library: 'HX711.h', BH1750: 'BH1750.h', Adafruit_INA219: 'Adafruit_INA219.h', TinyGPSPlus: 'TinyGPSPlus.h', Adafruit_PWM_Servo_Driver_Library: 'Adafruit_PWMServoDriver.h', Adafruit_ILI9341: 'Adafruit_ILI9341.h', Adafruit_PCD8544: 'Adafruit_PCD8544.h', Adafruit_ADS1X15: 'Adafruit_ADS1X15.h', U8g2: 'U8g2lib.h', FastLED: 'FastLED.h' }
/** A library that is only there while another one is compiled */
const BESIDE = { DallasTemperature: 'OneWire' }
/** Never needed: other chips, tests, and the fonts, which are sent one by one */
const SKIP = /(^|\/)(examples?|tests?|extras?|docs?|\.github|ci|tools)\/|u8g2_fonts\.c$|u8x8_fonts\.c$|platforms\/(NEVER|arm|wasm|stub|apollo3|posix|win|apple|neopixelbus|adafruit|teensy)\//i
for (const [i, [name, header]] of Object.entries(LIBS).entries()) {
  if (only.length && !only.includes(name)) continue
  const dir = join(SRC, name), root = join(dir, readdirSync(dir)[0]), files = new Map()
  for (const f of walk(root)) { const p = relative(root, f).replaceAll('\\', '/'); if (!SKIP.test(p) && /\.(h|hh|hpp|hxx|inc|tcc|ipp|c|cc|cpp|cxx|S)$|^library\.(json|properties)$/.test(p) || p === 'keywords.txt') files.set(p, name === 'LedControl' ? Buffer.from(readFileSync(f, 'latin1').replace('<avr/pgmspace.h>', '<pgmspace.h>'), 'latin1') : readFileSync(f)) }
  const beside = BESIDE[name] && join(SRC, BESIDE[name], readdirSync(join(SRC, BESIDE[name]))[0]), others = beside ? walk(beside).map(f => [relative(beside, f).replaceAll('\\', '/'), f]).filter(([p]) => /\.(h|cpp)$/.test(p) && !SKIP.test(p)).map(([p, f]) => ({ path: `lib/${BESIDE[name]}/${p}`, content: readFileSync(f, 'utf8') })) : []
  const t = Date.now(), dec = new TextDecoder(), r = await compileFirmware({ board, files: [{ path: 'sketch.ino', content: `#include <${header}>\nvoid setup() {}\nvoid loop() {}\n` }, ...[...files].map(([p, d]) => ({ path: `lib/${name}/${p}`, content: dec.decode(d) })), ...others] }, { packBaseUrl: base, fetch: reader(without(name)), usePch: false, cacheStorage: false, cache: false, keepIntermediates: true })
  if (!r.ok) { console.log('NO ', name, r.errors.slice(0, 4).map(e => `${e.file}:${e.line} ${e.message}`).join(' | ').slice(0, 700), r.log.slice(-300)); continue }
  const { entry } = libraryFromPackage(files, { name, version: '', dirName: name }, { frameworks: ['arduino'], platform: esp32 ? 'espressif32' : 'espressif8266', storage: '/opt/pio-libs/all', cliStorage: '/opt/pio-libs/all', order: 10 + i })
  const mine = p => p.includes(`/${name}/`) || p.endsWith(`/lib${name}.a`), paths = [...r.link.objects, ...r.link.archives].filter(p => /\/lib[0-9a-f]{3}\//.test(p) && mine(p)), objects = []
  for (const p of paths) { const d = r.intermediates.get(`/work/project/${p}`); if (!d) { console.log('   lost', p); continue } const f = join(out, `${name}-${objects.length}.bin`); writeFileSync(f, d); execFileSync(OBJCOPY, ['--strip-debug', f]); objects.push({ path: p, bin: `${name}-${objects.length}.bin` }) }
  entry.origin = 'allowed'; delete entry.scan.dependencies; delete entry.scan.ldfMode
  writeFileSync(join(out, `${name}.json`), JSON.stringify({ name, header, entry, objects, headers: [...files].filter(([p]) => /\.(h|hh|hpp|hxx|inc|tcc|ipp|cpp\.hpp)$/.test(p)).map(([p, d]) => [p, dec.decode(d)]) }))
  console.log('ok ', name.padEnd(18), String(Date.now() - t).padStart(6), 'ms', objects.length, 'pieces', objects.reduce((n, o) => n + readFileSync(join(out, o.bin)).length, 0), 'bytes')
}
