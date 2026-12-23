// Splits a sketch into words and marks, and finds brackets and names. It accepts broken code: that is what it is for.
import { TYPES } from './words.ts'

export interface Token {
  /** w word, n number, s "words", c 'letter', p mark, # directive line, ? does not belong */
  k: 'w' | 'n' | 's' | 'c' | 'p' | '#' | '?'
  v: string
  /** 1-based */
  line: number
  /** 0-based, in its line */
  col: number
  end: number
  /** The closing quote is missing */
  open?: boolean
}
/** A name the student made. Usable from token `from` up to token `to`. */
export interface Name { name: string; type: string; line: number; from: number; to: number; fn: boolean; global: boolean }
export interface Scan {
  lines: string[]; tokens: Token[]
  /** Partner of each bracket, by token index; missing when it has none */
  pair: Map<number, number>
  /** How many { are open around each token */
  depth: number[]
  names: Name[]
  /** Line where a note opened with slash-star never ends */
  openComment: number | null
}
const MARKS = /^(<<=|>>=|\+\+|--|->|::|<<|>>|[-+*/%&|^=!<>]=|&&|\|\||[-+*/%&|^=<>!(){}[\];:,.?~])/
const CLOSES: Record<string, string> = { ')': '(', '}': '{', ']': '[' }

function tokenize(lines: string[]) {
  const tokens: Token[] = []; let openComment: number | null = null, joined = false
  for (let l = 0; l < lines.length; l++) {
    const text = lines[l]; let i = 0
    if (openComment !== null) { const e = text.indexOf('*/'); if (e < 0) continue; i = e + 2; openComment = null }
    if (joined) { joined = text.endsWith('\\'); continue }
    const add = (k: Token['k'], n: number, open?: boolean) => { tokens.push({ k, v: text.slice(i, i + n), line: l + 1, col: i, end: i + n, ...(open && { open }) }); i += n }
    while (i < text.length) {
      const r = text.slice(i); let m: RegExpMatchArray | null
      if (/^[ \t\r\f\v]/.test(r)) i++
      else if (r.startsWith('//')) break
      else if (r.startsWith('/*')) { const e = r.indexOf('*/', 2); if (e < 0) { openComment = l + 1; break } i += e + 2 }
      else if (r[0] === '#' && !text.slice(0, i).trim()) { joined = r.endsWith('\\'); const e = r.search(/\/[/*]/); add('#', (e < 0 ? r : r.slice(0, e)).trimEnd().length); break }
      else if (r[0] === '"' || r[0] === "'") { m = r.match(r[0] === '"' ? /^"(\\.|[^"\\])*"/ : /^'(\\.|[^'\\])*'/); add(r[0] === '"' ? 's' : 'c', m ? m[0].length : r.length, !m) }
      else if (m = r.match(/^(\d[\w.]*|\.\d[\w.]*)/)) add('n', m[0].length)
      else if (m = r.match(/^[A-Za-z_]\w*/)) add('w', m[0].length)
      else if (m = r.match(MARKS)) add('p', m[0].length)
      else add('?', [...r][0].length)
    }
  }
  return { tokens, openComment }
}

function findNames(tokens: Token[], pair: Map<number, number>, depth: number[]): Name[] {
  const names: Name[] = [], at = (i: number) => tokens[i]?.k === 'p' ? tokens[i].v : ''
  const blockEnd = (i: number) => { let j = i; while (j < tokens.length && !(at(j) === '}' && depth[j] < depth[i])) j++; return j }
  const parens: number[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.k === '#') { const d = t.v.match(/^#\s*define\s+(\w+)/); if (d) names.push({ name: d[1], type: '#define', line: t.line, from: i, to: tokens.length, fn: false, global: true }) }
    if (at(i) === '(') parens.push(i); else if (at(i) === ')') parens.pop()
    if (t.k !== 'w' || /^(return|else|new|case|goto|delete|do|if|for|while|switch)$/.test(t.v)) continue
    let n = i + 1; while (at(n) === '*' || at(n) === '&') n++
    if (tokens[n]?.k !== 'w' || (n > i + 1 && !TYPES.includes(t.v)) || TYPES.includes(tokens[n].v) || !/^([=;,([){:]|)$/.test(at(n + 1))) continue
    const inside = parens.at(-1), close = at(n + 1) === '(' ? pair.get(n + 1) : undefined, fn = close !== undefined && at(close + 1) === '{'
    let to = blockEnd(i)
    // Things made in the ( ) of a for or of a part live until its } or ;
    if (inside !== undefined) { const c = pair.get(inside); if (c !== undefined) { let e = c + 1; if (at(e) === '{') e = pair.get(e) ?? tokens.length; else while (e < tokens.length && at(e) !== ';') e++; to = e } }
    const put = (k: number) => names.push({ name: tokens[k].v, type: t.v, line: tokens[k].line, from: k, to, fn, global: depth[i] === 0 && inside === undefined })
    put(n)
    // int a = 1, b;
    if (inside === undefined && !fn) for (let j = n + 1; j < tokens.length && at(j) !== ';' && at(j) !== '}'; j++) { if (pair.has(j) && '([{'.includes(at(j))) j = pair.get(j)!; else if (at(j) === ',' && tokens[j + 1]?.k === 'w') put(j + 1) }
  }
  return names
}

export function scan(code: string): Scan {
  const lines = code.replace(/\r\n?/g, '\n').split('\n'), { tokens, openComment } = tokenize(lines)
  const pair = new Map<number, number>(), stack: number[] = [], depth: number[] = []; let d = 0
  tokens.forEach((t, i) => {
    if (t.k === 'p' && t.v === '}') d = Math.max(0, d - 1)
    depth.push(d); if (t.k !== 'p') return
    if (t.v === '{') {
      d++
      // if (a > 5 {   This ( has no partner further down
      while (stack.length && tokens[stack.at(-1)!].v === '(' && /^(if|while|for|switch)$/.test(tokens[stack.at(-1)! - 1]?.v ?? '') && tokens[i + 1]?.line !== t.line) stack.pop()
    }
    if ('([{'.includes(t.v)) stack.push(i)
    else if (t.v in CLOSES) {
      // Leave unclosed ( and [ behind when a } arrives
      if (t.v === '}') while (stack.length && tokens[stack.at(-1)!].v !== '{') stack.pop()
      if (stack.length && tokens[stack.at(-1)!].v === CLOSES[t.v]) { const o = stack.pop()!; pair.set(o, i); pair.set(i, o) }
    }
  })
  return { lines, tokens, pair, depth, names: findNames(tokens, pair, depth), openComment }
}
export const indent = (text: string) => { let n = 0; for (const c of text) { if (c === ' ') n++; else if (c === '\t') n += 2; else break } return n }
