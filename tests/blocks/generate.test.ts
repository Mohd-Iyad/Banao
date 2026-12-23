import { describe, expect, it } from 'vitest'
import { DEFS, defOf } from '../../src/blocks/defs'
import { generate, quoted } from '../../src/blocks/generate'
import { blink, emptyBlocks } from '../../src/blocks/starter'
import { isEmptySketch } from '../../src/blocks/standing'
import { inside, make, num, sketch } from './helpers'
import type { Saved } from '../../src/blocks/defs'

const of = (loop: Saved[], start: Saved[] = [], variables?: { id: string; name: string }[], board: Parameters<typeof generate>[1] = 'uno') => generate(sketch(loop, start, variables), board).code
/** Only the lines inside loop(), without remarks */
const loopOf = (...a: Parameters<typeof of>) => of(...a).split('void loop() {\n')[1].split('\n').slice(0, -2).map(l => l.replace(/\s*\/\/.*/, '').trim()).filter(Boolean)
const print = (v: Saved) => make('serial_line', 'uno', {}, { VALUE: v })
const says = (v: Saved) => loopOf([print(v)])[0].slice('Serial.println('.length, -2)
const sum = (OP: string, A: Saved, B: Saved) => make('sum', 'uno', { OP }, { A, B }), box = (id = 'v1') => make('var_get', 'uno', { VAR: { id } })
const set = (VALUE: Saved, id = 'v1') => make('var_set', 'uno', { VAR: { id } }, { VALUE }), knob = () => make('pin_measure')

describe('whole sketches', () => {
  it('writes Blink like a textbook', () => {
    expect(generate(blink('uno'), 'uno').code).toBe(`void setup() {
  pinMode(13, OUTPUT);  // this pin turns something on and off
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);  // 1 second
  digitalWrite(13, LOW);
  delay(1000);  // 1 second
}
`)
  })
  it('gives an empty sketch for no blocks, and Banao sees that it is empty', () => {
    const { code } = generate(emptyBlocks(), 'uno'); expect(isEmptySketch(code)).toBe(true); expect(code).toContain('// runs again and again')
  })
  it('puts everything that is needed at the top, once', () => {
    const servo = (a: number) => make('servo', 'uno', {}, { ANGLE: num(a) }), code = of([servo(0), servo(90), make('servo', 'uno', { PIN: '10' }), print(make('distance')), print(make('distance')), make('lcd'), make('lcd', 'uno', { ROW: '1' }), make('oled')])
    for (const once of ['#include <Servo.h>', '#include <Wire.h>', 'Servo servo9;', 'Servo servo10;', 'servo9.attach(9);', 'Serial.begin(9600);', 'int readDistance(int trig, int echo) {', 'pinMode(12, OUTPUT);', 'pinMode(11, INPUT);', 'lcd.init();', 'void showOnLcd(', 'void showOnOled(']) expect(code.split(once), once).toHaveLength(2)
    const at = (s: string) => code.indexOf(s); expect(at('#include')).toBe(0); expect(at('Servo servo9')).toBeLessThan(at('int readDistance')); expect(at('int readDistance')).toBeLessThan(at('void setup')); expect(at('void setup')).toBeLessThan(at('void loop'))
  })
  it('leaves loose blocks out', () => {
    const ws = sketch([make('wait_ms')]); ws.blocks.blocks.push({ ...make('tone'), id: 'loose' }); const made = generate(ws, 'uno')
    expect(made.code).not.toContain('tone'); expect(made.lines.has('loose')).toBe(false)
  })
  it('chooses one mode for a pin with two jobs', () => { expect(of([inside('if_do', 'DO', [make('pin_set', 'uno', { PIN: '2' })], { IF: make('pin_button') })]).match(/pinMode/g)).toHaveLength(1) })
  it('uses the servo file of the board', () => { expect(of([make('servo', 'esp32')], [], undefined, 'esp32')).toContain('#include <ESP32Servo.h>') })
})

