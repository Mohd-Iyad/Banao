// Turns what gcc says into plain words for students, pointing at the line where the mistake really is.
import { type BoardType, isAvr, ROOM } from './boards.ts'
import { bracketProblem } from './brackets.ts'
import { checks, swap, type Found } from './checks.ts'
import { scan, type Name, type Scan, type Token } from './scan.ts'
import type { CodeProblem } from './types.ts'
import { closest, constantsOf, FUNCTIONS, functionsOf, HEADER_OF, HEADERS, headersOf, KEYWORDS, LIBRARIES_IN_WORDS, MEMBERS, RESERVED, TYPES, type Guess } from './words.ts'

/** A mistake, and the word it is about if there is one */
export type Seen = CodeProblem & { word?: string }
const SILENT = 'The compiler accepts this, but it does not do what it looks like.'
interface Message { line: number; col: number; text: string; raw: string; /** Line named in the note under it */ note?: number }

/** Errors in the student's code. Errors inside a board file count where the student used that word. */
export function parseLog(log: string): Message[] {
  const rows = log.split('\n'), out: Message[] = []; let last: Message | null = null, away: { text: string; raw: string } | null = null
  for (const row of rows) {
    const m = row.match(/^(\S.*?):(\d+):(\d+): (fatal error|error|note): (.*)$/); if (!m) continue
    const inSketch = m[1].endsWith('sketch.ino'), line = +m[2], col = +m[3] - 1, text = m[5], raw = `${m[4]}: ${text}`
    if (m[4] === 'note') {
      if (/in expansion of macro/.test(text) && inSketch) { if (away) { last = { line, col, ...away }; out.push(last); away = null } else if (last) last.note = line }
      else if (last && inSketch) last.note ??= line
    } else if (inSketch) { last = { line, col, text, raw }; out.push(last); away = null } else { away = { text, raw }; last = null }
  }
  return out
}

