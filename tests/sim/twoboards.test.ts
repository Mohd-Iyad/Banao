import { describe, expect, it } from 'vitest'
import type { Program } from '../../src/compiler/types'
import { codeOf, withCode } from '../../src/model/code'
import { remove } from '../../src/editor/ops'
import { together } from '../../src/editor/oneBoard'
import { PARTS } from '../../src/parts'
import { fromFile, toFile } from '../../src/save/file'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, kinds, run } from './kit'

const made = new Map<string, Promise<Program>>()
const build = (code: string, board: 'uno' | 'nano' | 'mega' | 'esp32' = 'uno') => { const k = board + code; if (!made.has(k)) made.set(k, nodeCompile(code, board).then(r => { if (!r.ok) throw new Error(JSON.stringify(r.problems)); return r.program })); return made.get(k)! }
const BLINK = (pin: number, ms: number) => `void setup() { pinMode(${pin}, OUTPUT); Serial.begin(115200); } void loop() { digitalWrite(${pin}, HIGH); delay(${ms}); digitalWrite(${pin}, LOW); delay(${ms}); Serial.println("${ms}"); }`
const TALK = `#include <SoftwareSerial.h>
SoftwareSerial link(2, 3); int n, good, bad;
void setup() { Serial.begin(115200); link.begin(9600); link.setTimeout(100); delay(20); }
void loop() { link.print("n="); link.println(++n); String s = link.readStringUntil('\\n'); s.trim(); if (s == "ok " + String(n)) good++; else bad++; if (n % 10 == 0) { Serial.print(good); Serial.print(" "); Serial.println(bad); } }`
const ANSWER = `#include <SoftwareSerial.h>
SoftwareSerial link(2, 3);
void setup() { link.begin(9600); link.setTimeout(100); }
void loop() { if (link.available()) { String s = link.readStringUntil('\\n'); s.trim(); if (s.startsWith("n=")) { link.print("ok "); link.println(s.substring(2)); } } }`
const CROSS = ['a:3 - b:2', 'b:3 - a:2', 'a:GND.1 - b:GND.1']
/** The last whole line that a board said */
const last = (s: string) => s.trim().split('\r\n').at(-1)!