describe('numbers', () => {
  it('divides without surprises', () => {
    expect(says(sum('/', num(7), num(2)))).toBe('7 / 2.0'); expect(says(sum('/', num(10), box()))).toBe('10.0 / count'); expect(says(sum('/', box(), box('v2')))).toBe('(float)count / myScore')
    expect(says(sum('/', num(2.5), num(2)))).toBe('2.5 / 2'); expect(says(sum('/', sum('+', knob(), num(1)), box()))).toBe('(float)(analogRead(A0) + 1) / count')
  })
  it('makes room for large results', () => {
    expect(says(sum('*', knob(), num(100)))).toBe('(long)analogRead(A0) * 100'); expect(says(sum('*', knob(), num(5)))).toBe('analogRead(A0) * 5'); expect(says(sum('+', num(30000), num(30000)))).toBe('(long)30000 + 30000')
  })
  it('keeps the order of the blocks with brackets', () => {
    expect(says(sum('*', sum('+', num(1), num(2)), num(3)))).toBe('(1 + 2) * 3'); expect(says(sum('-', num(1), sum('-', num(2), num(3))))).toBe('1 - (2 - 3)'); expect(says(sum('+', sum('*', num(1), num(2)), num(3)))).toBe('1 * 2 + 3')
    expect(says(sum('-', num(1), num(-2)))).toBe('1 - (-2)'); expect(says(sum('/', num(8), sum('*', num(2), num(2))))).toBe('8.0 / (2 * 2)')
    const less = make('compare', 'uno', { OP: '<' }, { A: sum('+', num(1), num(2)), B: num(3) }), or = make('both', 'uno', { OP: '||' }, { A: less, B: less })
    expect(says(less)).toBe('1 + 2 < 3'); expect(says(make('opposite', 'uno', {}, { A: less }))).toBe('!(1 + 2 < 3)'); expect(says(make('both', 'uno', { OP: '&&' }, { A: or, B: less }))).toBe('(1 + 2 < 3 || 1 + 2 < 3) && 1 + 2 < 3')
  })
  it('gives the last number of random too', () => { expect(says(make('random'))).toBe('random(1, 7)'); expect(says(make('random', 'uno', {}, { TO: box() }))).toBe('random(1, count + 1)') })
  it('asks a sensor only once', () => {
    expect(says(make('keep', 'uno', {}, { VALUE: box() }))).toBe('constrain(count, 0, 100)'); expect(says(make('keep', 'uno', {}, { VALUE: knob() }))).toBe('keepBetween(analogRead(A0), 0, 100)')
    expect(loopOf([make('repeat', 'uno', {}, { TIMES: make('random') })])[0]).toBe('for (int i = random(1, 7); i > 0; i--) {')
    expect(loopOf([make('count_with', 'uno', {}, { TO: knob() })]).slice(0, 2)).toEqual(['int last = analogRead(A0);', 'for (count = 1; count <= last; count++) {'])
  })
  it('never writes a number in a way C++ reads differently', () => { expect(says(num(0.000001))).toBe('0.000001'); expect(says(num(-0))).toBe('0'); expect(says(num(0.00000001))).toMatch(/^0\.0+$/) })
})

describe('variables', () => {
  const typeIn = (...steps: Saved[]) => /^(\w+) count = /m.exec(of(steps))?.[1]
  it('chooses the type from what is put in', () => {
    expect(typeIn(set(num(3)))).toBe('int'); expect(typeIn(set(num(2.5)))).toBe('float'); expect(typeIn(set(num(40000)))).toBe('long'); expect(typeIn(set(make('truth')))).toBe('bool'); expect(typeIn(set(make('truth')), set(num(3)))).toBe('int')
    expect(typeIn(set(make('clock')))).toBe('long'); expect(typeIn(make('var_change', 'uno', {}, { BY: num(0.1) }))).toBe('float'); expect(typeIn(set(box('v2')), set(sum('/', num(1), num(3)), 'v2'))).toBe('float')
  })
  it('makes names that C++ accepts, each one once', () => {
    const names = ['int', 'My Score!', 'my score', '3 lights', 'LED', 'température', 'مرحبا', '分数', 'delay', 'loop', 'B1', 'lcd', 'i', '_'], vars = names.map((name, i) => ({ id: `x${i}`, name }))
    const code = of([make('repeat'), make('lcd'), ...vars.map(v => set(num(1), v.id))], [], vars), found = [...code.matchAll(/^int (\w+) = 0;$/gm)].map(m => m[1])
    expect(found).toEqual(['intValue', 'myScore', 'myScore2', 'n3Lights', 'led', 'temperature', 'value', 'value2', 'delayValue', 'loopValue', 'b1', 'lcd', 'i', 'value3']); expect(code).toContain('LiquidCrystal_I2C lcd2('); expect(code).toContain('for (int i2 = 0;')
  })
  it('counts down when the first number is larger', () => { expect(loopOf([make('count_with', 'uno', {}, { FROM: num(5), TO: num(1) })])[0]).toBe('for (count = 5; count >= 1; count--) {') })
  it('writes minus for a change below zero', () => { expect(loopOf([make('var_change', 'uno', {}, { BY: num(-2) })])[0]).toBe('count = count - 2;') })
})

