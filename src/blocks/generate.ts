// Writes the Arduino code of a set of blocks. Pure: saved blocks and a board go in, text and line numbers come out.
// Kinds of numbers: `int` for everyday numbers, `long` where a result may not fit in 16 bits, and `float` as soon as a number has a point.
// A division always keeps the numbers after the point (7 / 2.0), because 7 / 2 = 3 surprises everybody who has not met integer division yet.
import { type BoardType, is32, isEsp } from '../compiler/boards'
import { SPECS } from '../sim/board/specs'
import type { Workspace } from './clean'
import { type Arg, defOf, type Saved } from './defs'
import { cppName, namer } from './names'
import { usualPin } from './pins'

export interface Made { code: string; /** Lines (from 1) that belong to each block, by its id */ lines: Map<string, number[]>; /** The block that wrote each line; line 1 is at 0 */ owner: (string | null)[] }

type Type = 'bool' | 'int' | 'long' | 'float' | 'text'
const ORDER: Type[] = ['bool', 'int', 'long', 'float']
const join = (a: Type, b: Type) => ORDER[Math.max(ORDER.indexOf(a), ORDER.indexOf(b))]
/** How tightly the last sign of a piece of code holds: a lower number holds tighter */
const ATOM = 0, UNARY = 3, TIMES = 5, PLUS = 6, LESS = 9, SAME = 10, LOGIC = 14
interface Value {
  code: string; holds: number; type: Type
  /** The largest it probably gets, without its sign. Decides when a sum needs a long. */
  most: number
  /** Asking twice gives the same answer. Not so for random numbers and sensors. */
  calm: boolean
  /** A number that is written out */
  plain?: number
}
const FITS = 32767
/** An int in a variable mostly holds a count or a measurement. Ten times that still fits. */
const USUAL_MOST = 3200

interface Line { text: string; ids: Set<string>; owner: string | null }
const line = (text: string, ids: Iterable<string> = [], owner: string | null = null): Line => ({ text, ids: new Set(ids), owner })
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uD800-\uDFFF]/gu

/** Text between quotes, safe for C++ */
export const quoted = (text: string) => `"${text.replace(/\r\n?/g, '\n').replace(HIDDEN, '').replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`
const written = (n: number) => Number.isInteger(n) ? String(n || 0) : n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0')
const literal = (n: number): Value => {
  const whole = Number.isInteger(n), size = Math.abs(n)
  return { code: written(n), holds: n < 0 ? UNARY : ATOM, type: !whole ? 'float' : size > FITS ? 'long' : 'int', most: size, calm: true, plain: n }
}
const tight = (v: Value, limit: number) => v.holds > limit ? `(${v.code})` : v.code
const numeric = (v: Value): Value => v.type === 'bool' ? { ...v, type: 'int', most: 1 } : v
const RANK = { INPUT: 1, INPUT_PULLUP: 2, OUTPUT: 3 }
type Mode = keyof typeof RANK

class Maker {
  private give = namer()
  private names = new Map<string, string>()
  /** Every type that was put in a variable */
  found = new Map<string, Type>()
  private includes = new Map<string, Set<string>>()
  private objects = new Map<string, Line & { name: string; begin: string[] }>()
  private boxes = new Map<string, Set<string>>()
  private modes = new Map<string, { mode: Mode; ids: Set<string> }>()
  private helpers = new Map<string, { name: string; text: string[]; ids: Set<string> }>()
  private serial = new Set<string>()
  private dice = new Set<string>()
  private measured = new Set<string>()
  private told = new Set<string>()
  private out: Line[] = []
  /** The blocks around the line that is being written, the innermost last */
  private around: string[] = []
  /** Value blocks and remarks of the line that is being written */
  private parts = new Set<string>()
  private remark = ''
  private indent = 1
  private loops: string[] = []
  private inLoop = 0

  constructor(private ws: Workspace, private board: BoardType, private types: Map<string, Type>) {
    for (const v of ws.variables ?? []) this.names.set(v.id, this.give(cppName(v.name)))
  }

  // Reading a block

