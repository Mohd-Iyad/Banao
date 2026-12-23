// The message server (MQTT), pasted pages, and memory that runs out
import { beforeAll, describe, expect, test, vi } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { fits, type Talk } from '../../src/sim/mqtt'
import { fetchPage } from '../../src/sim/net'
import { hello, listen, message, read, say } from '../../src/instruments/publicServer'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld } from './kit'

vi.mock('../../src/sim/client', () => ({ sim: {} }))
const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)

test('topics with + and #', () => {
  const yes = [['a/b', 'a/b'], ['a/+', 'a/b'], ['+/b', 'a/b'], ['#', 'a/b/c'], ['a/#', 'a/b/c'], ['a/#', 'a']], no = [['a/b', 'a/c'], ['a/+', 'a/b/c'], ['a', 'a/b'], ['a/b', 'a'], ['+', 'a/b']]
  for (const [f, t] of yes) expect(fits(f, t), `${f} ${t}`).toBe(true); for (const [f, t] of no) expect(fits(f, t), `${f} ${t}`).toBe(false)
})
describe.each(['esp32', 'esp8266'] as const)('%s', board => {
  test('sends and hears messages', async () => {
    const said: Talk[] = [], w = createWorld(circuit({ b: board }, []), await compile(`#include <${board === 'esp32' ? 'WiFi' : 'ESP8266WiFi'}.h>
#include <PubSubClient.h>
WiFiClient net; PubSubClient client(net);
void got(char* topic, byte* payload, unsigned int length) { Serial.print(topic); Serial.print("="); for (unsigned int i = 0; i < length; i++) Serial.print((char)payload[i]); Serial.print(";"); }
void setup() { Serial.begin(115200); client.setServer("broker.hivemq.com", 1883); client.setCallback(got); Serial.print(client.connect("x")); Serial.print(client.state()); Serial.print(";");
  WiFi.begin("Banao-WiFi", "x"); while (WiFi.status() != WL_CONNECTED) delay(50);
  Serial.print(client.connect("x")); client.publish("room/kept", "k", true); client.subscribe("room/#"); client.publish("room/a", "1\\n2"); client.publish("other", "no"); char big[300]; memset(big, 'x', 299); big[299] = 0; Serial.print(client.publish("room/a", big)); Serial.print(";"); }
void loop() { client.loop(); }`, board), { talk: t => { said.push(t) } })
    let f = after(w, 2.5, 2.5); expect(f.serial).toBe('0-2;10;room/kept=k;room/a=1\n2;')
    expect(said.map(t => `${t.do} ${t.topic} ${t.text}`)).toEqual(['join  broker.hivemq.com', 'send room/kept k', 'listen room/# ', 'send room/a 1\n2', 'send other no'])
    w.message('room/led', 'on ü'); w.message('nobody', 'x'); f = after(w, .3, .3); expect(f.serial).toContain('room/led='); expect(f.serial).not.toContain('nobody'); expect(f.faults).toEqual([])
  })
})
test('packets for a public server', () => {
  expect([...hello('ab')]).toEqual([0x10, 14, 0, 4, 77, 81, 84, 84, 4, 2, 0, 60, 0, 2, 97, 98]); expect([...listen('t')]).toEqual([0x82, 6, 0, 1, 0, 1, 116, 0])
  const long = say('a/b', 'y'.repeat(300)), two = Uint8Array.from([...long, ...say('c', 'é'), 0x30, 9, 1]), { found, rest } = read(two)
  expect(found.map(message)).toEqual([{ topic: 'a/b', text: 'y'.repeat(300) }, { topic: 'c', text: 'é' }]); expect([...rest]).toEqual([0x30, 9, 1]); expect(read(long.subarray(0, 40)).found).toEqual([])
})
test('a pasted page takes the place of one that did not open', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('blocked'))); const ask = (how: string, p = {}) => fetchPage(`${how}\nhttps://example.com/a?b=1\n\n`, true, undefined, p)
  expect(await ask('GET')).toEqual({ code: -1, body: new Uint8Array(), shut: 'https://example.com/a?b=1' }); expect((await ask('POST')).shut).toBeUndefined()
  const r = await ask('GET', { 'https://example.com/a?b=1': 'hello' }); expect([r.code, new TextDecoder().decode(r.body)]).toEqual([200, 'hello']); vi.unstubAllGlobals()
})
describe('memory', () => {
  const memory = async (board: BoardType, code: string, sec = 3) => after(createWorld(circuit({ b: board }, []), await compile(code, board)), sec, sec).faults.filter(f => f.kind === 'memory').map(f => f.symptom)
  test.each(['uno', 'nano', 'mega', 'esp32'] as const)('%s: a function that calls itself without end', async b => { expect(await memory(b, 'volatile int x;\nint deep(int n) { volatile char a[20]; a[0] = n; int r = deep(n + 1); x = a[0]; return r + x; }\nvoid setup() { Serial.begin(9600); Serial.print(deep(1)); }\nvoid loop() {}')).toEqual(['The program ran out of memory.']) })
  test.each(['uno', 'mega', 'esp32'] as const)('%s: a text that grows', async b => { expect(await memory(b, 'String text;\nvoid setup() {}\nvoid loop() { text += "0123456789"; delay(1); }', b === 'uno' ? 1 : 8)).toEqual(['The memory of the board is almost full.']) })
  test('a program that fits says nothing', async () => { expect(await memory('uno', 'String s; char big[1200];\nvoid setup() { Serial.begin(9600); }\nvoid loop() { s = String(millis()) + " ms"; big[5] = s.length(); Serial.println(s); delay(20); }')).toEqual([]) })
})
