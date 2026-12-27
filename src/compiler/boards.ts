// What the compiler needs to know about each board
export type EspBoard = 'esp32' | 'esp8266' | 'esp32s3' | 'esp32c3'
/** Boards with the chip family of the Uno. They run real AVR programs. */
export type AvrBoard = 'uno' | 'nano' | 'mega'
export type BoardType = AvrBoard | EspBoard
export const ESP_NAME: Record<EspBoard, string> = { esp32: 'ESP32', esp8266: 'ESP8266', esp32s3: 'ESP32-S3', esp32c3: 'ESP32-C3' }
export const isEsp = (b: string): b is EspBoard => Object.hasOwn(ESP_NAME, b)
/** The ESP32 and its younger family. They share their words and libraries, and name pins by number. */
export const is32 = (b: string): b is Exclude<EspBoard, 'esp8266'> => isEsp(b) && b !== 'esp8266'
export const isAvr = (b: string): b is AvrBoard => b === 'uno' || b === 'nano' || b === 'mega'
/** Room for the program and for its lists and words, in bytes. The ESP numbers are those of Banao's stand-in chip; real ones have more. */
export const ROOM: Record<BoardType, { flash: number; ram: number }> = { uno: { flash: 32256, ram: 2048 }, nano: { flash: 30720, ram: 2048 }, mega: { flash: 253952, ram: 8192 }, esp32: { flash: 0x1ff00, ram: 48_000 }, esp8266: { flash: 0x1ff00, ram: 40_000 }, esp32s3: { flash: 0x1ff00, ram: 48_000 }, esp32c3: { flash: 0x1ff00, ram: 48_000 } }

export interface Prepared { code: string; /** Column in the student's line for a column in the changed line */ column(line: number, col: number): number }

const NUMBERS = ['int', 'long', 'short', 'char', 'float', 'double', 'bool', 'boolean', 'byte', 'word', 'unsigned', 'signed', 'const', 'volatile', 'void', 'size_t', 'auto', 'struct', 'class', 'enum', 'typename']
/** Words after which + - * << do not have a value on their left side */
const NOT_VALUES = [...NUMBERS, 'return', 'case', 'else', 'do', 'new', 'delete', 'operator', 'sizeof', 'throw', 'goto', 'static', 'extern', 'using', 'typedef']
const ASKS = ['if', 'while', 'for', 'switch']

/**
 * On an ESP an int has 32 bits, on the stand-in chip 16. So each int becomes a long, and each whole number a long number.
 * Lines stay where they are; columns are worked out backwards for error messages.
 * With `sums`, + - * << between two names also count in 32 bits when both are small, like a byte: `a * b` becomes `a *bzWide* b`.
 */
export function widen(code: string, sums = false): Prepared {
  const types = new Set([...code.matchAll(/\b(?:struct|class|enum|union|typename|typedef[^;{]*?|using)\s+(\w+)\s*(?=[{:;=,>])/g)].map(m => m[1])), asked = [...code.matchAll(/^\s*#\s*(?:if|elif)\b.*$/gm)].map(m => m[0]).join(' ')
  const isType = (w: string) => NUMBERS.includes(w) || types.has(w) || /_t$/.test(w)
  /** `value`: something that can be counted with stands just before. `keep`: in a #define that an #if uses. `open`: where each ( began, and the word before it. */
  let value = false, keep = false; const open: { at: number; word: string }[] = [], before = () => out.slice(-40)
  const moves: { line: number; at: number; by: number }[] = []; let out = '', line = 1, start = 0, i = 0, lastWord = ''
  const put = (text: string) => { out += text; const n = text.lastIndexOf('\n'); if (n >= 0) { line += text.split('\n').length - 1; start = out.length - (text.length - n - 1) } }
  const swap = (old: string, now: string) => { out += now; if (now.length !== old.length) moves.push({ line, at: out.length - start, by: now.length - old.length }) }
  while (i < code.length) {
    const rest = code.slice(i)
    const quiet = /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|[ \t]*\r?\n|[ \t]+)/.exec(rest)
    if (quiet) { if (/^["']/.test(quiet[0])) value = quiet[0][0] === "'"; if (quiet[0].endsWith('\n')) keep = false; put(quiet[0]); i += quiet[0].length; continue }
    if (rest[0] === '#' && /^#\s*(?:include|if|elif|ifdef|ifndef|else|endif|error|pragma|undef)\b/.test(rest)) { const t = /^[^\n]*/.exec(rest)![0]; put(t); i += t.length; continue }
    const word = /^[A-Za-z_]\w*/.exec(rest)?.[0]
    const define = /^#\s*define\s+(\w+)/.exec(rest); if (define) { keep = new RegExp(`\\b${define[1]}\\b`).test(asked); put(define[0]); i += define[0].length; value = false; continue }
    if (word) {
      // Foo * a; makes a pointer
      const makes = /^\w+\s*\*+\s*\w+\s*[=;,)[]/.test(rest) && /(?:^|[;{}]|\b(?:const|static|volatile))\s*$/.test(before())
      value = !NOT_VALUES.includes(word) && !isType(word) && !makes
      const next = /^\s*([A-Za-z_]\w*)?/.exec(rest.slice(word.length))![1] ?? ''
      if (word === 'int' && !['short', 'long'].includes(lastWord) && !['short', 'long'].includes(next)) swap(word, 'long')
      else if (word === 'unsigned' && !['int', 'long', 'short', 'char'].includes(next) && !['int', 'long', 'short', 'char'].includes(lastWord)) swap(word, 'unsigned long')
      else out += word
      lastWord = word; i += word.length; continue
    }
    const number = /^(?:0[xX][\da-fA-F]+|0[bB][01]+|\d+)([uUlL]*)/.exec(rest)
    if (/^\d*\.?\d/.test(rest)) {
      const real = /^(?:\d+\.\d*|\.\d+|\d+(?=[eE][+-]?\d))(?:[eE][+-]?\d+)?[fFlL]?/.exec(rest)
      if (real) { out += real[0]; i += real[0].length }
      else { const t = number![0]; if (/[lL]/.test(number![1]) || (t === '0' && /^0\s*;/.test(rest) && /\)[\s\w]*=\s*$/.test(before()))) out += t; else swap(t, t + 'L'); i += t.length }
      lastWord = ''; value = false; continue
    }
    const op = sums && value && !keep ? /^(?:<<(?!=)|[-+*](?![-+=>])(?!\s*[\d;,)\]]))/.exec(rest)?.[0] : undefined
    if (op) { out += op === '<<' ? `*bzWide${op}` : `${op}bzWide${op}`; i += op.length; value = false; lastWord = ''; continue }
    const twice = /^(?:<<|>>|\+\+|--)/.exec(rest); if (twice) { out += twice[0]; i += 2; if (/[<>]/.test(twice[0])) value = false; lastWord = ''; continue }
    if (rest[0] === '(') open.push({ at: out.length + 1, word: lastWord })
    if (rest[0] === ')') {
      // After if (x) or a cast such as (byte) comes a new value
      const o = open.pop(), inside = out.slice(o?.at), words = inside.match(/\w+/g) ?? [], cast = words.length > 0 && /^[\s\w*&:]*$/.test(inside) && words.every(isType)
      value = !ASKS.includes(o?.word ?? '') && !cast
    } else value = rest[0] === ']'
    out += rest[0]; i++; if (rest[0] !== '*' && rest[0] !== '&') lastWord = ''
  }
  return { code: out, column: (l, c) => { let by = 0; for (const m of moves) if (m.line === l && m.at <= c + 1) by += m.by; return Math.max(1, c - by) } }
}
