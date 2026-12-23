// Bounce2 and ezButton with the push button: a bouncing press counts once
import { expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, run } from './kit'

const LIBS = {
  Bounce: '#include <SPI.h>\n#include <Bounce2.h>\nBounce b = Bounce();\nvoid setup() {\n  Serial.begin(9600);\n  b.attach(4, INPUT_PULLUP);\n  b.interval(25);\n}\nvoid loop() {\n  b.update();\n  if (b.fell()) Serial.print("down ");\n  if (b.rose()) Serial.print("up ");\n}\n',
  Button: '#include <Bounce2.h>\nBounce2::Button b = Bounce2::Button();\nvoid setup() {\n  Serial.begin(9600);\n  b.attach(4, INPUT_PULLUP);\n  b.interval(25);\n  b.setPressedState(LOW);\n}\nvoid loop() {\n  b.update();\n  if (b.pressed()) Serial.print("down ");\n  if (b.released()) Serial.print("up ");\n}\n',
  ezButton: '#include <ezButton.h>\nezButton b(4);\nvoid setup() {\n  Serial.begin(9600);\n  b.setDebounceTime(25);\n}\nvoid loop() {\n  b.loop();\n  if (b.isPressed()) Serial.print("down ");\n  if (b.isReleased()) Serial.print("up ");\n}\n',
}
const all = Object.entries(LIBS).flatMap(([name, code]) => ([['uno', '4'], ['esp32', '4'], ['esp8266', 'D2']] as [BoardType, string][]).map(([board, pin]) => [name, board, pin, code] as const))
test.each(all)('%s on %s', async (_, board, pin, code) => {
  const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems))
  const w = createWorld(circuit({ u: board, b: 'button' }, [`u:${pin} - b:1a`, 'b:2a - u:GND.1']), r.program); let said = ''
  const go = (s: number) => { for (let i = 0; i < s * 20; i++) { run(w, 0.05); said += w.frame().serial } }
  go(0.8); for (let i = 0; i < 2; i++) { w.control('b', 'down', true); go(0.3); w.control('b', 'down', false); go(0.3) }
  expect(said).toContain('down up down up'); expect(said.match(/down/g)!.length).toBe(2)
})
