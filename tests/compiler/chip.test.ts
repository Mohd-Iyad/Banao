// The simulated ESP32 and ESP8266 from end to end: the compiler of the real board makes programs in headless Edge, and the chip runs them in a circuit
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { open8266, openChip } from '../../src/compiler/realChip'
import type { Chip8266Files, ChipFiles, ChipMap, Program } from '../../src/compiler/types'
import { EXAMPLES } from '../../src/extras/examples'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, kinds, run } from '../sim/kit'
import { fromZip, type Library } from '../../src/libraries/library'
import type { PhoneView } from '../../src/sim/phone'
import type { SocketSays } from '../../src/sim/socket'
import { BLINKY, pack, SKETCH } from '../libraries/pack'

const PORT = 4809, HTML = `<!doctype html><script type="module">import { realCheck } from '/src/compiler/real.ts';window.make=async(c,b,libs)=>{const r=await realCheck(c,b,()=>{},undefined,libs);if(!r.ok)return JSON.stringify(r);const a=r.app.bytes;let s='';for(let i=0;i<a.length;i+=30000)s+=String.fromCharCode(...a.subarray(i,i+30000));return{bytes:btoa(s),map:r.app.map}}</script>`
declare global { interface Window { make(code: string, board: string, libs: Library[]): Promise<{ bytes: string; map: ChipMap } | string> } }
let server: ViteDevServer, browser: Browser, page: Page, chip: ChipFiles, small: Chip8266Files
beforeAll(async () => {
  chip = await openChip(new Uint8Array(gunzipSync(readFileSync('public/esp/chip/v2/chip.pack')))); small = await open8266(new Uint8Array(gunzipSync(readFileSync('public/esp/chip/v2/chip8266.pack'))))
  server = await createServer({ server: { port: PORT, strictPort: true, hmr: false }, logLevel: 'error', plugins: [{ name: 'page', configureServer(s) { s.middlewares.use((q, r, next) => { if (q.url !== '/chip-test.html') return next(); r.setHeader('content-type', 'text/html'); r.end(HTML) }) } }] })
  await server.listen(); browser = await chromium.launch({ channel: 'msedge', headless: true }); page = await browser.newPage(); await page.goto(`http://127.0.0.1:${PORT}/chip-test.html`); await page.waitForFunction(() => 'make' in window)
}, 120_000)
afterAll(async () => { await browser?.close(); await server?.close() })
const make = async (code: string, board = 'esp32', libs: Library[] = []): Promise<Program> => {
  const r = await page.evaluate(([c, b, l]) => window.make(c, b, l), [code, board, libs] as const); if (typeof r === 'string') throw new Error(r)
  return { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0, app: { bytes: new Uint8Array(Buffer.from(r.bytes, 'base64')), map: r.map } }
}

test('a light, a button, a knob, and the line that runs', async () => {
  const p = await make('const int LED = 4, BUTTON = 18;\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT_PULLUP);\n}\nvoid loop() {\n  digitalWrite(LED, !digitalRead(BUTTON));\n  Serial.println(analogRead(34));\n  delay(20);\n}\n')
  const w = createWorld(circuit({ u: 'esp32', b: 'button', k: 'potentiometer' }, ['u:18 - b:1a', 'b:2a - u:GND.1', 'k:GND - u:GND.1', 'k:VCC - u:3V3', 'k:SIG - u:34']), p, { chip, controls: { 'k.turn': 1 } })
  run(w, 0.2); let f = w.frame(); expect(Number(f.serial.trim().split('\r\n').at(-1))).toBeGreaterThan(4000); expect(f.pins['4']?.high).toBeFalsy(); expect(f.line).toBe(10)
  w.control('b', 'down', true); run(w, 0.1); f = w.frame(); expect(f.pins['4']?.high).toBeTruthy()
  // A time that is no whole number of clock cycles must not hang
  const t = w.t; w.run(w.cycle + 16e6 / 30); expect(w.t).toBeGreaterThan(t)
}, 120_000)
test('Wi-Fi with any password, a safe page, and a visitor', async () => {
  const p = await make('#include <WiFi.h>\n#include <HTTPClient.h>\n#include <WebServer.h>\nWebServer server(80);\nvoid setup() {\n  Serial.begin(115200);\n  WiFi.begin("Banao-WiFi", "anything");\n  while (WiFi.status() != WL_CONNECTED) delay(50);\n  Serial.println(WiFi.localIP());\n  HTTPClient http;\n  http.begin("https://example.com/a");\n  Serial.println(http.GET());\n  Serial.println(http.getString());\n  http.end();\n  server.on("/", []() { server.send(200, "text/plain", "Hi " + server.arg("n")); });\n  server.begin();\n}\nvoid loop() { server.handleClient(); }\n')
  const net: string[] = [], w = createWorld(circuit({ u: 'esp32' }, []), p, { chip, net: (_, t) => { net.push(t) } }); let said = ''
  const until = (n: number) => { for (let i = 0; i < 80 && net.length < n; i++) { run(w, 0.1); said += w.frame().serial } }
  until(1); expect(net[0]).toMatch(/^GET\nhttps:\/\/example\.com\/a\n/); w.page(200, new TextEncoder().encode('hello')); run(w, 0.8); said += w.frame().serial
  expect(said).toBe('192.168.1.50\r\n200\r\nhello\r\n'); w.visit('7\nGET\n/?n=you\n'); until(2); expect(net[1]).toMatch(/^7\n200\ntext\/plain\n[^]*Hi you$/)
}, 180_000)
test('a function that calls itself without end stops the board, as on a real one', async () => {
  const p = await make('int deep(int n) {\n  volatile char a[20];\n  a[0] = n;\n  return deep(n + 1) + a[0];\n}\nvoid setup() {\n  Serial.begin(115200);\n  Serial.println(deep(1));\n}\nvoid loop() {}\n')
  const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip }); run(w, 0.3); const f = w.frame(); expect(f.serial).toContain('Stack canary watchpoint triggered (loopTask)'); expect(kinds(f)).toContain('memory')
}, 120_000)