  private arg(b: Saved, name: string) { return defOf(b.type)!.args.find(a => 'name' in a && a.name === name) as Exclude<Arg, { type: 'input_end_row' | 'input_dummy' }> }
  private field(b: Saved, name: string): string | number {
    const v = b.fields?.[name], a = this.arg(b, name)
    if (typeof v === 'string' || typeof v === 'number') return v
    return a.type === 'field_pin' ? usualPin(this.board, a.use) : a.type === 'field_dropdown' ? a.options[0][1] : a.type === 'field_number' ? a.value : a.type === 'field_input' ? a.text : ''
  }
  private choice(b: Saved, name: string) { return String(this.field(b, name)) }
  private pin(b: Saved, name = 'PIN', mode?: Mode) {
    // The light of the newer boards takes colours. Only under its own name does on and off work.
    const chosen = this.choice(b, name), pin = b.type === 'pin_set' && SPECS[this.board].rgb && chosen === SPECS[this.board].light ? 'LED_BUILTIN' : chosen
    if (mode) { const m = this.modes.get(pin), ids = m?.ids ?? new Set<string>(); ids.add(b.id ?? ''); this.modes.set(pin, { mode: m && RANK[m.mode] > RANK[mode] ? m.mode : mode, ids }) }
    return pin
  }
  private box(b: Saved): { id: string; name: string } {
    const id = (b.fields?.VAR as { id?: string } | undefined)?.id ?? '', name = this.names.get(id) ?? 'value'
    this.boxes.set(id, (this.boxes.get(id) ?? new Set()).add(b.id ?? '')); return { id, name }
  }
  private put(id: string, type: Type) { const was = this.found.get(id); this.found.set(id, was ? join(was, type) : type) }

  // Writing

  private say(text: string, note = '') {
    const said = [note, this.remark].filter(Boolean).join('. ')
    this.out.push(line('  '.repeat(this.indent) + text + (said ? `  // ${said}` : ''), [...this.around, ...this.parts], this.around.at(-1) ?? null))
    this.parts = new Set(); this.remark = ''
  }
  /** A remark that is only made the first time */
  private once(key: string, text: string) { if (this.told.has(key)) return ''; this.told.add(key); return text }
  private explain(key: string, text: string) { const t = this.once(key, text); if (t) this.remark = this.remark || t; }
  private include(file: string, id = '') { this.includes.set(file, (this.includes.get(file) ?? new Set()).add(id)) }
  private object(key: string, want: string, b: Saved, make: (name: string) => string, begin: (name: string) => string[]) {
    let o = this.objects.get(key)
    if (!o) { const name = this.give(want); o = { ...line(make(name)), name, begin: begin(name) }; this.objects.set(key, o) }
    o.ids.add(b.id ?? ''); return o.name
  }
  private helper(want: string, b: Saved, make: (name: string) => string[]) {
    let h = this.helpers.get(want)
    if (!h) { const name = this.give(want); h = { name, text: make(name), ids: new Set() }; this.helpers.set(want, h) }
    h.ids.add(b.id ?? ''); return h.name
  }

  // Values

  private value(b: Saved, name: string): Value {
    const put = b.inputs?.[name], a = this.arg(b, name), inside = put?.block ?? put?.shadow
    if (inside) return this.worth(inside)
    return a.type === 'input_value' && a.empty ? this.worth({ type: a.empty[0], fields: a.empty[1] }) : literal(0)
  }
  private number(b: Saved, name: string) { return numeric(this.value(b, name)) }

