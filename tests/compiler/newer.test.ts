// The simulated ESP32-S3 and ESP32-C3 from end to end: the compiler of the real board makes programs in headless Edge, and the chip runs them in a circuit
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openChip } from '../../src/compiler/realChip'
import { EXAMPLES } from '../../src/extras/examples'
import type { ChipFiles, ChipMap, Program } from '../../src/compiler/types'
import type { WorldOptions } from '../../src/sim/world'
import { circuit, createWorld, run } from '../sim/kit'

const PORT = 4811, HTML = `<!doctype html><script type="module">import { realCheck } from '/src/compiler/real.ts';window.make=async(c,b)=>{const r=await realCheck(c,b,()=>{});if(!r.ok)return JSON.stringify(r);const a=r.app.bytes;let s='';for(let i=0;i<a.length;i+=30000)s+=String.fromCharCode(...a.subarray(i,i+30000));return{bytes:btoa(s),map:r.app.map}}</script>`
type Make = (code: string, board: string) => Promise<{ bytes: string; map: ChipMap } | string>
let server: ViteDevServer, browser: Browser, page: Page
beforeAll(async () => {
  server = await createServer({ server: { port: PORT, hmr: false }, logLevel: 'error', plugins: [{ name: 'page', configureServer(s) { s.middlewares.use((q, r, next) => { if (q.url !== '/newer-test.html') return next(); r.setHeader('content-type', 'text/html'); r.end(HTML) }) } }] })
  await server.listen(); browser = await chromium.launch({ channel: 'msedge', headless: true }); page = await browser.newPage(); await page.goto(`${server.resolvedUrls!.local[0]}newer-test.html`); await page.waitForFunction(() => 'make' in window)
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })

