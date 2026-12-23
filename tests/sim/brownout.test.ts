import { expect, it } from 'vitest'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld } from './kit'

it('two motors on the USB cable: the board says that power is short, and blames no pin', async () => {
  const PINS = ['3', '5'], parts: Parameters<typeof circuit>[0] = { uno: 'uno' }, wires: string[] = []
  PINS.forEach((pin, i) => {
    Object.assign(parts, { [`m${i}`]: 'motor', [`t${i}`]: 'npn', [`r${i}`]: ['resistor', { ohms: 1000 }], [`d${i}`]: 'diode' })
    wires.push(`uno:${pin} - r${i}:1`, `r${i}:2 - t${i}:B`, `t${i}:E - uno:GND.1`, `t${i}:C - m${i}:-`, `m${i}:+ - uno:5V`, `d${i}:A - m${i}:-`, `d${i}:K - m${i}:+`)
  })
  const r = await nodeCompile('void setup() {}\nvoid loop() { int v = (millis() / 4) & 255; analogWrite(3, v); analogWrite(5, v); delay(5); }\n'); if (!r.ok) throw Error('does not compile')
  const w = createWorld(circuit(parts, wires), r.program), seen = new Set<string>()
  for (let i = 0; i < 14; i++) for (const f of after(w, 0.25, 0.25).faults) seen.add(f.id)
  expect([...seen]).toEqual(['too-much-current:uno:5V'])
}, 60_000)