  private worth(b: Saved): Value {
    if (b.id) this.parts.add(b.id)
    const call = (code: string, type: Type, most = Infinity, calm = false): Value => ({ code, holds: ATOM, type, most, calm })
    switch (b.type) {
      case 'number': case 'level': case 'angle': case 'note': return literal(Number(this.field(b, b.type === 'note' ? 'NOTE' : 'NUM')))
      case 'truth': return { ...call(this.choice(b, 'VALUE'), 'bool', 1, true) }
      case 'text': return call(quoted(this.choice(b, 'TEXT')), 'text', 0, true)
      case 'var_get': { const { id, name } = this.box(b), type = this.types.get(id) ?? 'int'; return call(name, type, type === 'bool' ? 1 : type === 'int' ? USUAL_MOST : Infinity, true) }
      case 'pin_button': return { code: `digitalRead(${this.pin(b, 'PIN', 'INPUT_PULLUP')}) == LOW`, holds: SAME, type: 'bool', most: 1, calm: false }
      case 'pin_read': return { code: `digitalRead(${this.pin(b, 'PIN', 'INPUT')}) == HIGH`, holds: SAME, type: 'bool', most: 1, calm: false }
      case 'pin_measure': { const pin = this.pin(b); this.measured.add(pin); return call(`analogRead(${pin})`, 'int', is32(this.board) ? 4095 : 1023) }
      case 'compare': {
        const op = this.choice(b, 'OP'), holds = op === '==' || op === '!=' ? SAME : LESS, a = this.number(b, 'A'), c = this.number(b, 'B')
        return { code: `${tight(a, PLUS)} ${op} ${tight(c, PLUS)}`, holds, type: 'bool', most: 1, calm: a.calm && c.calm }
      }
      case 'both': { const a = this.value(b, 'A'), c = this.value(b, 'B'); return { code: `${tight(a, SAME)} ${this.choice(b, 'OP')} ${tight(c, SAME)}`, holds: LOGIC, type: 'bool', most: 1, calm: a.calm && c.calm } }
      case 'opposite': { const a = this.value(b, 'A'); return { code: `!${tight(a, UNARY - 1)}`, holds: UNARY, type: 'bool', most: 1, calm: a.calm } }
      case 'sum': return this.sum(this.choice(b, 'OP'), this.number(b, 'A'), this.number(b, 'B'))
      case 'rest': {
        const whole = (v: Value) => v.plain !== undefined ? literal(Math.trunc(v.plain)) : v.type === 'float' ? { ...v, code: `(long)${tight(v, UNARY)}`, holds: UNARY, type: 'long' as const } : v
        const a = whole(this.number(b, 'A')); let c = whole(this.number(b, 'B')); if (c.plain === 0) c = literal(1)
        return { code: `${tight(a, TIMES)} % ${tight(c, UNARY)}`, holds: TIMES, type: join(a.type, c.type), most: c.most, calm: a.calm && c.calm }
      }
      case 'random': {
        const a = this.number(b, 'FROM'), c = this.number(b, 'TO'), most = Math.max(a.most, c.most); if (b.id) this.dice.add(b.id); else this.dice.add('')
        this.explain('random', 'random never gives the last number itself')
        const end = c.plain !== undefined ? literal(Math.trunc(c.plain) + 1).code : `${tight(c, PLUS)} + 1`
        return call(`random(${a.code}, ${end})`, most <= FITS ? 'int' : 'long', most)
      }
      case 'map': {
        const [v, a, c, d, e] = ['VALUE', 'A', 'B', 'C', 'D'].map(n => this.number(b, n)), most = Math.max(d.most, e.most)
        return call(`map(${[v, a, c, d, e].map(x => x.code).join(', ')})`, most <= FITS ? 'int' : 'long', most, [v, a, c, d, e].every(x => x.calm))
      }
      case 'keep': {
        const all = ['VALUE', 'LOW', 'HIGH'].map(n => this.number(b, n)), type = all.map(v => v.type).reduce(join), args = all.map(v => v.code).join(', '), most = Math.max(all[1].most, all[2].most)
        if (all.every(v => v.calm)) return call(`constrain(${args})`, type, most, true)
        // constrain asks for its number up to three times, and a sensor could answer something else each time
        const kind = type === 'float' ? 'float' : 'long', name = this.helper(type === 'float' ? 'keepBetweenExact' : 'keepBetween', b, n => ['// Keeps a number between the lowest and the highest one that are allowed', `${kind} ${n}(${kind} number, ${kind} low, ${kind} high) {`, '  return constrain(number, low, high);', '}'])
        return call(`${name}(${args})`, type, most)
      }
      case 'round': { const a = this.number(b, 'A'); return call(`${a.calm ? 'round' : 'lround'}(${a.code})`, a.most <= FITS ? 'int' : 'long', a.most, a.calm) }
      case 'clock': return call('millis()', 'long', Infinity, true)
      case 'join': {
        const a = this.value(b, 'A'), c = this.value(b, 'B'), start = a.type === 'text' && a.holds !== ATOM ? a.code : `String(${a.code})`
        return { code: `${start} + ${tight(c, TIMES)}`, holds: PLUS, type: 'text', most: 0, calm: a.calm && c.calm }
      }
      case 'distance': {
        const trig = this.pin(b, 'TRIG', 'OUTPUT'), echo = this.pin(b, 'ECHO', 'INPUT')
        const name = this.helper('readDistance', b, n => ['// Sends out a short sound and measures how long the echo takes. Gives the distance in cm.', `int ${n}(int trig, int echo) {`, '  digitalWrite(trig, LOW);', '  delayMicroseconds(2);', '  digitalWrite(trig, HIGH);', '  delayMicroseconds(10);', '  digitalWrite(trig, LOW);', '  long time = pulseIn(echo, HIGH, 30000);  // in millionths of a second', '  if (time == 0) return 400;               // no echo: nothing is near', '  return time / 58;                        // sound needs 58 for 1 cm, there and back', '}'])
        return call(`${name}(${trig}, ${echo})`, 'int', 520)
      }
      case 'temperature': case 'humidity': {
        const pin = this.pin(b); this.include('DHT.h', b.id)
        const name = this.object(`dht${pin}`, `dht${pin}`, b, n => `DHT ${n}(${pin}, ${this.choice(b, 'KIND')});`, n => [`${n}.begin();`])
        return call(`${name}.${b.type === 'humidity' ? 'readHumidity' : 'readTemperature'}()`, 'float', 100, true)
      }
    }
    return literal(0)
  }

