import { describe, expect, it } from 'vitest'
import { lineAt } from '../../src/compiler/elf'
import type { Program } from '../../src/compiler/types'
import { rawCompile } from '../../tools/precompile'

const program = async (code: string): Promise<Program> => { const r = await rawCompile(code); if (!('program' in r)) throw new Error(JSON.stringify(r)); return r.program }
/** Byte addresses of every LDI rN, value */
const loads = (p: Program, value: number) => { const out: number[] = []; for (let a = 0; a + 1 < p.bytes.length; a += 2) { const w = p.bytes[a] | p.bytes[a + 1] << 8; if (w >> 12 === 0xe && ((w >> 4 & 0xf0) | (w & 15)) === value) out.push(a) } return out }
const linesOf = (p: Program) => new Set(p.lines.map(l => l[1]))

describe('line map', () => {
  it('Blink: each delay is on its own line, board code is line 0', async () => {
    const p = await program('void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(0x1234);\n  digitalWrite(13, LOW);\n  delay(0x4321);\n}\n')
    const at = (v: number) => loads(p, v).map(a => lineAt(p.lines, a)).filter(Boolean)
    expect(at(0x34)).toEqual([7]); expect(at(0x12)).toEqual([7]); expect(at(0x43)).toEqual([9]); expect(at(0x21)).toEqual([9])
    expect([...linesOf(p)].sort((a, b) => a - b)).toEqual(expect.arrayContaining([0, 2, 6, 7, 8, 9]))
    expect(p.lines[0]).toEqual([0, 0]); expect(p.lines.at(-1)![1]).toBe(0)
    expect(p.lines.every((l, i) => !i || l[0] > p.lines[i - 1][0])).toBe(true)
    expect(p.flashUsed).toBe(p.bytes.length); expect(p.ramUsed).toBe(9)
  })
  it('own functions used before they are made, so prototypes are added', async () => {
    const p = await program('// first line\nint total = 0;\n\nvoid setup() {\n  Serial.begin(9600);\n  flash(0x55);\n  flash(0x56);\n}\n\nvoid loop() {\n  total += addUp(total, 0x57);\n  delay(total);\n}\n\n__attribute__((noinline)) void flash(int times) {\n  for (int i = 0; i < times; i++) {\n    digitalWrite(0x59, HIGH);\n  }\n}\n\n__attribute__((noinline)) int addUp(int a, int b) {\n  Serial.println(a);\n  return a * b + 0x5b;\n}\n')
    const at = (v: number) => [...new Set(loads(p, v).map(a => lineAt(p.lines, a)).filter(Boolean))]
    expect(at(0x55)).toEqual([6]); expect(at(0x56)).toEqual([7]); expect(at(0x57)).toEqual([11]); expect(at(0x59)).toEqual([17])
    for (const l of [5, 12, 22, 23]) expect(linesOf(p)).toContain(l)
  })
  it('Servo and DHT: library code is line 0, code from library headers counts as the student line', async () => {
    const code = '#include <Servo.h>\n#include <DHT.h>\nServo arm;\nDHT dht(2, DHT11);\nvoid setup() {\n  arm.attach(0x4d);\n  dht.begin();\n}\nvoid loop() {\n  float t = dht.readTemperature();\n  if (isnan(t)) {\n    return;\n  }\n  arm.write(map(t, 0, 50, 0, 0x7b));\n  delay(0x3132);\n}\n', p = await program(code)
    expect(loads(p, 0x4d).map(a => lineAt(p.lines, a))).toContain(6); expect(loads(p, 0x7b).map(a => lineAt(p.lines, a))).toContain(14); expect(loads(p, 0x31).map(a => lineAt(p.lines, a))).toContain(15)
    expect(linesOf(p)).toContain(4)
    expect(Math.max(...linesOf(p))).toBeLessThanOrEqual(16)
    const own = p.lines.reduce((n, l, i) => n + (l[1] ? (p.lines[i + 1]?.[0] ?? l[0]) - l[0] : 0), 0)
    expect(own / p.bytes.length).toBeLessThan(0.15)
  })
})