/** The first mistake is not in the sketch, but in a library that somebody added */
export function brokenLibrary(code: string, log: string): CodeProblem | null {
  const m = /^(\S.*?):\d+:\d+: (?:fatal )?error: (.*)$/m.exec(log), name = m && /(?:^|\/)lib\/([^/]+)\//.exec(m[1])?.[1]; if (!m || !name) return null
  const line = Math.max(1, code.split('\n').findIndex(t => /^\s*#\s*include\b/.test(t)) + 1), needs = /^(\S+): No such file or directory/.exec(m[2])?.[1], raw = `${name}: ${m[2]}`
  if (!needs && m[1].endsWith('.c.cpp')) return { line, title: `Banao cannot build the library ${name}.`, help: 'It may work well on a real board. Parts of it are written in C, and the compiler here only knows C++.', raw }
  return needs ? { line, title: `The library ${name} needs another library, with ${needs}.`, help: 'Get that one as a .zip file too, and add it in Extras, Add a library.', raw } : { line, title: `The library ${name} does not work on this board.`, help: 'Its own code does not fit here. Read on its page which boards it is for, or try another version of it.', raw }
}
export const missingLibrary = (code: string, library: string): CodeProblem => {
  const s = scan(code), nice = library.replace(/_/g, ' '), key = library.toLowerCase().replace(/[^a-z\d]/g, '')
  const line = s.tokens.find(t => t.k === '#' && t.v.toLowerCase().replace(/[^a-z\d]/g, '').includes(key))?.line ?? s.tokens.find(t => t.k === '#' && t.v.includes('include'))?.line ?? 1
  return { line, title: `Line ${line}: Banao does not have the ${nice} library.`, help: LIBRARIES_IN_WORDS, raw: `missing library: ${library}` }
}

export function tooBig(code: string, flashUsed: number, ramUsed: number, board: BoardType = 'uno'): CodeProblem | null {
  const s = scan(code), { flash, ram } = ROOM[board]; let line = 1, most = 0
  s.tokens.forEach((t, i) => { if (t.v === '[' && s.tokens[i + 1]?.k === 'n' && +s.tokens[i + 1].v > most) { most = +s.tokens[i + 1].v; line = t.line } })
  const list = most > 50 ? ` The list on line ${line} is the biggest.` : ''
  if (flashUsed > flash) return { line, title: 'The program is too big for the board.', help: `It takes ${flashUsed} bytes and the board has room for ${flash}.${list}`, raw: `text section exceeds available space in board: ${flashUsed} of ${flash} bytes` }
  if (ramUsed > ram) return { line, title: 'The program needs too much memory.', help: `Its lists and words take ${ramUsed} bytes and the board has ${ram}.${list} Make it smaller.`, raw: `data section exceeds available space in board: ${ramUsed} of ${ram} bytes` }
  return null
}

/** Mistakes gcc does not report. Look for these when the code compiled. */
export const silentMistakes = (code: string): CodeProblem[] => checks(scan(code)).map(p => ({ ...p, raw: SILENT }))

/** The mistakes that can be trusted from one compile. all.ts repairs them and looks again. */
export function look(code: string, log: string, board: BoardType = 'uno'): Seen[] {
  const s = scan(code), messages = parseLog(log), raw = (line: number) => (messages.find(m => m.line === line) ?? messages[0])?.raw ?? log.trim().split('\n').at(-1) ?? ''
  const done = (list: (Found & { word?: string })[]) => list.sort((a, b) => a.line - b.line).map(p => ({ ...p, raw: raw(p.line) }))
  const text = textProblem(s); if (text) return done([text])
  const seen = checks(s)
  const brackets = bracketProblem(s); if (brackets) return done([...seen.filter(p => p.line < brackets.line), brackets])
  const all: (Found & { word?: string })[] = [...seen], spoiled = new Set(seen.map(p => p.line)), words = new Set<string>(), later = new Set<number>()
  let nameless = false
  for (const m of messages) {
    if (all.some(p => p.line === m.line)) continue
    const e = new Explainer(s, m, board), known = e.explain()
    if (!known) { if (!all.length) all.push({ line: m.line, title: `Banao could not understand line ${m.line}.`, help: 'Look closely at this line and the one above it. Compare them with a line that works.' }); else { later.add(m.line); spoiled.add(m.line) } continue }
    // A mistake that may be an echo waits, and so does everything it can cause
    if (all.length && !known.alone) { later.add(known.line).add(m.line); spoiled.add(known.line); if (known.word) words.add(known.word); if (/needs a name/.test(known.title)) nameless = true; continue }
    if (later.has(m.line)) continue
    // Later messages are often only echoes of the first mistake
    if (all.length && (all.some(p => p.line === known.line) || (known.word && (nameless || words.has(known.word) || [...spoiled].some(l => new RegExp(`\\b${known.word}\\b`).test(s.lines[l - 1])))))) continue
    if (all.some(p => p.title === known.title)) continue
    if (/needs a name/.test(known.title)) nameless = true
    const { line, title, help, fix, word } = known; spoiled.add(line).add(m.line); if (word) words.add(word); all.push({ line, title, help, ...(fix && { fix }), ...(word && { word }) })
  }
  if (!all.length) all.push(...linkProblem(s, log))
  if (!all.length) all.push({ line: 1, title: 'Banao could not understand this code.', help: 'Undo your last change and try again.' })
  return done(all)
}

export const explain = (code: string, log: string, board: BoardType = 'uno'): CodeProblem[] => look(code, log, board).map(({ word: _, ...p }) => p)

/** Quotes, notes, # lines and pasted characters: gcc gets lost after these */
function textProblem(s: Scan): Found | null {
  if (s.openComment) return { line: s.openComment, title: `Line ${s.openComment} starts a note with /* but it has no closing */`, help: 'Everything after /* is a note until */' }
  for (const t of s.tokens) {
    const L = t.line, text = s.lines[L - 1]
    if (t.k === '?' && /[“”„‟‘’‚‛″′]/.test(t.v)) {
      const fixed = text.replace(/[“”„‟″]/g, '"').replace(/[‘’‚‛′]/g, "'"), ok = !scan(fixed).tokens.some(x => x.open || x.k === '?')
      return { line: L, title: `Line ${L} has curly quote marks.`, help: 'Code needs straight ones: "', ...(ok && { fix: { label: 'Use straight quotes', line: L, text: fixed } }) }
    }
    if (t.k === '?' && /[\s\u200b-\u200f\u2060\ufeff]/.test(t.v)) return { line: L, title: `Line ${L} has a hidden character in it.`, help: 'It came along when the code was copied.', fix: { label: 'Clean this line', line: L, text: text.replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[^\S\t]/g, ' ') } }
    if (t.k === '?' && /[–—−]/.test(t.v)) return { line: L, title: `Line ${L} has a long dash instead of a minus.`, help: 'Code needs the short one: -', fix: swap(s, t, '-', 'Use -') }
    if (t.k === '?') return { line: L, title: `Line ${L} has a ${t.v} that does not belong there.`, help: 'Check that line for an extra character.' }
    if (t.open) {
      const q = t.v[0], tail = t.v.match(/\);\s*$/), sure = q === '"' && !!tail && !t.v.includes('(') && !/["“”]/.test(text.slice(t.col + 1))
      return { line: L, title: `Line ${L} has words with no closing ${q}`, help: `Put a ${q} at the start and at the end of the words.`, ...(sure && { fix: { label: `Add ${q}`, line: L, text: text.slice(0, t.col + tail!.index!) + q + text.slice(t.col + tail!.index!) } }) }
    }
    if (t.k === '#') { const p = hashProblem(t); if (p) return p }
  }
  return null
}

/** Files of the C language itself. They are not typing mistakes. */
const OF_C = /^(assert|ctype|errno|float|inttypes|limits|locale|math|setjmp|signal|stdarg|stdbool|stddef|stdint|stdio|stdlib|string|sys\/\w+|time|TZ|wchar)\.h$/
function hashProblem(t: Token): Found | null {
  const L = t.line, word = t.v.match(/^#\s*(\w*)/)![1], rest = t.v.replace(/^#\s*\w*\s*/, '')
  const line = (text: string, label: string) => ({ label, line: L, text })
  if (!['include', 'define', 'if', 'ifdef', 'ifndef', 'else', 'elif', 'endif', 'undef', 'pragma', 'error', 'warning', 'line', ''].includes(word)) {
    const g = closest(word, ['include', 'define'])
    return { line: L, title: `Line ${L}: # does not go with the word ${word}.`, help: g ? `Did you mean #${g.word}?` : 'Only words such as #include and #define start with #. To switch a line off, put // in front.', ...(g?.sure && { fix: line(`#${g.word} ${rest}`, `Change to #${g.word}`) }) }
  }
  if (word === 'include' && !/^(<[^<>]+>|"[^"]+")/.test(rest)) {
    const name = rest.match(/[\w.]+/)?.[0] ?? '', known = HEADERS.find(h => h === name || h === `${name}.h`)
    return { line: L, title: `Line ${L}: the library name needs < and > around it.`, help: `For example: #include <${known ?? 'Servo.h'}>`, ...(known && { fix: line(`#include <${known}>`, 'Add < >') }) }
  }
  if (word === 'include') {
    const name = rest.match(/^[<"]\s*([^>"]*?)\s*[>"]/)![1], g = HEADERS.includes(name) || OF_C.test(name) ? null : closest(name, HEADERS)
    if (g) return { line: L, title: `Line ${L}: there is no library called ${name}.`, help: `Did you mean ${g.word}?${g.sure ? ' Capital letters matter.' : ''}`, ...(g.sure && { fix: line(`#include <${g.word}>`, `Change to ${g.word}`) }) }
  }
  return null
}

/** setup or loop is not there, or a part is used but never made */
function linkProblem(s: Scan, log: string): Found[] {
  const fns = s.names.filter(n => n.fn)
  for (const f of ['setup', 'loop']) if (log.includes(`undefined reference to \`${f}'`)) {
    const other = f === 'setup' ? 'loop' : 'setup', g = closest(f, fns.map(n => n.name).filter(n => n !== other)), n = g && fns.find(x => x.name === g.word)
    if (!n) return [{ line: 1, title: `The code needs a part called ${f}.`, help: `Add void ${f}() { } to the code.` }]
    return [{ line: n.line, title: `The code needs a part called ${f}.`, help: `Did you mean ${f} on line ${n.line}? It is written ${n.name}.`, ...(g!.sure && { fix: swap(s, s.tokens[n.from], f, `Change to ${f}`) }) }]
  }
  const name = log.match(/undefined reference to `(\w+)/)?.[1], at = s.tokens.find((t, i) => t.v === name && s.depth[i] > 0) ?? s.tokens.find(t => t.v === name)
  if (at && /^esp_camera_/.test(name ?? '')) return [{ line: at.line, title: `Line ${at.line}: this board has no camera.`, help: 'A camera needs another board, the ESP32-CAM. Banao does not have that one yet, so try this code on a real board.' }]
  return name && at ? [{ line: at.line, title: `Line ${at.line} uses ${name}, but ${name} is never made.`, help: `Add a part for it, such as void ${name}() { }` }] : []
}

type Known = Found & { /** True even when other mistakes came first */ alone?: boolean; /** The word it is about */ word?: string }

/** Words of the ESP boards that the Uno does not have */
const notOnUno = (name: string): [string, string] | null => /^(ledc\w+|dacWrite|analogReadMilliVolts|touchRead|IRAM_ATTR|INPUT_PULLDOWN|WiFi|WL_CONNECTED|HTTPClient|PubSubClient|(ESP8266)?WebServer|ESP)$/.test(name) ? ['only works on an ESP board.', name.startsWith('ledc') ? 'On this board, use analogWrite(pin, value);' : 'This board does not have it.']
  : /^D\d$/.test(name) ? ['is a pin name of the ESP8266 board.', `On this board, write only the number: ${name.slice(1)}`] : null

/** What goes between the brackets when one of these is made */
const MADE_WITH: Record<string, string> = {
  DHT: 'It needs a pin and the kind of sensor: DHT dht(2, DHT11);', Servo: 'It needs no brackets: Servo arm;',
  LiquidCrystal_I2C: 'It needs an address, how many letters fit on a line, and how many lines: LiquidCrystal_I2C lcd(0x27, 16, 2);',
  LiquidCrystal: 'It needs six pins, for RS, E, D4, D5, D6 and D7: LiquidCrystal lcd(12, 11, 5, 4, 3, 2);',
  Adafruit_SSD1306: 'It needs a width, a height, &Wire and -1: Adafruit_SSD1306 display(128, 64, &Wire, -1);',
  Keypad: 'It needs the signs, the pins of the rows and of the columns, and how many: Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);',
  Stepper: 'It needs the steps of one turn and four pins: Stepper motor(2048, 8, 10, 9, 11);',
  SoftwareSerial: 'It needs the pin that listens and the pin that talks: SoftwareSerial phone(10, 11);',
  Adafruit_NeoPixel: 'It needs how many lights, a pin and their kind: Adafruit_NeoPixel strip(8, 6, NEO_GRB + NEO_KHZ800);',
  LedControl: 'It needs the pins of DIN, CLK and CS, and how many displays: LedControl dots = LedControl(12, 11, 10, 1);',
  RTC_DS3231: 'It needs no brackets: RTC_DS3231 rtc;', RTC_DS1307: 'It needs no brackets: RTC_DS1307 rtc;', Adafruit_MPU6050: 'It needs no brackets: Adafruit_MPU6050 sensor;', MPU6050: 'It needs no brackets: MPU6050 sensor;',
  DateTime: 'It needs a year, month, day, hour, minute and second: DateTime(2026, 1, 31, 10, 30, 0)',
  TM1637Display: 'It needs the pins of CLK and DIO: TM1637Display display(2, 3);', MFRC522: 'It needs the pins of SDA and RST: MFRC522 reader(10, 9);',
  OneWire: 'It needs a pin: OneWire wire(4);', DallasTemperature: 'It needs the wire with a & in front: DallasTemperature sensors(&wire);', Adafruit_BME280: 'It needs no brackets: Adafruit_BME280 air;', Adafruit_BMP280: 'It needs no brackets: Adafruit_BMP280 air;',
  HX711: 'It needs no brackets: HX711 scale; and the pins go in scale.begin(3, 2);', BH1750: 'It needs no brackets: BH1750 meter;', Adafruit_INA219: 'It needs no brackets: Adafruit_INA219 meter;', TinyGPSPlus: 'It needs no brackets: TinyGPSPlus gps;',
  Adafruit_PWMServoDriver: 'It needs no brackets: Adafruit_PWMServoDriver servos;', Adafruit_ADS1115: 'It needs no brackets: Adafruit_ADS1115 meter;', Adafruit_PCD8544: 'It needs the pins of CLK, DIN, DC, CE and RST: Adafruit_PCD8544 screen(7, 6, 5, 4, 3);',
  Encoder: 'It needs the pins of DT and CLK: Encoder knob(3, 2);',
  AccelStepper: 'It needs the kind and four pins: AccelStepper motor(AccelStepper::FULL4WIRE, 8, 10, 9, 11);',
  IRrecv: 'It needs the pin of the receiver: IRrecv receiver(11);',
}

class Explainer {
  at: number; t: Token; prev: Token | undefined; s: Scan; m: Message
  private fns; private libs; private fixed; readonly board: BoardType
  constructor(s: Scan, m: Message, board: BoardType) {
    this.board = board; this.s = s; this.m = m; this.fns = functionsOf(board); this.libs = headersOf(board); this.fixed = constantsOf(board)
    // gcc counts bytes, we count letters
    const col = new TextDecoder().decode(new TextEncoder().encode(s.lines[m.line - 1] ?? '').slice(0, m.col)).length
    let i = s.tokens.findIndex(t => t.line > m.line || (t.line === m.line && t.end > col)); if (i < 0) i = s.tokens.length
    this.at = i; this.t = s.tokens[i] ?? { k: 'p', v: '', line: m.line, col, end: col }; this.prev = s.tokens[i - 1]
  }
  explain(): Known | null {
    const { m, t, prev, s } = this, x = m.text, L = m.line; let r: RegExpMatchArray | null
    const macro = this.macro(); if (macro) return macro
    if (r = x.match(/^(\S+): No such file or directory/)) return isAvr(this.board) && /^((ESP8266)?(WiFi|WebServer|HTTPClient)|PubSubClient|WiFiClient(Secure)?)\.h$/.test(r[1]) ? { line: L, title: `Line ${L}: this board has no Wi-Fi.`, help: 'Use an ESP32 or an ESP8266 board for a project with Wi-Fi.' }
      : isAvr(this.board) && r[1] === 'ESP32Servo.h' ? { line: L, title: `Line ${L}: ESP32Servo.h is for the ESP32.`, help: 'On this board, use Servo.h.', fix: { label: 'Change it to Servo.h', line: L, text: '#include <Servo.h>' } } : { line: L, title: `Line ${L}: Banao does not have a library called ${r[1]}.`, help: `${LIBRARIES_IN_WORDS} Check the spelling.` }
    if (r = x.match(/^size of array '(\w+)' is too large/)) return { line: L, title: `Line ${L}: the list ${r[1]} is too big.`, help: `All lists and words together must fit in ${ROOM[this.board].ram} bytes on this board, and one list in 32767.`, word: r[1] }
    const cased = this.keywordCase(); if (cased) return cased
    if (r = x.match(/^'([^']+)' was not declared/)) return this.unknown(r[1])
    if (r = x.match(/^'([^']+)' does not name a type/)) return this.notType(r[1])
    if (r = x.match(/^'(?:class |struct |const )*([\w ]+)' has no member named '(\w+)'/)) return this.noMember(r[1], r[2])
    if (r = x.match(/^request for member '(\w+)' in '([^']+)'/)) return { line: L, title: `Line ${L}: .${r[1]} cannot go after ${s.tokens[this.at - 2]?.v ?? r[2]}.`, help: 'Only things such as Serial or a Servo can have a dot and a word after them.', alone: true }
    if (r = x.match(/^(redefinition of|redeclaration of|conflicting declaration) '(.+)'/)) return this.twice(r[2])
    if (r = x.match(/^too (few|many) arguments to function '(.+)'/)) return this.things(r[2], r[1] === 'few')
    if (r = x.match(/^no matching function for call to '(.+)'/)) return this.things(r[1], null)
    if (/^void value not ignored/.test(x)) { const call = this.before(i => s.tokens[i].k === 'w' && s.tokens[i + 1]?.v === '('), n = call?.v ?? 'this'; return { line: L, title: `Line ${L}: ${n} does not give an answer back.`, help: `${n} only does something, so it cannot go after = or inside other brackets.`, alone: true } }
    if (r = x.match(/^(?:assignment|increment|decrement) of read-only variable '(\w+)'/)) return { line: L, title: `Line ${L}: ${r[1]} is const, so it cannot change.`, help: 'const means it always stays the same.', alone: true }
    if (/^lvalue required/.test(x)) return { line: L, title: `Line ${L}: only a named box can go before =`, help: 'To compare two things, use ==' }
    if (/function-definition is not allowed here/.test(x)) return this.inside()
    if (/^'else' without a previous 'if'/.test(x)) return { line: L, title: `Line ${L}: else needs an if just before it.`, help: 'Put else right after the } of the if.' }
    if (r = x.match(/^(break|continue) statement not within/)) return { line: L, title: `Line ${L}: ${r[1]} only works inside a for or a while.`, help: `Take ${r[1]} away, or move it inside the { } of a loop.`, alone: true }
    if (/^expression cannot be used as a function/.test(x)) return { line: L, title: `Line ${L} has a number right before a (`, help: 'To multiply, write * between them, such as 2 * (count + 1)', alone: true }
    if (r = x.match(/^'?(\w+).* cannot be used as a function/)) return { line: L, title: `Line ${L}: ${r[1]} is a box, so ( ) cannot go after it.`, help: 'To multiply, write *', alone: true }
    if (/^invalid types '.*' for array subscript/.test(x)) return { line: L, title: `Line ${L} uses [ ] on something that is not a list.`, help: 'Only a list, such as int notes[3], can have [ ] after it.', alone: true }
    if (/^(cannot convert|invalid conversion|conversion from|no match for|invalid operands|invalid initializer|incompatible types)/.test(x)) return { line: L, title: `Line ${L} mixes two kinds of value that do not fit together.`, help: 'Numbers, words in " " and lists are different kinds of value.', alone: true }
    if (/^stray/.test(x)) return { line: L, title: `Line ${L} has a character that does not belong there.`, help: 'Check that line for an extra character.' }
    if (r = x.match(/^expected (?:'[(;,)]'|primary-expression|unqualified-id).* before '?(\S+?)'? ?(?:token)?$/) ?? x.match(/^expected (?:initializer|constructor).* before/)) return this.expected()
    if (/^invalid type argument of unary/.test(x)) return { line: L, title: `Line ${L} is not finished.`, help: `Something is missing before ${t.v}` }
    if (/^(expected|decomposition declaration)/.test(x) && prev && t) return this.expected()
    return null
  }

  /** The nearest token before this one that fits */
  before(fits: (i: number) => boolean) { for (let i = this.at - 1; i >= 0 && this.at - i < 12; i--) if (fits(i)) return this.s.tokens[i]; return fits(this.at) ? this.t : undefined }

  /** #define LED 9; breaks every line that uses LED */
  macro(): Known | null {
    const lines = [this.m.line], used = this.m.note; if (used) lines.push(used)
    for (const d of this.s.tokens) {
      if (d.k !== '#') continue; const r = d.v.match(/^#\s*define\s+(\w+)\s*(=?)\s*(.*?)(;?)$/); if (!r || !(r[2] || r[4])) continue
      if (!lines.includes(d.line) && !lines.some(l => new RegExp(`\\b${r[1]}\\b`).test(this.s.lines[l - 1] ?? ''))) continue
      const mark = r[4] || '=', fix = { label: `Take away the ${mark}`, line: d.line, text: `#define ${r[1]} ${r[3]}` }
      return { line: d.line, title: `Line ${d.line}: take away the ${mark}`, help: `A #define line has only a name and a value: #define ${r[1]} ${r[3]}`, fix }
    }
    return null
  }

  /** For, If, While: gcc reports something further along the line */
  keywordCase(): Known | null {
    const { s, m } = this
    for (const t of s.tokens) if (t.line === m.line && t.k === 'w' && !KEYWORDS.includes(t.v) && KEYWORDS.includes(t.v.toLowerCase()) && !this.made(t.v)) return this.word(t, t.v, { word: t.v.toLowerCase(), sure: true })
    return null
  }
  made(name: string): Name | undefined { return this.s.names.find(n => n.name === name && n.line !== this.m.line) ?? this.s.names.find(n => n.name === name && n.type in FUNCTIONS) }
  visible() { return this.s.names.filter(n => n.from < this.at && this.at <= n.to || n.fn).map(n => n.name) }

  word(t: Token, name: string, g: Guess | null, other = 'Check the spelling.'): Known {
    const L = t.line, capitals = g && g.word.toLowerCase() === name.toLowerCase()
    return { line: L, title: `Line ${L}: the board does not know the word ${name}.`, help: g ? `Did you mean ${g.word}?${capitals ? ' Capital letters matter.' : ''}` : other, alone: true, word: name, ...(g?.sure && t.v === name && { fix: swap(this.s, t, g.word, `Change to ${g.word}`) }) }
  }

  library(name: string): Known | null {
    const other = this.board === 'esp32' && name === 'ESP8266WebServer' ? 'WebServer' : this.board === 'esp8266' && name === 'WebServer' ? 'ESP8266WebServer' : ''
    if (other) return { line: this.m.line, title: `Line ${this.m.line}: this board has another name for ${name}.`, help: `Here it is called ${other}.`, alone: true, word: name, ...(this.t.v === name && { fix: swap(this.s, this.t, other, `Change to ${other}`) }) }
    const header = this.libs[name]; if (!header || this.s.tokens.some(t => t.k === '#' && t.v.includes(header))) return null
    const L = this.m.line, lib = header.replace('.h', '')
    return { line: L, title: `Line ${L} needs the ${lib} library.`, help: `Add #include <${header}> at the very top of the code.`, alone: true, word: name, fix: { label: `Add the ${lib} library`, line: 1, text: `#include <${header}>\n${this.s.lines[0]}` } }
  }

  unknown(name: string): Known {
    const { s, t, prev, at } = this, L = this.m.line, lib = this.library(name); if (lib) return lib
    const call = s.tokens[at + 1]?.v === '(' && t.v === name
    if (prev?.v === ',' && s.tokens[at - 2] && t.v === name) {
      const owner = s.tokens[at - 2].v, kind = owner === 'Serial' ? 'Serial' : s.names.find(n => n.name === owner)?.type
      if (kind && name in (MEMBERS[kind] ?? {})) return { line: L, title: `Line ${L} has a , where a . should be.`, help: `It is written ${owner}.${name}`, fix: swap(s, prev, '.', 'Change to .') }
    }
    for (const [owner, kind] of [['Serial', 'Serial'], ...s.names.map(n => [n.name, n.type])]) {
      const rest = name.slice(owner.length)
      if (name.startsWith(owner) && rest in (MEMBERS[kind] ?? {})) return this.word(t, name, { word: `${owner}.${rest}`, sure: true })
    }
    const made = s.names.filter(n => n.name === name)
    if (made.length && t.v === name) {
      const n = made[0]
      return n.from > at && n.global
        ? { line: L, title: `Line ${L} uses ${name} before it is made.`, help: `${name} is made on line ${n.line}. Move that line up, above line ${L}.`, alone: true, word: name }
        : { line: L, title: `Line ${L}: ${name} cannot be used here.`, help: `It was made on line ${n.line}, so it only works inside the { } around that line. Make it at the top, above setup, to use it everywhere.`, alone: true, word: name }
    }
    const other = isAvr(this.board) && notOnUno(name); if (other) return { line: L, title: `Line ${L}: ${name} ${other[0]}`, help: other[1], alone: true, word: name }
    const boardWords = call ? [...Object.keys(this.fns), ...KEYWORDS, ...TYPES] : [...this.fixed, 'Serial', ...TYPES, ...KEYWORDS, ...Object.keys(this.fns)]
    const g = closest(name, [...this.visible(), ...boardWords, ...Object.keys(this.libs)])
    return this.word(t, name, g, call ? `Check the spelling. If it is your own part, the code also needs void ${name}() { }` : s.tokens[at + 1]?.v === '.' ? `Check the spelling. Or make it first, for example: Servo ${name};` : `Check the spelling. If it is words to show, put them in "quotes". If it is your own name for a number, make it first: int ${name} = 0;`)
  }

  /** Code between the parts, or a wrong word where a line starts */
  notType(name: string): Known {
    const { s, t, at } = this, L = this.m.line, next = s.tokens[at + 1], lib = this.library(name); if (lib) return lib
    if (name === 'include' || name === 'define') return { line: L, title: `Line ${L} needs a # in front of ${name}.`, help: `It is written #${name}`, fix: swap(s, t, `#${name}`, 'Add #') }
    if (next?.k === 'w') return this.word(t, name, closest(name, [...TYPES, ...Object.keys(this.libs)]))
    const known = s.names.some(n => n.name === name && n.line !== L) || name === 'Serial' || name in this.fns
    if (!known && next?.v === '=') return { line: L, title: `Line ${L}: ${name} needs a word like int in front of it.`, help: `For example: int ${name} = 0;`, word: name }
    return this.outside()
  }
  outside(): Known { const L = this.m.line; return { line: L, title: `Line ${L} is outside setup and loop.`, help: 'Instructions go between the { and } of setup or loop.' } }

  noMember(kind: string, name: string): Known {
    const { s, at, t } = this, L = this.m.line, owner = s.tokens[at - 2]?.v ?? kind, list = Object.keys(MEMBERS[kind === 'HardwareSerial' ? 'Serial' : kind] ?? {})
    const said = this.m.text.match(/did you mean '(\w+)'/)?.[1], g = closest(name, said ? [...list, said] : list), capitals = g?.word.toLowerCase() === name.toLowerCase()
    const l = g?.sure && !capitals ? ' It has a small L, not a capital i.' : ''
    return { line: L, title: `Line ${L}: ${owner} does not have ${name}.`, help: g ? `Did you mean ${g.word}?${capitals ? ' Capital letters matter.' : l}` : 'Check the spelling.', alone: true, ...(g?.sure && t.v === name && { fix: swap(s, t, g.word, `Change to ${g.word}`) }) }
  }

  twice(what: string): Known {
    const L = this.m.line, name = what.replace(/\(.*$/, '').match(/(\w+)(\s*\[.*)?$/)?.[1] ?? what, fn = what.includes('('), first = this.m.note
    const where = first ? `There is already one on line ${first}.` : 'There is already one.'
    if (fn) return { line: L, title: `Line ${L} makes a second part called ${name}.`, help: `${where} Keep only one${name === 'setup' || name === 'loop' ? ' and put all its instructions together' : ', or give this one another name'}.`, alone: true }
    return { line: L, title: `Line ${L} makes a second box called ${name}.`, help: `${where} To change what is in it, write ${name} = without the word before it.`, alone: true }
  }

  /** Wrong number of things in the brackets. few = null when gcc does not say. */
  things(what: string, few: boolean | null): Known {
    const { s } = this, L = this.m.line, head = what.replace(/\(.*$/, ''), name = (head.match(/(\w+)$/)?.[1] ?? head).replace('analogScaled', 'analogRead'), kind = head.match(/(\w+)::\w+$/)?.[1]
    const own = s.names.find(n => n.fn && n.name === name)
    if (own) {
      const inside = what.slice(what.indexOf('(') + 1, -1), n = inside ? inside.split(',').length : 0
      return { line: L, title: `Line ${L}: ${name} needs ${n === 0 ? 'nothing' : n === 1 ? '1 thing' : `${n} things`} in its brackets.`, help: `${few ? 'Something is missing.' : 'There is too much in there.'} See line ${own.line}, where ${name} is made.`, alone: true }
    }
    const made = kind && name === kind, f = made ? undefined : kind ? MEMBERS[kind === 'HardwareSerial' ? 'Serial' : kind]?.[name] : this.fns[name]
    if (made) return { line: L, title: `Line ${L}: what is in the brackets does not suit a ${name}.`, help: MADE_WITH[name] ?? 'Compare it with an example of this library.', alone: true }
    if (!f) return { line: L, title: `Line ${L}: ${name} has the wrong things in its brackets.`, help: few === null ? 'Check what goes between ( and )' : few ? 'Something is missing.' : 'There is too much in there.', alone: true }
    return { line: L, title: `Line ${L}: ${name} needs ${f[2]} in its brackets.`, help: few === null ? 'What is in there does not fit.' : few ? 'Something is missing.' : 'There is too much in there.', alone: true }
  }

  inside(): Known {
    const { s, at } = this, L = this.m.line, name = this.before(i => s.tokens[i].k === 'w' && s.tokens[i + 1]?.v === '(')?.v ?? 'this part'
    const outer = s.names.filter(n => n.fn && n.from < at && at <= n.to && n.name !== name)[0]?.name ?? 'the other part'
    return { line: L, title: `Line ${L} makes the part ${name} inside another part.`, help: `Move ${name} below the last } of ${outer}.` }
  }

  /** "expected ... before ...": what is missing depends on the words around it */
  expected(): Known | null {
    const { s, t, prev, at, m } = this, L = m.line, x = m.text, next = s.tokens[at + 1]; if (!prev) return s.depth[at] === 0 && t.k === 'w' && KEYWORDS.includes(t.v) ? this.outside() : null
    const top = s.depth[at] === 0, row = s.tokens.filter(k => k.line === L), P = prev.line, two = s.tokens[at - 2]
    const semi = /';'|^expected initializer/.test(x), typed = !!two && (TYPES.includes(two.v) || two.v in this.libs)
    // A row that starts with one /
    if (row[0]?.v === '/' && row[0].k === 'p') return { line: L, title: `Line ${L} starts with only one /`, help: 'A note to yourself starts with two: //', fix: swap(s, row[0], '//', 'Change to //') }
    // void setup() with no {
    if (prev.v === ')' && P < t.line && s.depth[at - 1] === 0) {
      const open = s.pair.get(at - 1)
      if (open !== undefined && s.tokens[open - 1]?.k === 'w' && TYPES.includes(s.tokens[open - 2]?.v)) return { line: P, title: `Line ${P} needs a { at the end.`, help: `The { } hold everything that ${s.tokens[open - 1].v} does.` }
    }
    if (/before '(\+|-|\*|\/|=|<|>|%)/.test(x) === false && t.v === ':' || next?.v === ':' && t.v === ')' && row.at(-1) === next) {
      const colon = t.v === ':' ? t : next, head = row.find(k => /^(if|else|for|while|switch)$/.test(k.v)) ?? (top ? row[0] : undefined), last = row.at(-1) === colon
      if (head && last) return { line: L, title: `Line ${L} has a : where a { should be.`, help: `The { } hold everything that ${head.v === row[0].v && top ? 'this part' : head.v} does.` }
      if (last && semi) return { line: L, title: `Line ${L} has a : where a ; should be.`, help: 'Every instruction ends with ;', fix: swap(s, colon, ';', 'Change to ;') }
    }
    if (/^expected '\('/.test(x) && /^(if|while|for|switch)$/.test(prev.v)) {
      const brace = row.at(-1)!, sure = prev.v !== 'for' && brace.v === '{' && !row.some(k => k.v === '(') && brace !== t
      const text = s.lines[L - 1], last = row.at(-2)!
      return { line: L, title: prev.v === 'for' ? `Line ${L}: for needs ( ) after it.` : `Line ${L}: ${prev.v} needs its question in ( )`, help: prev.v === 'for' ? 'For example: for (int i = 0; i < 3; i++)' : `For example: ${prev.v} (value > 100)`, ...(sure && { fix: { label: 'Add ( )', line: L, text: `${text.slice(0, t.col)}(${text.slice(t.col, last.end)})${text.slice(last.end)}` } }) }
    }
    if (typed && P === L && prev.k === 'w' && semi) {
      if (t.k === 'w') return { line: L, title: `Line ${L} has a space in a name.`, help: `A name is one word, such as ${prev.v}${t.v[0].toUpperCase()}${t.v.slice(1)}`, word: prev.v }
      if (t.k === 'n' || t.k === 's') return { line: L, title: `Line ${L} needs an = between ${prev.v} and ${t.v}.`, help: `For example: ${two.v} ${prev.v} = ${t.v};`, fix: { label: 'Add =', line: L, text: `${s.lines[L - 1].slice(0, prev.end)} = ${s.lines[L - 1].slice(t.col)}` } }
    }
    if (prev.v === '.' && t.k !== 'w' && two) return { line: L, title: `Line ${L} needs a word after the dot.`, help: `For example: ${two.v}.${Object.keys(MEMBERS[two.v] ?? MEMBERS[s.names.find(n => n.name === two.v)?.type ?? ''] ?? { begin: 0 })[0]}( )` }
    if (top && t.v === ')' && prev.v === '(' && two && TYPES.includes(two.v)) return { line: L, title: `Line ${L} needs a name before the (`, help: 'A part has a name, such as void setup() {' }
    if (/^expected ';'/.test(x) && t.v === '{' && prev.v === ')' && P === L) { const o = s.pair.get(at - 1); if (o !== undefined && /^([;{}]|)$/.test(s.tokens[o - 1]?.v ?? '')) return { line: L, title: `Line ${L} needs a word before the (`, help: 'For example: if (value > 100) {' } }
    if (/^expected '\}' before/.test(x) && t.k !== 'p' && P === L) return { line: L, title: `Line ${L} needs a comma between the things in its list.`, help: 'For example: {262, 330, 392}' }
    if (TYPES.includes(prev.v) && P === L && prev.v !== 'const') {
      if (t.k === 'n') return { line: L, title: `Line ${L} has a name that starts with a number.`, help: 'A name starts with a letter, such as count2', word: t.v.replace(/^\d+/, '') }
      if (RESERVED.includes(t.v) || this.fixed.includes(t.v)) return { line: L, title: `Line ${L}: ${t.v} already means something, so it cannot be a name.`, help: 'Choose another name.', word: t.v }
      if (t.k === 'p' && t.v !== '(') return { line: L, title: `Line ${L} needs a name after ${prev.v}.`, help: `For example: ${prev.v} value = 5;` }
    }
    if (semi && P < t.line && t.v !== '{') {
      const sure = prev.k !== 'p' || /^(\)|\]|\+\+|--)$/.test(prev.v) || (prev.v === '}' && /',' or ';'/.test(x)), text = s.lines[P - 1]
      if (sure) return { line: P, title: `Line ${P} is missing a semicolon at the end.`, help: 'Every instruction ends with ; so the board knows where it stops.', alone: true, fix: { label: 'Add ;', line: P, text: `${text.slice(0, prev.end)};${text.slice(prev.end)}` } }
    }
    if (/unqualified-id before '\{'/.test(x) && top) return { line: L, title: `Line ${L} has a { with no name before it.`, help: 'A part starts with its name, such as void setup() {' }
    if (top && (prev.v === '}' || prev.v === ';' || prev.k === '#' || /constructor/.test(x))) return this.outside()
    if (/^expected '\)'/.test(x) || (/^expected '[;]'/.test(x) && this.inCall())) {
      const head = row.find(k => /^(if|while)$/.test(k.v)), a = t.k === 'p' ? s.tokens[at - 1] : prev
      if (head && t.k !== 'p') return { line: L, title: `Line ${L} is not finished.`, help: `Something is missing between ${a.v} and ${t.v}. Two questions need && (and) or || (or) between them.` }
      if (t.k !== 'p') return { line: L, title: `Line ${L} needs a comma between the things in the brackets.`, help: 'For example: analogWrite(LED, 100);' }
    }
    if (semi && P === t.line && t.k !== 'p') {
      if (prev.v === ')' && t.k === 'w') return { line: L, title: `Line ${L} is missing a ; between its two instructions.`, help: 'Every instruction ends with ;', fix: { label: 'Add ;', line: L, text: `${s.lines[L - 1].slice(0, prev.end)};${s.lines[L - 1].slice(prev.end)}` } }
      return { line: L, title: `Line ${L} is not finished.`, help: `Something is missing between ${prev.v} and ${t.v}` }
    }
    if (semi && P === t.line && t.v === '}') return { line: L, title: `Line ${L} is missing a semicolon before the }`, help: 'Every instruction ends with ;', alone: true, fix: { label: 'Add ;', line: L, text: `${s.lines[L - 1].slice(0, prev.end)};${s.lines[L - 1].slice(prev.end)}` } }
    if (/primary-expression/.test(x)) { const at = P < L && !(prev.k === 'p' && /^[;{}]$/.test(prev.v)) ? P : L; return { line: at, title: `Line ${at} is not finished.`, help: t.v ? `Something is missing before ${t.v}` : 'The code stops too early.' } }
    return null
  }
  /** Inside the ( ) of an instruction? */
  inCall() { for (let i = this.at - 1; i >= 0 && this.s.tokens[i].line === this.m.line; i--) { const c = this.s.pair.get(i); if (this.s.tokens[i].v === '(' && c !== undefined && c >= this.at) return true } return false }
}