  private sum(op: string, a: Value, b: Value): Value {
    const calm = a.calm && b.calm, holds = op === '*' || op === '/' ? TIMES : PLUS, type = join(a.type, b.type)
    // Minus and divide are worked out from the left, so what stands on the right holds itself together
    const right = (v: Value) => v.code[0] === '-' ? `(${v.code})` : tight(v, op === '+' ? PLUS : op === '*' || op === '-' ? holds - 1 : UNARY)
    if (op === '/') {
      let left = tight(a, TIMES), low = right(b)
      if (type !== 'float') {
        const point = b.plain !== undefined || a.plain !== undefined
        if (b.plain !== undefined) low = right(literal(b.plain)).replace(/\d+/, '$&.0'); else if (a.plain !== undefined) left = `${a.code}.0`; else left = `(float)${tight(a, UNARY)}`
        this.explain('point', `${point ? '.0' : '(float)'} keeps the numbers after the point`)
      }
      return { code: `${left} / ${low}`, holds, type: 'float', most: b.type === 'float' ? Infinity : a.most, calm }
    }
    const most = op === '*' ? a.most * b.most : a.most + b.most, left = tight(a, holds)
    if (type !== 'int' || most <= FITS) return { code: `${left} ${op} ${right(b)}`, holds, type, most, calm }
    this.explain('long', '(long) makes room for a large number')
    return { code: `(long)${tight(a, UNARY)} ${op} ${right(b)}`, holds, type: 'long', most, calm }
  }
  /** As text, for the helpers that take text */
  private words(v: Value) { return v.type === 'text' ? v.code : `String(${v.code})` }

  // Blocks in a row

  private row(b: Saved | undefined, empty: string) {
    if (!b) { this.say(`// ${empty}`); return }
    for (let now: Saved | undefined = b; now; now = now.next?.block) { this.around.push(now.id ?? ''); this.step(now); this.around.pop(); this.parts = new Set(); this.remark = '' }
  }
  private inner(b: Saved, name: string, loop = false) {
    this.indent++; if (loop) this.inLoop++
    this.row(b.inputs?.[name]?.block, 'nothing here yet'); this.indent--; if (loop) this.inLoop--
  }
  private counter() { return this.loops[this.inLoop] ??= this.give('ijkmn'[this.inLoop] ?? 'round') }

