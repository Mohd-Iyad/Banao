// Web pages on the ESP boards, files that stay after Stop, the fast pin of the clock, and many servos on a Mega
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { readReply, readRequest } from '../../src/sim/net'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld } from './kit'

const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)
const JOIN = 'Serial.begin(115200); WiFi.begin("Banao-WiFi", "x"); while (WiFi.status() != WL_CONNECTED) delay(50);'
const FILES = { esp32: ['WiFi.h', 'HTTPClient.h', 'WebServer.h', 'WebServer'], esp8266: ['ESP8266WiFi.h', 'ESP8266HTTPClient.h', 'ESP8266WebServer.h', 'ESP8266WebServer'] } as const

describe.each(['esp32', 'esp8266'] as const)('%s', board => {
  const [wifi, http, web, Web] = FILES[board]
  test('opens a page and reads it', async () => {
    const asked: string[] = [], w = createWorld(circuit({ b: board }, []), await compile(`#include <${wifi}>\n#include <${http}>
void setup() { ${JOIN} HTTPClient http; http.begin("https://example.com/a?b=1"); http.addHeader("X-One", "1"); int code = http.GET(); Serial.print(code); Serial.print(" "); String t = http.getString(); Serial.print(t.length()); Serial.print(t); http.end();
  http.begin("https://example.com/b"); Serial.print(http.POST("n=5")); Serial.print("|"); Serial.print(http.getString()); }\nvoid loop() {}`, board), { net: (what, t) => { expect(what).toBe(1); asked.push(t) } })
    after(w, 2.2, 2.2); expect(asked).toEqual(['GET\nhttps://example.com/a?b=1\nX-One: 1\n\n']); w.page(200, new TextEncoder().encode('x'.repeat(300)))
    after(w, .5, .5); expect(readRequest(asked[1])).toEqual({ method: 'POST', url: 'https://example.com/b', headers: [], body: 'n=5' }); w.page(-1, new Uint8Array())
    const f = after(w, .3, .3); expect(f.serial).toContain('-1|'); expect(f.faults[0].symptom).toBe('The web page did not open.')
  })
  test('without internet it says so', async () => {
    const w = createWorld(circuit({ b: board }, []), await compile(`#include <${wifi}>\n#include <${http}>\nvoid setup() { ${JOIN} WiFiClient c; HTTPClient http; http.begin(c, "http://example.com"); Serial.print(http.GET()); }\nvoid loop() {}`, board))
    expect(after(w, 2.5, 2.5).serial).toBe('-1')
  })
  test('serves its own pages', async () => {
    const said: string[] = [], w = createWorld(circuit({ b: board }, []), await compile(`#include <${wifi}>\n#include <${web}>\n${Web} server(80);
void root() { server.send(200, "text/html", "<h1>Hi " + server.arg("name") + "</h1>"); }
void setup() { ${JOIN} server.on("/", root); server.on("/go", HTTP_POST, []() { Serial.print(server.arg("a")); server.sendHeader("Location", "/"); server.send(303); }); server.begin(); }\nvoid loop() { server.handleClient(); }`, board), { net: (what, t) => { expect(what).toBe(2); said.push(t) } })
    after(w, 2.2, 2.2); w.visit('7\nGET\n/?name=A%20b+c&x\n'); w.visit('8\nGET\n/no\n'); w.visit('9\nPOST\n/go\na=5&b=6')
    const f = after(w, .5, .5); expect(said.map(readReply)).toEqual([{ id: 7, code: 200, type: 'text/html', to: null, body: '<h1>Hi A b c</h1>' }, { id: 8, code: 404, type: 'text/plain', to: null, body: 'Not found: /no' }, { id: 9, code: 303, type: 'text/plain', to: '/', body: '' }]); expect(f.serial).toBe('5')
  })
})