// out and out2: any pins. An OLED is on the usual two-wire pins, a card reader on the usual SPI pins.
const BOARDS = {
  esp32s3: { name: 'ESP32-S3', mhz: 240, cores: 2, light: '48', out: '5', out2: '6', in: '4', knob: '1', spi: { SDA: '10', SCK: '12', MOSI: '11', MISO: '13', RST: '14' } },
  esp32c3: { name: 'ESP32-C3', mhz: 160, cores: 1, light: '8', out: '1', out2: '3', in: '10', knob: '0', spi: { SDA: '7', SCK: '4', MOSI: '6', MISO: '5', RST: '2' } },
} as const
describe.each(Object.keys(BOARDS) as (keyof typeof BOARDS)[])('%s', board => {
  const B = BOARDS[board]; let chip: ChipFiles
  beforeAll(async () => { chip = await openChip(new Uint8Array(gunzipSync(readFileSync(`public/esp/chip/v2/chip-${board}.pack`)))) })
  const make = async (code: string): Promise<Program> => {
    const r = await page.evaluate(([c, b]) => (window as unknown as { make: Make }).make(c, b), [code, board] as const); if (typeof r === 'string') throw new Error(r)
    return { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0, app: { bytes: new Uint8Array(Buffer.from(r.bytes, 'base64')), map: r.map } }
  }
  const world = async (parts: Parameters<typeof circuit>[0], wires: string[], code: string, options: WorldOptions = {}) => createWorld(circuit({ u: board, ...parts }, wires), await make(code), { chip, ...options })
  // Without what the core itself writes about its own work
  const lines = (s: string) => s.trim().split('\r\n').filter(l => !/^\[ *\d+\]\[E\]/.test(l))

  test('is the right chip, and its light has any colour', async () => {
    const w = await world({}, [], `void setup() {
  Serial.begin(115200); Serial.println(ESP.getChipModel()); Serial.println(ESP.getCpuFreqMHz()); Serial.println(ESP.getChipCores());
  pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH); delay(100); digitalWrite(LED_BUILTIN, LOW); delay(100); rgbLedWrite(RGB_BUILTIN, 200, 30, 0);
}
void loop() { delay(10); }
`)
    run(w, .05); let f = w.frame(); expect(lines(f.serial)).toEqual([B.name, `${B.mhz}`, `${B.cores}`]); expect(f.parts.u).toMatchObject({ on: true, rgb: '404040', L: 64 / 255 })
    run(w, .1); expect(w.frame().parts.u).toMatchObject({ rgb: '000000', L: 0 }); run(w, .1); f = w.frame(); expect(f.parts.u.rgb).toBe('c81e00'); expect(f.faults).toEqual([])
  }, 180_000)
  test('a button, a knob, a level, a note, and the line that runs', async () => {
    const w = await world({ b: 'button', k: 'potentiometer', r: ['resistor', { ohms: 220 }], l: 'led' }, [`u:${B.in} - b:1a`, 'b:2a - u:GND.1', 'k:GND - u:GND.1', 'k:VCC - u:3V3', `k:SIG - u:${B.knob}`, `u:${B.out} - r:1`, 'r:2 - l:A', 'l:K - u:GND.1'],
      `void setup() {
  Serial.begin(115200);
  pinMode(${B.in}, INPUT_PULLUP);
  tone(${B.out2}, 440);
}
void loop() {
  analogWrite(${B.out}, digitalRead(${B.in}) ? 64 : 255);
  Serial.println(analogReadMilliVolts(${B.knob}));
  delay(20);
}
`, { controls: { 'k.turn': .5 } })
    run(w, .3); w.frame(); run(w, .2); let f = w.frame(); expect(Number(lines(f.serial).at(-1))).toBeGreaterThan(1600); expect(Number(lines(f.serial).at(-1))).toBeLessThan(1700)
    expect(f.pins[B.out].duty).toBeCloseTo(.25, 1); expect(f.pins[B.out2].duty).toBeCloseTo(.5, 1); expect(f.line).toBe(9); expect(f.faults).toEqual([])
    w.control('b', 'down', true); run(w, .1); w.frame(); run(w, .1); f = w.frame(); expect(f.pins[B.out].duty).toBeCloseTo(1, 1); expect(Number(f.parts.l.bright)).toBeGreaterThan(.2)
  }, 180_000)
  test('a screen, a temperature sensor, a servo and a light stick with their libraries', async () => {
    const w = await world({ o: 'oled', d: 'dht11', s: 'servo', n: 'neopixel' }, ['o:GND - u:GND.1', 'o:VCC - u:3V3', 'o:SDA - u:8', 'o:SCL - u:9', 'd:VCC - u:3V3', 'd:GND - u:GND.1', `d:DATA - u:${B.in}`, 's:GND - u:GND.1', 's:V+ - u:VIN', `s:SIG - u:${B.out}`, 'n:GND - u:GND.1', 'n:5V - u:VIN', `n:DIN - u:${B.out2}`],
      `#include <Wire.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include <ESP32Servo.h>
#include <Adafruit_NeoPixel.h>
Adafruit_SSD1306 screen(128, 64, &Wire, -1); DHT dht(${B.in}, DHT11); Servo arm; Adafruit_NeoPixel stick(8, ${B.out2}, NEO_GRB + NEO_KHZ800);
void setup() {
  Serial.begin(115200); Serial.println(screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)); screen.clearDisplay(); screen.fillRect(0, 0, 64, 32, SSD1306_WHITE); screen.display();
  dht.begin(); arm.attach(${B.out}); arm.write(30); stick.begin(); stick.setPixelColor(2, stick.Color(0, 90, 255)); stick.show(); delay(1200); Serial.println(dht.readTemperature());
}
void loop() { delay(50); }
`, { controls: { 'd.temp': 31 } })
    run(w, 2.5); const f = w.frame(); expect(lines(f.serial)).toEqual(['1', '31.00']); expect(String(f.parts.n.rgb)).toMatch(/^0{12}005aff0+$/); expect(Number(f.parts.s.angle)).toBeGreaterThan(25); expect(Number(f.parts.s.angle)).toBeLessThan(35)
    expect(JSON.stringify(f.parts.o).length).toBeGreaterThan(200)
  }, 180_000)
  test('SPI, interrupts, timers, tasks, and settings that stay', async () => {
    const { spi } = B, w = await world({ r: 'rfid', b: 'button' }, ['r:3V3 - u:3V3', 'r:GND - u:GND.1', ...Object.entries(spi).map(([a, p]) => `r:${a} - u:${p}`), `b:1a - u:${B.in === '4' ? '5' : B.in}`, 'b:2a - u:GND.1'],
      `#include <SPI.h>
#include <MFRC522.h>
#include <Preferences.h>
#include <Ticker.h>
MFRC522 reader(SS, ${spi.RST}); Preferences keep; Ticker beat; volatile int presses = 0, beats = 0, ticks = 0, works = 0; hw_timer_t *t; QueueHandle_t box;
void IRAM_ATTR pressed() { presses++; }
void IRAM_ATTR tick() { ticks++; }
void work(void *) { for (int i = 0;; i++) { xQueueSend(box, &i, portMAX_DELAY); vTaskDelay(pdMS_TO_TICKS(50)); } }
void setup() {
  Serial.begin(115200); SPI.begin(); reader.PCD_Init(); Serial.println(reader.PCD_ReadRegister(MFRC522::VersionReg), HEX);
  keep.begin("me", false); int n = keep.getInt("n", 4); keep.putInt("n", n + 1); Serial.println(keep.getInt("n")); keep.end();
  pinMode(${B.in === '4' ? '5' : B.in}, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(${B.in === '4' ? '5' : B.in}), pressed, FALLING);
  beat.attach_ms(100, []() { beats++; }); t = timerBegin(1000000); timerAttachInterrupt(t, &tick); timerAlarm(t, 10000, true, 0);
  box = xQueueCreate(4, sizeof(int)); xTaskCreate(work, "work", 4096, NULL, 1, NULL);
}
void loop() { int i; while (xQueueReceive(box, &i, 0)) works = i; if (millis() > 1000) { Serial.printf("%d %d %d %d\\n", presses, beats, ticks, works); delay(60000); } delay(5); }
`)
    run(w, .5); w.control('b', 'down', true); run(w, .1); w.control('b', 'down', false); run(w, .7); const [version, n, all] = lines(w.frame().serial), [presses, beats, ticks, works] = all.split(' ').map(Number)
    expect(version).toMatch(/^9[12]$/); expect(n).toBe('5'); expect(presses).toBe(1); expect(Math.abs(beats - 9)).toBeLessThan(2); expect(Math.abs(ticks - beats * 10 - 5)).toBeLessThan(7); expect(Math.abs(works - 19)).toBeLessThan(3)
  }, 180_000)
  test('Wi-Fi with any password, a safe page, and a visitor', async () => {
    const net: string[] = [], w = await world({}, [], '#include <WiFi.h>\n#include <HTTPClient.h>\n#include <WebServer.h>\nWebServer server(80);\nvoid setup() {\n  Serial.begin(115200);\n  WiFi.begin("Banao-WiFi", "anything");\n  while (WiFi.status() != WL_CONNECTED) delay(50);\n  Serial.println(WiFi.localIP());\n  HTTPClient http;\n  http.begin("https://example.com/a");\n  Serial.println(http.GET());\n  Serial.println(http.getString());\n  http.end();\n  server.on("/", []() { server.send(200, "text/plain", "Hi " + server.arg("n")); });\n  server.begin();\n}\nvoid loop() { server.handleClient(); }\n', { net: (_, t) => { net.push(t) } }); let said = ''
    const until = (n: number) => { for (let i = 0; i < 80 && net.length < n; i++) { run(w, .1); said += w.frame().serial } }
    until(1); expect(net[0]).toMatch(/^GET\nhttps:\/\/example\.com\/a\n/); w.page(200, new TextEncoder().encode('hello')); run(w, .8); said += w.frame().serial
    expect(said).toBe('192.168.1.50\r\n200\r\nhello\r\n'); w.visit('7\nGET\n/?n=you\n'); until(2); expect(net[1]).toMatch(/^7\n200\ntext\/plain\n[^]*Hi you$/)
  }, 180_000)
  test('it hears the Serial monitor, starts again, and says which pin cannot measure', async () => {
    const no = board === 'esp32s3' ? '40' : '10', w = await world({}, [], `void setup() { Serial.begin(115200); Serial.println("start"); analogRead(${no}); }\nvoid loop() { if (Serial.available()) Serial.write(Serial.read() + 1); }\n`)
    run(w, .1); w.serial('AB'); run(w, .05); let f = w.frame(); expect(f.serial).toMatch(/^start\r\n.*is not ADC pin!\r\nBC$/); expect(f.faults.map(x => x.symptom)).toEqual([`Pin ${no} cannot measure.`]); w.reset(); run(w, .1); f = w.frame(); expect(f.serial).toContain('start')
  }, 180_000)

  test('runs its example, and the light has the right colour', async () => {
    const p = EXAMPLES.find(e => e.id === (board === 'esp32s3' ? 's3-colour-wheel' : 'c3-warm-light'))!.project, w = createWorld(p, await make(p.code[0].text), { chip }), light = (part: string, id: string, v: number) => { w.control(part, id, v); run(w, 2.3); const f = w.frame(); expect(f.faults).toEqual([]); return String(f.parts.esp.rgb) }
    if (board === 'esp32c3') expect([10, 22, 35].map(t => light('dht1', 'temp', t))).toEqual(['000050', '005000', '500000'])
    else { expect(light('pot1', 'turn', 0)).toBe('3c0000'); expect(light('pot1', 'turn', .5)).toMatch(/^00[1-3][0-9a-f][0-3][0-9a-f]$/) }
  }, 60_000)
})