  private step(b: Saved) {
    switch (b.type) {
      case 'pin_set': return this.say(`digitalWrite(${this.pin(b, 'PIN', 'OUTPUT')}, ${this.choice(b, 'STATE')});`)
      case 'pin_dim': { const pin = this.pin(b, 'PIN', 'OUTPUT'); return this.say(`analogWrite(${pin}, ${this.number(b, 'LEVEL').code});`, this.once('dim', 'from 0 (off) to 255 (fully on)')) }
      case 'motor_speed': { const pin = this.pin(b, 'PIN', 'OUTPUT'); return this.say(`analogWrite(${pin}, ${this.number(b, 'SPEED').code});`, this.once('speed', 'the speed, from 0 to 255')) }
      case 'wait_ms': return this.say(`delay(${this.number(b, 'TIME').code});`)
      case 'wait_s': {
        const t = this.number(b, 'TIME'); if (t.plain === undefined) return this.say(`delay(${this.sum('*', t, literal(1000)).code});`)
        const s = Math.max(0, t.plain); return this.say(`delay(${Math.min(4e9, Math.round(s * 1000))});`, `${written(s)} second${s === 1 ? '' : 's'}`)
      }
      case 'repeat': {
        const n = this.number(b, 'TIMES'), i = this.counter(), kind = n.type === 'int' ? 'int' : 'long'
        if (n.plain !== undefined) this.say(`for (${kind} ${i} = 0; ${i} < ${Math.max(0, Math.trunc(n.plain))}; ${i}++) {`, `${Math.max(0, Math.trunc(n.plain))} times`)
        // Counting down asks for the number only once, at the start
        else this.say(`for (${kind} ${i} = ${n.code}; ${i} > 0; ${i}--) {`, this.once('down', 'counts down to 0'))
        this.inner(b, 'DO', true); return this.say('}')
      }
      case 'count_with': {
        const { id, name } = this.box(b), from = this.number(b, 'FROM'), to = this.number(b, 'TO'); let end = to.code
        this.put(id, join(join(from.type, to.type), to.most >= FITS || from.most >= FITS ? 'long' : 'int'))
        const down = from.plain !== undefined && to.plain !== undefined && from.plain > to.plain
        if (to.plain === undefined) { end = this.give('last'); this.say(`${to.type} ${end} = ${to.code};`) }
        this.say(`for (${name} = ${from.code}; ${name} ${down ? '>=' : '<='} ${end}; ${name}${down ? '--' : '++'}) {`)
        this.inner(b, 'DO', true); return this.say('}')
      }
      case 'while_do': this.say(`while (${this.value(b, 'IF').code}) {`); this.inner(b, 'DO', true); return this.say('}')
      case 'wait_until': {
        const v = this.value(b, 'IF'), pin = /^digitalRead\(\w+\) == /.test(v.code) && v.holds === SAME
        this.say(`while (${pin ? v.code.replace('==', '!=') : v.code === 'true' ? 'false' : v.code === 'false' ? 'true' : `!${tight(v, UNARY - 1)}`}) {`)
        this.indent++; this.say('// wait'); this.indent--; return this.say('}')
      }
      case 'if_do': case 'if_else': return this.choose(b, '')
      case 'var_set': { const { id, name } = this.box(b), v = this.value(b, 'VALUE'); this.put(id, v.type); return this.say(`${name} = ${v.code};`) }
      case 'var_change': {
        const { id, name } = this.box(b), by = this.number(b, 'BY'), less = by.plain !== undefined && by.plain < 0; this.put(id, by.type)
        return this.say(`${name} = ${name} ${less ? `- ${literal(-by.plain!).code}` : `+ ${by.code[0] === '-' ? `(${by.code})` : by.code}`};`)
      }
      case 'serial_line': this.serial.add(b.id ?? ''); return this.say(`Serial.println(${this.value(b, 'VALUE').code});`)
      case 'serial_print': this.serial.add(b.id ?? ''); return this.say(`Serial.print(${this.value(b, 'VALUE').code});`)
      case 'serial_value': this.serial.add(b.id ?? ''); this.say(`Serial.print(${quoted(`${this.choice(b, 'NAME')}: `)});`); return this.say(`Serial.println(${this.value(b, 'VALUE').code});`)
      case 'play': {
        const note = this.number(b, 'NOTE'), pin = this.pin(b, 'PIN', 'OUTPUT'); this.say(`tone(${pin}, ${note.code});`)
        this.say(`delay(${this.number(b, 'TIME').code});`); return this.say(`noTone(${pin});`)
      }
      case 'tone': { const note = this.number(b, 'NOTE'); return this.say(`tone(${this.pin(b, 'PIN', 'OUTPUT')}, ${note.code});`) }
      case 'tone_stop': return this.say(`noTone(${this.pin(b, 'PIN', 'OUTPUT')});`)
      case 'servo': {
        const pin = this.pin(b); this.include(is32(this.board) ? 'ESP32Servo.h' : 'Servo.h', b.id)
        const name = this.object(`servo${pin}`, `servo${pin}`, b, n => `Servo ${n};`, n => [`${n}.attach(${pin});`])
        return this.say(`${name}.write(${this.number(b, 'ANGLE').code});`)
      }
      case 'motor': {
        const one = this.pin(b, 'IN1', 'OUTPUT'), two = this.pin(b, 'IN2', 'OUTPUT'), way = this.choice(b, 'WAY')
        this.say(`digitalWrite(${one}, ${way === 'forward' ? 'HIGH' : 'LOW'});`, `motor ${way === 'stop' ? 'stops' : `turns ${way}`}`); return this.say(`digitalWrite(${two}, ${way === 'backward' ? 'HIGH' : 'LOW'});`)
      }
      case 'lcd': {
        const lcd = this.lcd(b), show = this.helper('showOnLcd', b, n => ['// Writes on one line of the LCD and wipes what was there. Line 0 is the first one.', `void ${n}(int row, String text) {`, '  while (text.length() < 16) text += " ";', `  ${lcd}.setCursor(0, row);`, `  ${lcd}.print(text);`, '}'])
        return this.say(`${show}(${this.choice(b, 'ROW')}, ${this.words(this.value(b, 'TEXT'))});`)
      }
      case 'lcd_clear': return this.say(`${this.lcd(b)}.clear();`)
      case 'oled': {
        const d = this.oled(b), show = this.helper('showOnOled', b, n => ['// Writes on one line of the OLED and wipes what was there. Line 0 is the first one.', `void ${n}(int row, String text) {`, `  ${d}.fillRect(0, row * 16, 128, 16, SSD1306_BLACK);`, `  ${d}.setCursor(0, row * 16);`, `  ${d}.print(text);`, `  ${d}.display();  // now it shows`, '}'])
        return this.say(`${show}(${this.choice(b, 'ROW')}, ${this.words(this.value(b, 'TEXT'))});`)
      }
      case 'oled_clear': { const d = this.oled(b); this.say(`${d}.clearDisplay();`); return this.say(`${d}.display();`) }
    }
  }
  private lcd(b: Saved) {
    this.include('Wire.h', b.id); this.include('LiquidCrystal_I2C.h', b.id)
    return this.object('lcd', 'lcd', b, n => `LiquidCrystal_I2C ${n}(0x27, 16, 2);`, n => [`${n}.init();`, `${n}.backlight();`])
  }
  private oled(b: Saved) {
    for (const f of ['Wire.h', 'Adafruit_GFX.h', 'Adafruit_SSD1306.h']) this.include(f, b.id)
    return this.object('oled', 'display', b, n => `Adafruit_SSD1306 ${n}(128, 64, &Wire, -1);`, n => [`${n}.begin(SSD1306_SWITCHCAPVCC, 0x3C);`, `${n}.setTextSize(2);`, `${n}.setTextColor(SSD1306_WHITE);`, `${n}.setTextWrap(false);`, `${n}.clearDisplay();`])
  }
  /** One `if` that stands alone after an else goes on the same line: else if */
  private choose(b: Saved, before: string) {
    this.say(`${before}if (${this.value(b, 'IF').code}) {`); this.inner(b, 'DO')
    if (b.type === 'if_else') {
      const other = b.inputs?.ELSE?.block
      if (other && !other.next && (other.type === 'if_do' || other.type === 'if_else')) { this.around.push(other.id ?? ''); this.choose(other, '} else '); this.around.pop(); return }
      this.say('} else {'); this.inner(b, 'ELSE')
    }
    this.say('}')
  }