test('a program that waits rests, work between two looks keeps its time, and a letter that comes in ends the rest', async () => {
  const p = await make(`volatile float x = 1; volatile int r;
void setup() {
  Serial.begin(115200); int n = 0; unsigned long t = millis(); while (millis() - t < 100) { Serial.available(); n++; } Serial.println(n);
  n = 0; t = millis(); while (millis() - t < 100) { Serial.available(); yield(); n++; } Serial.println(n);
  t = micros(); for (int i = 0; i < 2000; i++) for (int k = 0; k < 40; k++) x = x * 1.01f; unsigned long work = micros() - t;
  t = micros(); for (int i = 0; i < 2000; i++) { for (int k = 0; k < 40; k++) x = x * 1.01f; r = Serial.available(); } Serial.println(micros() - t - work);
  t = micros(); while (micros() - t < 5000) {} Serial.println(micros() - t);
}
void loop() { while (!Serial.available()) {} Serial.write(Serial.read() + 1); }
`)
  const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip }); run(w, .5); const [looks, yields, polls, exact] = w.frame().serial.trim().split('\r\n').map(Number)
  // Without rests it looks about 7,000 times in 100 ms. A look at the serial port takes about 10 microseconds.
  expect(looks).toBeLessThan(2500); expect(yields).toBeLessThan(2500); expect(polls).toBeLessThan(24_000); expect(exact).toBeLessThan(5030); w.serial('A'); run(w, .002); expect(w.frame().serial).toBe('B')
}, 120_000)
test('Bluetooth LE: a phone finds the board, reads, writes and listens', async () => {
  const p = await make(`#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
BLECharacteristic *c; bool on = false; int n = 0;
class S : public BLEServerCallbacks { void onConnect(BLEServer *) { on = true; Serial.println("came"); } void onDisconnect(BLEServer *s) { on = false; Serial.println("left"); s->startAdvertising(); } };
class W : public BLECharacteristicCallbacks { void onWrite(BLECharacteristic *c) { Serial.println("wrote " + c->getValue()); } };
void setup() {
  Serial.begin(115200); BLEDevice::init("Banao"); BLEServer *s = BLEDevice::createServer(); s->setCallbacks(new S()); BLEService *v = s->createService("4fafc201-1fb5-459e-8fcc-c5c9c331914b");
  c = v->createCharacteristic("beb5483e-36e1-4688-b7f5-ea07361b26a8", BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY); c->addDescriptor(new BLE2902()); c->setCallbacks(new W()); c->setValue("hi"); v->start(); BLEDevice::startAdvertising();
}
void loop() { if (on) { c->setValue(String(++n).c_str()); c->notify(); } delay(200); }
`)
  let view: PhoneView | null = null, said = ''; const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip, phone: v => { view = v } }), go = async (s: number) => { for (let i = 0; i < s * 20; i++) { run(w, .05); said += w.frame().serial; await null } return view!.ble! }
  expect(await go(1.5)).toMatchObject({ name: 'Banao', seen: true, link: 'off' }); w.phone({ do: 'join' }); let b = await go(1); expect(b.link).toBe('on'); expect(b.services.map(s => s.uuid)).toEqual(['4fafc201-1fb5-459e-8fcc-c5c9c331914b'])
  const { handle, can } = b.services[0].things[0]; expect(can).toEqual(['read', 'write', 'listen']); w.phone({ do: 'read', handle }); b = await go(.2); expect(String.fromCharCode(...b.services[0].things[0].value!)).toMatch(/^\d$/)
  w.phone({ do: 'listen', handle, on: true }); b = await go(1); expect(b.services[0].things[0].came).toBeGreaterThan(3); w.phone({ do: 'write', handle, value: [72, 105] }); await go(.3); w.phone({ do: 'leave' }); expect(await go(1)).toMatchObject({ seen: true, link: 'off' }); expect(said).toBe('came\r\nwrote Hi\r\nleft\r\n')
}, 180_000)
test('Bluetooth serial talks to the phone', async () => {
  const p = await make('#include "BluetoothSerial.h"\nBluetoothSerial BT;\nvoid setup() { Serial.begin(115200); BT.begin("Robot"); }\nvoid loop() { if (BT.available()) { String s = BT.readStringUntil(\'\\n\'); Serial.println(s); BT.println("got " + s); } delay(20); }\n')
  let view: PhoneView | null = null; const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip, phone: v => { view = v } }), go = (s: number) => { run(w, s); return view!.serial! }
  expect(go(.5)).toEqual({ name: 'Robot', on: false, text: '' }); w.phone({ do: 'serial-join' }); go(.3); w.phone({ do: 'serial-say', text: 'left\n' }); expect(go(.5)).toEqual({ name: 'Robot', on: true, text: 'got left\r\n' }); expect(w.frame().serial).toBe('left\r\n')
}, 180_000)
test('a speaker plays what the program sends over I2S, and says which wire is wrong', async () => {
  const p = await make('#include <ESP_I2S.h>\nI2SClass i2s;\nint i = 0;\nvoid setup() { i2s.setPins(26, 25, 22); i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO); }\nvoid loop() { int16_t v = 20000 * sin(2 * PI * 440 * i++ / 16000.0); i2s.write((uint8_t *)&v, 2); i2s.write((uint8_t *)&v, 2); }\n')
  const wires = (bit: string, word: string) => ['s:VIN - u:VIN', 's:GND - u:GND.1', `s:BCLK - u:${bit}`, `s:LRC - u:${word}`, 's:DIN - u:22']
  const w = createWorld(circuit({ u: 'esp32', s: 'speaker' }, wires('26', '25')), p, { chip }); run(w, .5); w.frame(); run(w, .5); const f = w.frame(), all = f.sounds!.flatMap(x => [...x.samples]); let waves = 0; for (let i = 1; i < all.length; i++) if (all[i - 1] < 0 && all[i] >= 0) waves++
  expect(f.sounds![0].rate).toBe(16000); expect(all.length).toBeGreaterThan(7500); expect(waves / all.length * 16000).toBeGreaterThan(435); expect(waves / all.length * 16000).toBeLessThan(445); expect(Number(f.parts.s.loud)).toBeCloseTo(.61, 1); expect(f.faults).toEqual([])
  const x = createWorld(circuit({ u: 'esp32', s: 'speaker' }, wires('25', '26')), p, { chip }); run(x, .5); const g = x.frame(); expect(g.sounds).toBeUndefined(); expect(g.faults.map(y => y.symptom)).toEqual(['The speaker is silent.'])
}, 180_000)
test('a finger on a touch pin, and light sleep', async () => {
  const p = await make('void setup() { Serial.begin(115200); esp_sleep_enable_timer_wakeup(100000); unsigned long t = millis(); esp_light_sleep_start(); Serial.println((millis() - t) / 50); pinMode(2, OUTPUT); }\nvoid loop() { digitalWrite(2, touchRead(4) < 40); delay(50); }\n')
  const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip }), on = (yes: boolean) => { w.control('u', 'touch4', yes); run(w, .2); return w.frame().pins['2'].high }
  run(w, .4); const f = w.frame(); expect(f.serial).toMatch(/^[12]\r\n$/); expect(f.pins['2'].high).toBe(false); expect(on(true)).toBe(true); expect(on(false)).toBe(false)
}, 120_000)
test('one ledcWrite long after ledcAttach reaches the pin', async () => {
  const p = await make('void setup() { ledcAttach(14, 1000, 8); delay(50); ledcWrite(14, 200); }\nvoid loop() { delay(100); }\n')
  const w = createWorld(circuit({ u: 'esp32' }, []), p, { chip }); run(w, .4); w.frame(); run(w, .3); expect(w.frame().pins['14'].duty).toBeCloseTo(200 / 256, 2)
}, 120_000)
test.each(['esp32', 'esp8266'] as const)('%s: a visitor on its own Wi-Fi, and a stream of events', async board => {
  const [wifi, Web] = board === 'esp32' ? ['WiFi', 'WebServer'] : ['ESP8266WiFi', 'ESP8266WebServer']
  const p = await make(`#include <${wifi}.h>\n#include <${Web}.h>\n${Web} server(80); WiFiClient line; unsigned long last = 0; int n = 0;\nvoid setup() { WiFi.softAP("MyBoard", "12345678"); server.on("/", []() { server.send(200, "text/plain", "at " + server.hostHeader()); }); server.on("/events", []() { line = server.client(); line.print("HTTP/1.1 200 OK\\r\\nContent-Type: text/event-stream\\r\\n\\r\\n"); }); server.begin(); }\nvoid loop() { server.handleClient(); if (line.connected() && millis() - last > 200) { last = millis(); line.printf("event: n\\ndata: %d\\n\\n", ++n); } }\n`, board)
  const net: string[] = [], heard: SocketSays[] = [], w = createWorld(circuit({ u: board }, []), p, { chip: board === 'esp32' ? chip : small, net: (_, t) => { net.push(t) }, socket: s => { heard.push(s) } })
  run(w, 3); w.visit('7\nGET\n/\n'); for (let i = 0; i < 40 && !net.length; i++) run(w, .1); expect(net[0]).toMatch(/^7\n200\ntext\/plain\n[^]*at 192\.168\.4\.1$/)
  w.socket('stream', 3, '/events'); run(w, 2); expect(heard[0]).toEqual({ id: 3, is: 'open' }); expect(heard.slice(1, 4).map(s => `${s.name} ${s.data}`)).toEqual(['n 1', 'n 2', 'n 3']); w.socket('close', 3); expect(heard.at(-1)!.is).toBe('close')
}, 180_000)
test('ESP-NOW with one board: Banao says that nobody hears it', async () => {
  const code = 'void setup() {}\nvoid loop() { esp_now_send(0, 0, 0); }', p = await make('void setup() {}\nvoid loop() {}\n'), c = circuit({ u: 'esp32' }, []), see = (text: string) => { const w = createWorld({ ...c, code: [{ name: 'sketch.ino', text }] }, p, { chip }); run(w, 1.5); return w.frame().faults.map(f => f.kind) }
  expect(see(code)).toContain('alone'); expect(see('// esp_now_send(\n')).not.toContain('alone')
}, 120_000)
// ESP-NOW between two boards: to the address of the other one, to everybody, and to an address that nobody has. The other one answers ten times the number.
const NOW = {
  esp32: { mac: ['24:6F:28:00:11:22', '24:6F:28:00:11:33'], top: '#include <WiFi.h>\n#include <esp_now.h>\n', sent: 'const wifi_tx_info_t *i, esp_now_send_status_t s', got: 'const esp_now_recv_info *i, const uint8_t *d, int n', from: 'i->src_addr', ready: '', add: 'if (!esp_now_is_peer_exist(a)) { esp_now_peer_info_t p = {}; memcpy(p.peer_addr, a, 6); esp_now_add_peer(&p); }' },
  esp8266: { mac: ['18:FE:34:EE:B0:01', '18:FE:34:EE:B0:12'], top: '#include <ESP8266WiFi.h>\n#include <espnow.h>\n', sent: 'uint8_t *a, uint8_t s', got: 'uint8_t *from, uint8_t *d, uint8_t n', from: 'from', ready: 'esp_now_set_self_role(ESP_NOW_ROLE_COMBO);', add: 'esp_now_add_peer(a, ESP_NOW_ROLE_COMBO, 1, NULL, 0);' },
}
test.each([['esp32', 'esp32'], ['esp32', 'esp8266'], ['esp8266', 'esp32'], ['esp8266', 'esp8266']] as const)('ESP-NOW from an %s to an %s and back', async (a, b) => {
  const [x, y] = [NOW[a], NOW[b]], bytes = (mac: string) => `{ ${mac.split(':').map(h => '0x' + h).join(', ')} }`, begin = (k: typeof x) => `Serial.begin(115200); WiFi.mode(WIFI_STA); esp_now_init(); ${k.ready} esp_now_register_recv_cb(got); delay(100); Serial.println(WiFi.macAddress());`, there = y.mac[1]
  const asks = `${x.top}uint8_t to[3][6] = { ${bytes(there)}, { 255, 255, 255, 255, 255, 255 }, { 2, 2, 2, 2, 2, 2 } };\nvoid sent(${x.sent}) { Serial.println(s == 0 ? "delivered" : "lost"); }\nvoid got(${x.got}) { int v; memcpy(&v, d, 4); Serial.printf("got %d\\n", v); }\nvoid add(uint8_t *a) { ${x.add} }\nvoid setup() { ${begin(x)} esp_now_register_send_cb(sent); for (auto &t : to) add(t); delay(400); for (int v = 1; v < 4; v++) { esp_now_send(to[v - 1], (uint8_t *)&v, 4); delay(150); } }\nvoid loop() {}\n`
  const answers = `${y.top}void add(uint8_t *a) { ${y.add} }\nvoid got(${y.got}) { int v; memcpy(&v, d, 4); Serial.printf("heard %d\\n", v); v *= 10; add((uint8_t *)${y.from}); esp_now_send((uint8_t *)${y.from}, (uint8_t *)&v, 4); }\nvoid setup() { ${begin(y)} }\nvoid loop() {}\n`
  const files = (t: string) => t === 'esp32' ? chip : small, w = createWorld({ ...circuit({ a, b }, []), code: [{ name: 'sketch.ino', text: asks }] }, await make(asks, a), { chip: files(a), others: { b: { program: await make(answers, b), chip: files(b) } } }); let one = '', two = ''
  for (let i = 0; i < 26; i++) { run(w, .05); const f = w.frame(); one += f.boards!.a.serial; two += f.boards!.b.serial; expect(f.faults).toEqual([]) }
  expect(one.split('\n').map(l => l.trim()).filter(Boolean)).toEqual([x.mac[0], 'delivered', 'got 10', 'delivered', 'got 20', 'lost']); expect(two.split('\n').map(l => l.trim()).filter(Boolean)).toEqual([there, 'heard 1', 'heard 2'])
}, 180_000)
// Two boards on the practice Wi-Fi: the first is 192.168.1.50, the second 192.168.1.51
const WEB = { esp32: ['#include <WiFi.h>\n#include <HTTPClient.h>\n#include <WebServer.h>\n', 'WebServer'], esp8266: ['#include <ESP8266WiFi.h>\n#include <ESP8266HTTPClient.h>\n#include <ESP8266WebServer.h>\n', 'ESP8266WebServer'] }, JOIN = 'Serial.begin(115200); WiFi.begin("Banao-WiFi", "12345678"); while (WiFi.status() != WL_CONNECTED) delay(20); Serial.println(WiFi.localIP());'
const pair = async (a: 'esp32' | 'esp8266', b: 'esp32' | 'esp8266', one: string, two: string, seconds: number, more = {}) => {
  const files = (t: string) => t === 'esp32' ? chip : small, w = createWorld(circuit({ a, b }, []), await make(one, a), { chip: files(a), others: { b: { program: await make(two, b), chip: files(b) } }, ...more }), said = ['', '']
  const go = (s: number) => { for (let i = 0; i < s * 20; i++) { run(w, .05); const f = w.frame().boards!; said[0] += f.a.serial; said[1] += f.b.serial } return said.map(t => t.split('\n').map(l => l.trim()).filter(l => l && !/^\[ *\d+\]\[E\]/.test(l))) }; return { w, go, said: go(seconds) }
}
test.each([['esp32', 'esp8266'], ['esp8266', 'esp32'], ['esp32', 'esp32'], ['esp8266', 'esp8266']] as const)('an %s opens the web page of an %s, and talks to it over a plain connection', async (a, b) => {
  const net: string[] = [], { w, go, said } = await pair(a, b, `${WEB[a][0]}void ask(int port, const char *path, const char *post) { WiFiClient c; HTTPClient h; h.begin(c, String("http://192.168.1.51:") + port + path); int n = post ? h.POST(post) : h.GET(); Serial.println(n < 0 ? String("refused") : String(n) + " " + h.getString()); h.end(); }
void setup() { ${JOIN} delay(2500); ask(80, "/?n=you", 0); ask(80, "/", "a lot"); ask(81, "/", 0); ask(80, "/no", 0); WiFiClient c; Serial.println(c.connect("192.168.1.51", 5000)); c.print("ab\\n"); Serial.println(c.readStringUntil('\\n')); c.stop(); }
void loop() {}`, `${WEB[b][0]}${WEB[b][1]} server(80); WiFiServer plain(5000);
void setup() { ${JOIN} server.on("/", []() { server.send(200, "text/plain", "Hi " + server.arg("n") + server.arg("plain") + " from " + server.client().remoteIP().toString()); }); server.begin(); plain.begin(); }
void loop() { server.handleClient(); WiFiClient c = plain.accept(); if (c) { String s = c.readStringUntil('\\n'); Serial.println("heard " + s); c.println(s + s); delay(20); c.stop(); } }`, 6, { net: (what: number, t: string) => { net.push(`${what} ${t}`) } })
  expect(said[0].slice(0, 4)).toEqual(['192.168.1.50', '200 Hi you from 192.168.1.50', '200 Hi a lot from 192.168.1.50', 'refused']); expect(said[0][4]).toMatch(/^404/); expect(said[0].slice(-2)).toEqual(['1', 'abab']); expect(said[1]).toEqual(['192.168.1.51', 'heard ab'])
  // A person visits the board whose code is on the screen
  expect(net).toEqual([]); w.lookAt('b'); w.visit('7\nGET\n/?n=me\n'); go(1); expect(net[0]).toMatch(/^2 7\n200\ntext\/plain\n[^]*Hi me/)
}, 180_000)
test('two boards talk over a message server, and one that joins later gets what was kept', async () => {
  const top = (inc: string, at: string) => `#include <${inc}.h>\n#include <PubSubClient.h>\nWiFiClient net; PubSubClient mqtt(net);\nvoid got(char *t, byte *b, unsigned n) { Serial.print(t); Serial.print("="); Serial.write(b, n); Serial.println(); }\nvoid join() { ${JOIN} mqtt.setServer("${at}", 1883); mqtt.setCallback(got); mqtt.connect("x"); }\n`
  const talks = async (server: string) => (await pair('esp32', 'esp8266', `${top('WiFi', 'broker.example')}void setup() { join(); mqtt.subscribe("back"); mqtt.publish("lamp", "kept", true); delay(1500); mqtt.publish("lamp", "on"); }\nvoid loop() { mqtt.loop(); }`, `${top('ESP8266WiFi', server)}void setup() { join(); delay(700); mqtt.subscribe("lamp"); }\nvoid loop() { mqtt.loop(); static bool once = false; if (!once && millis() > 3000) { once = true; mqtt.publish("back", "fine"); } }`, 4)).said
  expect(await talks('broker.example')).toEqual([['192.168.1.50', 'back=fine'], ['192.168.1.51', 'lamp=kept', 'lamp=on']]); expect(await talks('other.example')).toEqual([['192.168.1.50'], ['192.168.1.51']])
}, 180_000)
const I2C_PINS = { uno: ['A4', 'A5'], esp32: ['21', '22'], esp8266: ['D2', 'D1'] }
for (const b of ['esp32', 'esp8266'] as const) test(`an ${b} answers on I2C, and any board can ask`, async () => {
  const asks = `#include <Arduino.h>\n#include <Wire.h>\nvoid read(int n) { Wire.requestFrom(8, n); while (Wire.available()) { Serial.print(Wire.read()); Serial.print(" "); } }\nvoid setup() { Serial.begin(115200); Wire.begin(); delay(300);
  for (int v = 1; v < 4; v++) { Wire.beginTransmission(8); Wire.print("n"); Wire.print(v); Serial.print(Wire.endTransmission()); Serial.print(": "); delay(20); read(3); Serial.println(); delay(20); }
  Wire.beginTransmission(9); Serial.println(Wire.endTransmission()); Wire.beginTransmission(8); for (int i = 0; i < 30; i++) Wire.write('a' + i % 26); Wire.endTransmission(); delay(20); Wire.beginTransmission(8); Wire.write('r'); Wire.endTransmission(false); read(2); Serial.println(); }\nvoid loop() {}`
  const answers = (ready: string) => `#include <Arduino.h>\n#include <Wire.h>\nvoid hear(int n) { Serial.print(n); Serial.print(" "); while (Wire.available()) Serial.print((char)Wire.read()); Serial.println(); }\nuint8_t made = 0;\nvoid ask() { uint8_t b[3] = { 65, 66, made++ }; Wire.write(b, 3); }\nvoid setup() { Serial.begin(115200); Wire.onReceive(hear); Wire.onRequest(ask); Wire.begin(8); ${ready} }\nvoid loop() { delay(1); }`
  // An ESP32 sends what was ready before the question
  const old = b === 'esp32', two = answers(old ? 'uint8_t b[] = { 65, 66, 99 }; Wire.slaveWrite(b, 3);' : ''), program = await make(two, b), files = (t: string) => t === 'esp32' ? chip : t === 'esp8266' ? small : undefined
  for (const a of ['uno', 'esp32', 'esp8266'] as const) {
    const uno = a === 'uno' ? await nodeCompile(asks) : null, one = uno ? uno.ok ? uno.program : null : await make(asks, a), c = circuit({ a, b }, [...[0, 1].map(i => `a:${I2C_PINS[a][i]} - b:${I2C_PINS[b][i]}`), 'a:GND.1 - b:GND.1']), see = (text: string, p: Program) => { const w = createWorld({ ...c, code: [...c.code, { name: 'b.ino', text, board: 'b' }] }, one, { chip: files(a), others: { b: { program: p, chip: files(b) } } }); let s = ['', '']; for (let i = 0; i < 16; i++) { run(w, .05); const f = w.frame(); s = [s[0] + f.boards!.a.serial, s[1] + f.boards!.b.serial] } return { said: s.map(t => t.trim().split(/ *\r?\n/)), faults: w.frame().faults.map(f => f.symptom) } }
    const { said, faults } = see(two, program); expect(faults).toEqual([]); expect(said[0]).toEqual([...(old ? [99, 0, 1] : [0, 1, 2]).map(n => `0: 65 66 ${n}`), '2', '65 66']); expect(said[1]).toEqual(['2 n1', '2 n2', '2 n3', '30 abcdefghijklmnopqrstuvwxyzabcd', '1 r'])
    if (old && a === 'uno') expect(see(answers(''), await make(answers(''), b)).faults).toEqual(['The other board gets an old answer.'])
  }
}, 240_000)
test('the example with two ESP32 boards: the button on one switches the light on the other', async () => {
  const p = EXAMPLES.find(e => e.id === 'now-lamp')!.project, [a, b] = [await make(p.code[0].text), await make(p.code[1].text)], w = createWorld(p, a, { chip, others: { esp2: { program: b, chip } } }), lit = (down: boolean) => { w.control('btn1', 'down', down); run(w, .3); w.frame(); run(w, .1); const f = w.frame(); expect(f.faults).toEqual([]); return Number(f.parts.led1.bright) > .05 }
  run(w, .5); expect([lit(false), lit(true), lit(false)]).toEqual([false, true, false])
}, 120_000)