test('files on the card stay for the same circuit, and not for another', async () => {
  const p = circuit({ b: 'uno', s: 'sdcard' }, ['b:5V - s:VCC', 'b:GND.1 - s:GND', 'b:12 - s:MISO', 'b:11 - s:MOSI', 'b:13 - s:SCK', 'b:10 - s:CS'])
  const code = await compile('#include <SPI.h>\n#include <SD.h>\nvoid setup() { Serial.begin(9600); Serial.print(SD.begin(10)); File f = SD.open("A.TXT", FILE_WRITE); f.print("x"); f.close(); f = SD.open("A.TXT"); Serial.print(f.size()); f.close(); }\nvoid loop() {}', 'uno'), keep = new Map<string, unknown>()
  const go = (k?: Map<string, unknown>) => after(createWorld(p, code, { keep: k }), .5, .5).serial
  expect([go(keep), go(keep), go(keep), go(), go(new Map())]).toEqual(['11', '12', '13', '11', '11'])
})

test('32K ticks 32768 times a second, until the program stops it', async () => {
  const p = circuit({ b: 'uno', s: 'rtc' }, ['b:5V - s:VCC', 'b:GND.1 - s:GND', 'b:A4 - s:SDA', 'b:A5 - s:SCL', 'b:5 - s:32K'])
  const w = createWorld(p, await compile('#include <RTClib.h>\nRTC_DS3231 rtc;\nunsigned int count() { TCNT1 = 0; delay(500); return TCNT1; }\nvoid setup() { Serial.begin(9600); rtc.begin(); TCCR1A = 0; TCCR1B = 7; Serial.println(count()); rtc.disable32K(); Serial.println(count()); rtc.enable32K(); Serial.println(count()); }\nvoid loop() {}', 'uno'))
  const from = performance.now(), n = after(w, 1.7, 1.7).serial.trim().split(/\s+/).map(Number); console.log('32K: 1.7 s took', Math.round(performance.now() - from), 'ms', n)
  expect(Math.abs(n[0] - 16384)).toBeLessThan(60); expect(n[1]).toBe(0); expect(Math.abs(n[2] - 16384)).toBeLessThan(60)
})

test('a Mega moves 30 servos', async () => {
  const pins = Array.from({ length: 30 }, (_, i) => 22 + i), w = createWorld(circuit({ b: 'mega', a: 'servo', c: 'servo' }, ['b:5V - a:V+', 'b:GND.1 - a:GND', 'b:22 - a:SIG', 'b:5V - c:V+', 'b:GND.1 - c:GND', 'b:51 - c:SIG']), await compile(`#include <Servo.h>\nServo s[30];\nvoid setup() { for (int i = 0; i < 30; i++) { s[i].attach(${pins[0]} + i); s[i].write(i == 0 ? 30 : i == 29 ? 150 : 90); } }\nvoid loop() {}`, 'mega'))
  const f = after(w, 2, 2); console.log(f.parts.a, f.parts.c); const turn = (x: Record<string, unknown>) => Object.values(x).filter(v => typeof v === 'number') as number[]
  expect(turn(f.parts.a).some(v => Math.abs(v - 30) < 3)).toBe(true); expect(turn(f.parts.c).some(v => Math.abs(v - 150) < 3)).toBe(true)
})

test('pages reach the board in the usual ways', async () => {
  const { live } = await import('../../src/instruments/live')
  expect(live(`<button onclick="location.href='/on'">`, '/')).toBe(`<button onclick="bzPage.href='/on'">`)
  expect(live('window.location = "/a"; location.reload(); if (location == 1) {} let location = 2; my.location = 3', '/')).toBe('bzPage.href= "/a"; bzPage.reload(); if (location == 1) {} let location = 2; my.location = 3')
  expect(live('<meta http-equiv="refresh" content="5">', '/t')).toContain('bzPage.href="/t"},5000'); expect(live('<meta http-equiv="refresh" content="2; url=/b">', '/t')).toContain('"/b"},2000')
})
