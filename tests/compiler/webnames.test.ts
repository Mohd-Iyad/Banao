// Web code that was written for the other board
import { expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
const say = async (code: string, b: BoardType) => { const r = await nodeCompile(code, b); return r.ok ? [] : r.problems.map(p => `${p.line} ${p.title} ${p.help} ${p.fix?.text ?? ''}`) }
const REST = '\nvoid setup() { server.begin(); }\nvoid loop() { server.handleClient(); }'
test.each(['esp32', 'esp8266'] as const)('%s: code of the other board', async b => {
  const [own, other] = b === 'esp32' ? ['WebServer', 'ESP8266WebServer'] : ['ESP8266WebServer', 'WebServer'], got = await say(`#include <${b === 'esp32' ? 'WiFi' : 'ESP8266WiFi'}.h>\n#include <${other}.h>\n${other} server(80);${REST}`, b)
  expect(got.length).toBeGreaterThan(0); for (const g of got) { expect(g).toMatch(/^[23] /); expect(g).not.toMatch(/does not have a library|very top/) } expect(got.join()).toContain(own)
}, 60_000)
test('an Uno has no web server', async () => { const got = await say(`#include <WebServer.h>\nWebServer server(80);${REST}`, 'uno'); expect(got[0]).toContain('has no Wi-Fi'); expect(got.join()).not.toContain('Check the spelling'); console.log(got) }, 60_000)