  // The whole sketch

  private body(hat: string, empty: string): Line[] {
    const b = this.ws.blocks.blocks.find(x => x.type === hat); this.out = []; this.around = [b?.id ?? '']
    this.row(b?.next?.block, empty); this.around = []
    return this.out
  }
  private seed(): string[] {
    if (!this.dice.size || isEsp(this.board)) return []
    const wires = this.objects.has('lcd') || this.objects.has('oled') ? ['A4', 'A5'] : [], free = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].find(p => !this.measured.has(p) && !this.modes.has(p) && !wires.includes(p)) ?? 'A0'
    return [`  randomSeed(analogRead(${free}));  // other random numbers after each start`]
  }

  make(): Made {
    const idOf = (hat: string) => this.ws.blocks.blocks.find(x => x.type === hat)?.id ?? null, start = idOf('start'), forever = idOf('forever')
    const setup = this.body('start', 'runs once, when the board starts'), loop = this.body('forever', 'runs again and again')
    const all: Line[] = [], gap = () => { if (all.length && all.at(-1)!.text) all.push(line('')) }, first = (ids: Set<string>) => [...ids][0] || null
    for (const [f, ids] of this.includes) all.push(line(`#include <${f}>`, ids, first(ids)))
    gap()
    for (const o of this.objects.values()) all.push(line(o.text, o.ids, first(o.ids)))
    for (const v of this.ws.variables ?? []) {
      const ids = this.boxes.get(v.id); if (!ids) continue
      const type = this.types.get(v.id) ?? 'int'; all.push(line(`${type} ${this.names.get(v.id)} = ${type === 'bool' ? 'false' : '0'};`, ids, first(ids)))
    }
    gap()
    for (const h of this.helpers.values()) { for (const t of h.text) all.push(line(t, h.ids, first(h.ids))); gap() }

    const ready: Line[] = [], own = (id: string | null) => id ? [id] : []
    if (this.serial.size) ready.push(line('  Serial.begin(9600);  // starts the Serial monitor', this.serial, first(this.serial)))
    const words: Record<Mode, string> = { OUTPUT: 'this pin turns something on and off', INPUT: 'this pin listens', INPUT_PULLUP: 'stays on until the button joins it to GND' }
    for (const [pin, { mode, ids }] of this.modes) { const note = this.once(mode, words[mode]); ready.push(line(`  pinMode(${pin}, ${mode});${note ? `  // ${note}` : ''}`, ids, first(ids))) }
    for (const o of this.objects.values()) for (const t of o.begin) ready.push(line(`  ${t}`, o.ids, first(o.ids)))
    for (const t of this.seed()) ready.push(line(t, this.dice, first(this.dice)))
    const busy = setup.some(l => !l.text.trim().startsWith('// runs once')), within = [...ready, ...(ready.length && busy ? [line('')] : []), ...(ready.length && !busy ? [] : setup)]
    all.push(line('void setup() {', own(start), start), ...within.map(l => (start && l.ids.add(start), l)), line('}', own(start), start), line(''))
    all.push(line('void loop() {', own(forever), forever), ...loop, line('}', own(forever), forever))

    const lines = new Map<string, number[]>()
    all.forEach((l, i) => { for (const id of l.ids) if (id) lines.set(id, [...lines.get(id) ?? [], i + 1]) })
    return { code: `${all.map(l => l.text).join('\n')}\n`, lines, owner: all.map(l => l.owner || null) }
  }
}

export function generate(ws: Workspace, board: BoardType): Made {
  // What a variable holds can depend on other variables, so the types are worked out again until nothing changes. They only ever get wider.
  let types = new Map<string, Type>()
  for (let turn = 0; ; turn++) {
    const maker = new Maker(ws, board, types), made = maker.make(), found = maker.found
    if (turn > 40 || (found.size === types.size && [...found].every(([id, t]) => types.get(id) === t))) return made
    types = new Map([...found].map(([id, t]) => { const was = types.get(id); return [id, was ? join(was, t) : t] }))
  }
}