test('ESP8266: a light, a button, a knob, and the line that runs', async () => {
  const p = await make('const int LED = D1, BUTTON = D2;\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT_PULLUP);\n}\nvoid loop() {\n  digitalWrite(LED, !digitalRead(BUTTON));\n  Serial.println(analogRead(A0));\n  delay(20);\n}\n', 'esp8266')
  const w = createWorld(circuit({ u: 'esp8266', b: 'button', k: 'potentiometer' }, ['u:D2 - b:1a', 'b:2a - u:GND.1', 'k:GND - u:GND.1', 'k:VCC - u:3V3', 'k:SIG - u:A0']), p, { chip: small, controls: { 'k.turn': 1 } })
  run(w, 0.2); let f = w.frame(); expect(Number(f.serial.trim().split('\r\n').at(-1))).toBeGreaterThan(1000); expect(f.pins.D1?.high).toBeFalsy(); expect(f.line).toBe(10)
  w.control('b', 'down', true); run(w, 0.1); f = w.frame(); expect(f.pins.D1?.high).toBeTruthy()
}, 120_000)
test('ESP8266: Wi-Fi with any password, a safe page, a visitor, and the time', async () => {
  const p = await make(`#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <ESP8266WebServer.h>
#include <WiFiClientSecure.h>
#include <time.h>
ESP8266WebServer server(80);
void setup() {
  Serial.begin(115200); Serial.println(WiFi.scanNetworks()); WiFi.begin("Banao-WiFi", "anything"); while (WiFi.status() != WL_CONNECTED) delay(50); Serial.println(WiFi.localIP());
  configTime(0, 0, "pool.ntp.org"); while (time(nullptr) < 100000) delay(50); Serial.println(time(nullptr) > 1700000000);
  WiFiClientSecure c; c.setInsecure(); HTTPClient http; http.begin(c, "https://example.com/a"); Serial.println(http.GET()); Serial.println(http.getString()); http.end();
  server.on("/", []() { server.send(200, "text/plain", "Hi " + server.arg("n")); }); server.begin();
}
void loop() { server.handleClient(); }
`, 'esp8266')
  const net: string[] = [], w = createWorld(circuit({ u: 'esp8266' }, []), p, { chip: small, net: (_, t) => { net.push(t) } }); let said = ''
  const until = (n: number) => { for (let i = 0; i < 120 && net.length < n; i++) { run(w, 0.1); said += w.frame().serial } }
  until(1); expect(net[0]).toMatch(/^GET\nhttps:\/\/example\.com\/a\n/); w.page(200, new TextEncoder().encode('hello')); run(w, 0.8); said += w.frame().serial
  expect(said).toBe('1\r\n192.168.1.50\r\n1\r\n200\r\nhello\r\n'); w.visit('7\nGET\n/?n=you\n'); until(2); expect(net[1]).toMatch(/^7\n200\ntext\/plain\n[^]*Hi you$/)
}, 180_000)
test('ESP8266: a full memory is told, and a function without end lets the watchdog start the board again', async () => {
  const p = await make('String t;\nvoid setup() { Serial.begin(115200); }\nvoid loop() { t += "0123456789"; delay(1); }\n', 'esp8266'), w = createWorld(circuit({ u: 'esp8266' }, []), p, { chip: small }); run(w, 8); expect(kinds(w.frame())).toContain('memory')
  const q = await make('int deep(int n) {\n  volatile char a[20];\n  a[0] = n;\n  return deep(n + 1) + a[0];\n}\nvoid setup() {\n  Serial.begin(115200);\n  Serial.println("start");\n  delay(10);\n  Serial.println(deep(1));\n}\nvoid loop() {}\n', 'esp8266'), v = createWorld(circuit({ u: 'esp8266' }, []), q, { chip: small }); let said = ''
  run(v, 0.5); expect(kinds(v.frame())).toContain('memory'); for (let i = 0; i < 70; i++) { run(v, 0.1); said += v.frame().serial } expect(said).toContain('start')
}, 120_000)
test('ESP8266: deep sleep, and a wire from D0 to RST wakes it', async () => {
  const p = await make('void setup() { Serial.begin(115200); Serial.println(ESP.getResetReason()); ESP.deepSleep(300000); }\nvoid loop() {}\n', 'esp8266'), said = (wires: string[]) => { const w = createWorld(circuit({ u: 'esp8266' }, wires), p, { chip: small }); run(w, 1); return w.frame().serial }
  expect(said(['u:D0 - u:RST'])).toMatch(/^Power On\r\n(Deep-Sleep Wake\r\n){2}/); expect(said([])).toBe('Power On\r\n')
}, 120_000)
test.each(['esp32', 'esp8266'] as const)('an added library on the %s, with a part in C', async board => {
  const r = await fromZip(pack(BLINKY)); if (!r.ok) throw new Error(r.why)
  const w = createWorld(circuit({ u: board }, []), await make(SKETCH.replace('9600', '115200'), board, [r.library]), { chip: board === 'esp32' ? chip : small }); run(w, 1); expect(w.frame().serial).toMatch(/41\r\n$/)
}, 120_000)
for (const [type, four] of [['esp32', ['5', '23', '19', '18']], ['esp8266', ['D8', 'D7', 'D6', 'D5']]] as const) test(`${type}: SPI with another board, from the first letter on, in the mode and bit order of the program`, async () => {
  const [ss, r] = type === 'esp32' ? ['5', chip] : ['D8', small], ask = (mode: number, order: string) => `#include <SPI.h>
void setup() { Serial.begin(115200); pinMode(${ss}, OUTPUT); digitalWrite(${ss}, HIGH); SPI.begin(); delay(50); }
void loop() { SPI.beginTransaction(SPISettings(1000000, ${order}, SPI_MODE${mode})); digitalWrite(${ss}, LOW); delayMicroseconds(20); for (int i = 70; i < 74; i++) { Serial.print(SPI.transfer(i)); Serial.print(" "); delayMicroseconds(30); } digitalWrite(${ss}, HIGH); SPI.endTransaction(); Serial.println(); delay(20); }`
  for (const [mode, order] of [[0, 'MSBFIRST'], [3, 'LSBFIRST']] as const) {
    const uno = await nodeCompile(`#include <SPI.h>\nISR(SPI_STC_vect) { SPDR = SPDR + 129; }\nvoid setup() { pinMode(MISO, OUTPUT); SPCR = _BV(SPE) | ${mode << 2 | (order === 'LSBFIRST' ? 32 : 0)}; SPDR = 135; SPI.attachInterrupt(); } void loop() {}`)
    if (!uno.ok) throw Error('uno'); const w = createWorld(circuit({ a: type, b: 'uno' }, [...four.map((x, i) => `a:${x} - b:${10 + i}`), 'a:GND.1 - b:GND.1']), await make(ask(mode, order), type), { chip: r, others: { b: { program: uno.program } } })
    run(w, .6); expect(w.frame().boards!.a.serial.split('\r\n').map(x => x.trim()).filter(x => /^[\d ]+$/.test(x)).slice(0, 2)).toEqual(['135 199 200 201', '202 199 200 201'])
  }
}, 120_000)
