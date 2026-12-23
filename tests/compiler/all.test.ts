import { describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { GOOD, MISTAKES } from './mistakes'

const problems = async (code: string, board: BoardType = 'uno') => { const r = await nodeCompile(code, board); return r.ok ? r.warnings ?? [] : r.problems }
const change = (lines: Record<number, string>, code = GOOD) => code.split('\n').map((t, i) => lines[i + 1] ?? t).join('\n')
const lines = async (code: string, board?: BoardType) => (await problems(code, board)).map(p => p.line)
const titles = async (code: string, board?: BoardType) => (await problems(code, board)).map(p => p.title).join('\n')

describe('every mistake is listed, not only the first', () => {
  test('twelve missing semicolons', async () => {
    const code = `void setup() {\n${Array.from({ length: 12 }, (_, i) => `  pinMode(${i + 2}, OUTPUT)`).join('\n')}\n}\nvoid loop() { }`
    expect(await lines(code)).toEqual(Array.from({ length: 12 }, (_, i) => i + 2))
  })
  test('mistakes of many kinds in one sketch', async () => {
    const found = await problems(change({ 1: 'Const int LED = 9;', 2: 'int count 0;', 4: '  pinMode(LED, OUTPUT)', 8: '  int value = anologRead(A0);', 9: '  if (value = 500) {', 10: '    digitalWrite(LED HIGH);', 15: '    count = count + ;', 17: '  Serial.println(“hi”);', 18: '  delay(100, 5);' }))
    expect(found.map(p => p.line)).toEqual([1, 2, 4, 8, 9, 10, 15, 17, 18])
  })
  test('a mistake after a missing } or an open note is still found', async () => {
    expect(await lines(change({ 11: '  if (value < 3) {', 13: '  }', 18: '  Delay(100);' }))).toEqual([9, 18])
    expect(await lines(change({ 5: '  /* start', 18: '  Delay(100);' }))).toEqual([5, 18])
  })
  test('an unknown word is listed on each line, and the lines after it are checked too', async () => {
    expect(await lines(change({ 2: '', 18: '  delay(100)' }))).toEqual([15, 18])
    expect(await lines(change({ 10: '    blink();', 12: '    flash(3);', 17: '  Serial.println(speed);' }))).toEqual([10, 12, 17])
  })
  test('two mistakes on one line, and one press repairs both', async () => {
    const found = await problems(change({ 4: '  pinmode(LED, output);' }))
    expect(found.map(p => p.line)).toEqual([4, 4])
    for (const p of found) expect(p.fix).toMatchObject({ line: 4, text: '  pinMode(LED, OUTPUT);' })
  })
  test('two libraries that are missing', async () => {
    const found = await problems('Servo arm;\nDHT dht(2, DHT11);\nvoid setup() {\n  arm.attach(9);\n  dht.begin()\n}\nvoid loop() { }')
    expect(found.map(p => p.line)).toEqual([1, 2, 5])
    expect(found.slice(0, 2).map(p => p.fix?.text)).toEqual(['#include <Servo.h>\nServo arm;', '#include <DHT.h>\nServo arm;'])
  })
  test('ESP mistakes do not hide the others', async () => {
    expect(await titles(change({ 18: '  delay(100)' }), 'esp32')).toMatch(/no pin 9[\s\S]*Line 18 is missing a semicolon/)
  })
})

describe('no echoes: one mistake gives one message', () => {
  for (const m of MISTAKES) test(m.id, async () => {
    const found = await problems(m.code)
    // An empty sketch needs both parts
    if (m.id === 'empty') return expect(found.map(p => p.title)).toEqual(['The code needs a part called setup.', 'The code needs a part called loop.'])
    expect(found.map(p => p.title)).toHaveLength(1)
    expect(found[0].title).toMatch(m.title); expect(found[0].line).toBe(m.line)
  }, 20000)
})