describe('two boards', () => {
  it('each runs its own program, and each has its own words', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'nano', r1: 'resistor', l1: 'led', r2: 'resistor', l2: 'led' }, ['a:9 - r1:1', 'r1:2 - l1:A', 'l1:K - a:GND.1', 'b:5 - r2:1', 'r2:2 - l2:A', 'l2:K - b:GND.1']), await build(BLINK(9, 100)), { others: { b: { program: await build(BLINK(5, 30), 'nano') } } })
    let a = '', b = ''; for (let i = 0; i < 20; i++) { run(w, .05); const f = w.frame(); a += f.boards!.a.serial; b += f.boards!.b.serial; expect(f.serial).toBe(f.boards!.a.serial) }
    expect(a.trim().split('\r\n')).toEqual(Array(a.trim().split('\r\n').length).fill('100')); expect(a.match(/100/g)!.length).toBeGreaterThanOrEqual(4); expect(b.match(/30/g)!.length).toBeGreaterThanOrEqual(15); expect(b).not.toContain('100')
    const f = w.frame(); expect(f.faults).toEqual([]); expect(f.boards!.b.pins['5'].mode).toBe('output'); expect(f.boards!.a.pins['5'].mode).toBe('input')
  })
  it('one switches a pin, the other one sees it', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, ['a:7 - b:7', 'a:GND.1 - b:GND.1']), await build(BLINK(7, 50)), { others: { b: { program: await build('void setup() { pinMode(7, INPUT); pinMode(13, OUTPUT); } void loop() { digitalWrite(13, digitalRead(7)); }') } } })
    const seen = new Set<string>(); for (let i = 0; i < 30; i++) { run(w, .01); const f = w.frame(); seen.add(`${f.boards!.a.pins['7'].high}${f.boards!.b.pins['13'].high}`) }
    expect([...seen].sort()).toEqual(['falsefalse', 'truetrue'])
  })
  it('they talk over two wires with SoftwareSerial, without a mistake', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, CROSS), await build(TALK), { others: { b: { program: await build(ANSWER) } } }); let said = ''
    for (let i = 0; i < 20; i++) { run(w, .1); said += w.frame().boards!.a.serial } const [good, bad] = last(said).split(' ').map(Number); expect(good).toBeGreaterThan(100); expect(bad).toBeLessThanOrEqual(1)
  }, 30_000)
  it('the serial ports of two Megas talk at 115200', async () => {
    const say = (text: string) => text.replaceAll('link', 'Serial1').replace(/#include.*\n.*SoftwareSerial .*?; ?/, '').replaceAll('9600', '115200')
    const w = createWorld(circuit({ a: 'mega', b: 'mega' }, ['a:18 - b:19', 'b:18 - a:19', 'a:GND.1 - b:GND.1']), await build(say(TALK), 'mega'), { others: { b: { program: await build(say(ANSWER.replace('SoftwareSerial link(2, 3);', 'SoftwareSerial link(2, 3); ')), 'mega') } } }); let said = ''
    for (let i = 0; i < 10; i++) { run(w, .1); said += w.frame().boards!.a.serial } const [good, bad] = last(said).split(' ').map(Number); expect(good).toBeGreaterThan(200); expect(bad).toBeLessThanOrEqual(1)
  }, 30_000)
  it('without a shared GND it says so', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, ['a:7 - b:7']), await build(BLINK(7, 50)), { others: { b: { program: await build(BLINK(5, 50)) } } }); run(w, .1)
    const f = w.frame(); expect(kinds(f)).toContain('no-common-ground'); expect(f.faults.find(x => x.kind === 'no-common-ground')!.explain).toContain('Join a GND pin')
  })
  it('without a shared GND nothing gets across, by a wire or through a resistor', async () => {
    for (const wires of [['a:7 - b:7'], ['a:7 - r:1', 'r:2 - b:7']]) {
      const heard = async (shared: string[]) => { const w = createWorld(circuit({ a: 'uno', b: 'uno', r: 'resistor' }, [...wires, ...shared]), await build(BLINK(7, 50)), { others: { b: { program: await build('int n; void setup() { pinMode(7, INPUT); Serial.begin(115200); } void loop() { n = 0; for (int i = 0; i < 100; i++) { n += digitalRead(7) != (millis() / 50 % 2 == 0); delay(5); } Serial.println(n); }') } } }); run(w, 1.2); return Number(last(w.frame().boards!.b.serial)) }
      expect(Math.min(await heard(['a:GND.1 - b:GND.1']), 100 - await heard(['a:GND.1 - b:GND.1']))).toBeLessThan(15)
      const n = await heard([]); expect(n).toBeGreaterThan(20); expect(n).toBeLessThan(80)
    }
  })
  it('typing goes to one board, and Restart starts both', async () => {
    const echo = await build('void setup() { Serial.begin(9600); Serial.println("up"); } void loop() { if (Serial.available()) Serial.write(Serial.read()); }')
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, []), echo, { others: { b: { program: echo } } }); run(w, .1); w.frame(); w.serial('x', 'b'); run(w, .1); let f = w.frame(); expect([f.boards!.a.serial, f.boards!.b.serial]).toEqual(['', 'x'])
    w.reset(); run(w, .2); f = w.frame(); expect([f.boards!.a.serial, f.boards!.b.serial]).toEqual(['up\r\n', 'up\r\n'])
  })
  it('follows the lines of the board that is looked at', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, []), await build('void setup() {\n}\nvoid loop() {\n  delay(1);\n}'), { others: { b: { program: await build('void setup() {\n}\nvoid loop() {\n\n\n  delay(1);\n  delay(2);\n}') } } }); w.exact = true; w.lookAt('b')
    const seen: (number | null)[] = []; for (let i = 0; i < 6; i++) { w.run(w.cycle + 16e6, true); seen.push(w.line) } expect(seen.slice(-4).sort()).toEqual([6, 6, 7, 7])
  })
})
describe('code of each board', () => {
  it('the first file is that of the first board, as before', () => {
    let p = circuit({ a: 'uno', b: 'nano' }, []); p = { ...p, code: [{ name: 'sketch.ino', text: 'one' }] }; expect(codeOf(p)).toBe('one'); expect(codeOf(p, 'a')).toBe('one'); expect(codeOf(p, 'b')).toContain('void setup()')
    p = withCode(p, 'two', 'b'); expect([codeOf(p, 'a'), codeOf(p, 'b')]).toEqual(['one', 'two']); p = withCode(p, 'uno', 'a'); expect(p.code).toEqual([{ name: 'sketch.ino', text: 'uno' }, { name: 'b.ino', text: 'two', board: 'b' }]); expect(withCode(p, 'two', 'b')).toBe(p)
  })
  it('goes with its board, and stays in the file', () => {
    const p = withCode({ ...circuit({ a: 'uno', b: 'nano' }, []), code: [{ name: 'sketch.ino', text: 'one' }, { name: 'Foo.library', text: '{}' }] }, 'two', 'b'), again = fromFile(toFile(p))
    expect(again.ok && codeOf(again.project, 'b')).toBe('two'); expect(remove(p, PARTS, ['b']).code.map(f => f.text)).toEqual(['one', '{}'])
    const left = remove(p, PARTS, ['a']); expect(left.code).toEqual([{ name: 'sketch.ino', text: 'two' }, { name: 'Foo.library', text: '{}' }]); expect(codeOf(remove(p, PARTS, ['a', 'b']))).toBe('one')
  })
  it('two boards may be on the workbench, one of them with Wi-Fi', () => {
    expect([['uno', 'nano'], ['uno', 'esp32'], ['esp32', 'esp8266'], ['uno', 'uno', 'uno']].map(t => together(t, true))).toEqual([true, true, false, false]); expect(together(['uno', 'nano'], false)).toBe(false); expect(together(['uno'], false)).toBe(true)
  })
})