describe('text', () => {
  it('escapes everything that would end the text', () => {
    expect(quoted('say "hi" \\ bye\nnew\tline')).toBe('"say \\"hi\\" \\\\ bye\\nnew\\tline"'); expect(quoted('21 °C 😀 \u202Ex\u0000\uD800')).toBe('"21 °C 😀 x"')
    expect(says(make('text', 'uno', { TEXT: '"); delay(1); ("' }))).toBe('"\\"); delay(1); (\\""')
  })
  it('joins text and numbers', () => {
    const t = (TEXT: string) => make('text', 'uno', { TEXT }), join = (A: Saved, B: Saved) => make('join', 'uno', {}, { A, B })
    expect(says(join(t('a'), knob()))).toBe('String("a") + analogRead(A0)'); expect(says(join(join(t('a'), num(1)), t('b')))).toBe('String("a") + 1 + "b"'); expect(says(join(num(1), join(t('a'), sum('+', num(1), num(2)))))).toBe('String(1) + (String("a") + (1 + 2))')
  })
  it('prints names in a form that the graph reads', () => { expect(loopOf([make('serial_value', 'uno', { NAME: 'light' }, { VALUE: knob() })])).toEqual(['Serial.print("light: ");', 'Serial.println(analogRead(A0));']) })
})

describe('steps', () => {
  it('puts loops inside loops with their own counters', () => { expect(loopOf([inside('repeat', 'DO', [make('repeat'), make('repeat')])]).filter(l => l.startsWith('for'))).toEqual(['for (int i = 0; i < 10; i++) {', 'for (int j = 0; j < 10; j++) {', 'for (int j = 0; j < 10; j++) {']) })
  it('writes else if', () => { expect(loopOf([inside('if_else', 'ELSE', [make('if_else')])]).filter(l => l !== '')).toEqual(['if (true) {', '} else if (true) {', '} else {', '}']) })
  it('waits for a button', () => { expect(loopOf([make('wait_until', 'uno', {}, { IF: make('pin_button') })])).toEqual(['while (digitalRead(2) != LOW) {', '}']); expect(loopOf([make('wait_until')])[0]).toBe('while (false) {') })
  it('waits parts of a second', () => { const s = (n: Saved) => loopOf([make('wait_s', 'uno', {}, { TIME: n })])[0]; expect(s(num(0.5))).toBe('delay(500);'); expect(s(num(-1))).toBe('delay(0);'); expect(s(knob())).toBe('delay((long)analogRead(A0) * 1000);') })
  it('writes something for every block, also with empty places', () => {
    for (const d of DEFS.filter(x => !x.hat)) {
      const bare: Saved = { type: d.type, ...(d.args.some(a => a.type === 'field_variable') && { fields: { VAR: { id: 'v1' } } }) }
      const code = loopOf([d.gives ? { type: 'serial_line', inputs: { VALUE: { block: bare } } } : bare]).join('\n'); expect(code, d.type).not.toMatch(/undefined|NaN|null/); expect(code.length, d.type).toBeGreaterThan(3)
      expect(defOf(d.type)).toBe(d)
    }
  })
})

describe('which block wrote which line', () => {
  it('knows the lines of a block, of what it needs above, and of the values in it', () => {
    const ws = sketch([inside('repeat', 'DO', [{ ...make('pin_set'), id: 'light' }, { ...make('wait_ms', 'uno', {}, { TIME: { ...knob(), id: 'knob' } }), id: 'wait' }])]), made = generate(ws, 'uno'), rows = made.code.split('\n'), text = (id: string) => made.lines.get(id)!.map(n => rows[n - 1].trim())
    expect(text('light')).toEqual(['pinMode(13, OUTPUT);  // this pin turns something on and off', 'digitalWrite(13, HIGH);']); expect(text('knob')).toEqual(['delay(analogRead(A0));']); expect(text('forever')).toHaveLength(6)
    expect(made.owner[rows.findIndex(r => r.includes('digitalWrite'))]).toBe('light'); expect(made.owner[0]).toBe('start')
  })
})
