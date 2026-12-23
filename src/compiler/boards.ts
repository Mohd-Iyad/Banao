// What the compiler needs to know about each board
export type EspBoard = 'esp32' | 'esp8266'
export type BoardType = 'uno' | EspBoard
export const isEsp = (b: BoardType): b is EspBoard => b !== 'uno'
/** Room for the program and for its lists and words, in bytes. The ESP numbers are those of Banao's stand-in chip; real ones have more. */
export const ROOM: Record<BoardType, { flash: number; ram: number }> = { uno: { flash: 32256, ram: 2048 }, esp32: { flash: 0x1ff00, ram: 48_000 }, esp8266: { flash: 0x1ff00, ram: 40_000 } }

export interface Prepared { code: string; /** Column in the student's line for a column in the changed line */ column(line: number, col: number): number }

/**
 * On an ESP an int has 32 bits, on the stand-in chip 16. So each int becomes a long, and each whole number a long number.
 * Lines stay where they are; columns are worked out backwards for error messages.
 */
export function widen(code: string): Prepared {
  const moves: { line: number; at: number; by: number }[] = []; let out = '', line = 1, start = 0, i = 0, lastWord = ''
  const put = (text: string) => { out += text; const n = text.lastIndexOf('\n'); if (n >= 0) { line += text.split('\n').length - 1; start = out.length - (text.length - n - 1) } }
  const swap = (old: string, now: string) => { out += now; if (now.length !== old.length) moves.push({ line, at: out.length - start, by: now.length - old.length }) }
  while (i < code.length) {
    const rest = code.slice(i)
    const quiet = /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|[ \t]*\r?\n|[ \t]+)/.exec(rest)
    if (quiet) { put(quiet[0]); i += quiet[0].length; continue }
    if (rest[0] === '#' && /^#\s*(?:include|if|elif|ifdef|ifndef|else|endif|error|pragma|undef)\b/.test(rest)) { const t = /^[^\n]*/.exec(rest)![0]; put(t); i += t.length; continue }
    const word = /^[A-Za-z_]\w*/.exec(rest)?.[0]
    if (word) {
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
      else { const t = number![0]; if (/[lL]/.test(number![1])) out += t; else swap(t, t + 'L'); i += t.length }
      lastWord = ''; continue
    }
    out += rest[0]; i++; if (rest[0] !== '*' && rest[0] !== '&') lastWord = ''
  }
  return { code: out, column: (l, c) => { let by = 0; for (const m of moves) if (m.line === l && m.at <= c + 1) by += m.by; return Math.max(1, c - by) } }
}
