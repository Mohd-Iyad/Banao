import { blank } from './text'
import type { BoardType } from '../compiler/boards'
import { findWord, FIXED, wordsOf, type Word } from './words'

export interface Own { name: string; type: string; line: number; kind: 'variable' | 'function' }
export interface Suggestion { label: string; about: string }

const PLAIN = 'int|long|float|double|bool|boolean|byte|char|String|word|short|void|size_t|u?int(?:8|16|32)_t|unsigned(?:\\s+(?:int|long|char))?'
const DECLARE = new RegExp(`\\b(${PLAIN}|[A-Z]\\w*)\\s+[*&]?([A-Za-z_]\\w*)\\s*(\\(|\\[|=|;|,|\\)|:)`, 'g')

/** Names the student has made, with the line where each one is made */
export function ownNames(text: string): Own[] {
  const code = blank(text, true), found = new Map<string, Own>()
  const add = (name: string, type: string, at: number, kind: Own['kind']) => { if (!found.has(name) && !findWord(name, 'uno')) found.set(name, { name, type, kind, line: code.slice(0, at).split('\n').length }) }
  for (const m of code.matchAll(DECLARE)) {
    const [, type, name, next] = m, simple = new RegExp(`^(?:${PLAIN})$`).test(type)
    add(name, type, m.index, simple && next === '(' ? 'function' : 'variable')
    if (next !== '=' && next !== ',') continue
    const rest = code.slice(m.index, code.indexOf(';', m.index)); let depth = 0
    if (/[{\n]/.test(rest)) continue
    for (let i = 0; i < rest.length; i++) {
      if ('(['.includes(rest[i])) depth++; else if (')]'.includes(rest[i]) && --depth < 0) break
      else if (rest[i] === ',' && !depth) { const more = /^,\s*([A-Za-z_]\w*)\s*(?=[=,;[]|$)/.exec(rest.slice(i)); if (more) add(more[1], type, m.index, 'variable') }
    }
  }
  for (const m of code.matchAll(/^[ \t]*#define[ \t]+([A-Za-z_]\w*)[ \t]+\S/gm)) add(m[1], '', m.index, 'variable')
  return [...found.values()]
}

const NAMING = new RegExp(`(?:^|[;{}(,]|\\b(?:const|static|volatile)\\s)\\s*(${PLAIN}|[A-Z]\\w*)\\s+[*&]?$`)
/** Is the student making up a new name here ("int |")? Then gives the type before it. */
export const naming = (before: string) => NAMING.exec(before)?.[1] ?? null

/** 0 is best; null does not match */
function closeness(typed: string, name: string): number | null {
  if (name.startsWith(typed)) return 0
  const t = typed.toLowerCase(), n = name.toLowerCase()
  if (n.startsWith(t)) return 1
  return name.split(/(?=[A-Z])|[._]/).some((_, i, parts) => i > 0 && parts.slice(i).join('').toLowerCase().startsWith(t)) ? 2 : null
}

/** Each kind of screen has its own long name in U8g2, and all of them can do the same things */
const family = (type?: string) => type?.startsWith('U8G2_') ? 'U8G2' : type

/** What to offer for the word being typed, best first. Empty when there is nothing useful to add. */
export function suggest(typed: string, own: Own[], most = 6, board: BoardType = 'uno'): Suggestion[] {
  const words = wordsOf(board)
  if (typed.length < 3 || !/^[A-Za-z_]/.test(typed)) return []
  const dot = typed.indexOf('.'), owner = dot > 0 ? own.find(o => o.name === typed.slice(0, dot)) : undefined
  let all: Suggestion[]
  if (dot > 0) {
    const always = FIXED.find(x => x.toLowerCase() === typed.slice(0, dot).toLowerCase()), type = family(owner?.type) ?? always, before = owner?.name ?? always
    if (!type) return []
    all = words.filter(x => x.word.startsWith(type + '.')).map(x => ({ label: before + x.word.slice(type.length), about: x.short }))
  } else all = [...own.map(o => ({ label: o.name, about: `your ${o.kind}, line ${o.line}` })), ...words.filter(x => !x.word.includes('.') || FIXED.includes(x.word.split('.')[0]) && !x.word.startsWith('FastLED.')).map(x => ({ label: x.word, about: x.short }))]
  if (all.some(x => x.label === typed)) return []
  return all.map((x, i) => ({ x, i, c: closeness(typed, x.label) })).filter(r => r.c !== null).sort((a, b) => a.c! - b.c! || a.i - b.i).slice(0, most).map(r => r.x)
}

/** Help for the word at this place in the text, and where the word is */
export function wordAt(text: string, pos: number, board: BoardType = 'uno'): { from: number; to: number; word: Word } | null {
  const start = text.lastIndexOf('\n', pos - 1) + 1, stop = text.indexOf('\n', pos), line = text.slice(start, stop < 0 ? undefined : stop), at = pos - start
  for (const m of line.matchAll(/[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?/g)) {
    if (at < m.index || at > m.index + m[0].length) continue
    if (blank(text, true)[start + m.index] === ' ') return null
    const [name, part] = m[0].split('.'), onPart = part !== undefined && at > m.index + name.length
    const fixed = FIXED.includes(name), type = part === undefined || fixed ? name : family(ownNames(text).find(o => o.name === name)?.type)
    const word = part === undefined ? findWord(name, board) : onPart || fixed ? findWord(`${type}.${part}`, board) : undefined
    return word ? { from: start + m.index, to: start + m.index + m[0].length, word } : null
  }
  return null
}
