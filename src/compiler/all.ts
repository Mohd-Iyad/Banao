// Finds every mistake, not only the first. The compiler gets lost after one mistake, so Banao repairs each mistake in a copy that
// nobody sees, compiles that copy, and looks again. Lines that cannot be repaired are emptied, without breaking the { } around them.
import type { BoardType } from './boards.ts'
import { indent, scan, type Scan } from './scan.ts'
import type { RawResult } from './build.ts'
import { brokenLibrary, look, missingLibrary, silentMistakes, type Seen } from './explain.ts'
import type { CodeProblem } from './types.ts'
import { HEADER_OF, TYPES } from './words.ts'

/** Longest search, in ms and in compiles. Most code needs two or three. */
const LONGEST = 6000, ROUNDS = 25
export interface Tools { compile(code: string): Promise<RawResult>; /** Mistakes that are seen without the compiler */ first(code: string): CodeProblem[]; board: BoardType }

const STRUCTURE = /is outside setup and loop|inside another part|else needs an if|cannot be used here|second part called|needs a part called|with no name before it/
const KINDS = /mixes two kinds|uses \[ \] on|is a box, so|cannot go after/
const strip = (title: string) => title.replace(/^Line \d+:? /, '')
const put = (text: string, a: number, b: number, by: string) => text.slice(0, a) + by + text.slice(b)
const lineOf = (s: Scan, line: number) => { const from = s.tokens.findIndex(t => t.line === line); return from < 0 ? null : [from, s.tokens.findLastIndex(t => t.line === line)] as const }

class Copy {
  lines: string[]; includes: string[] = []
  /** Names that were made on a line that is empty now, or that the code never makes */
  gone = new Set<string>()
  emptied = new Set<number>()
  /** Unknown names that the copy makes itself, as a number */
  made = new Set<string>()
  constructor(code: string) { this.lines = code.replace(/\r\n?/g, '\n').split('\n') }
  get text() { return this.lines.join('\n') }
  /** Lines that are no longer the student's own: no repair can be offered from them */
  foreign = new Set<number>()
  set(line: number, text: string, sure = false) { this.lines[line - 1] = text; if (!sure) this.foreign.add(line) }

  /** Take away the instructions on this line, and leave a harmless if, while or part where a { opens */
  empty(line: number, again = false) {
    const s = scan(this.text), T = s.tokens, here = lineOf(s, line), first = !this.emptied.has(line); this.emptied.add(line); if (!here) return this.set(line, '')
    if (T[here[0]].k === '#') return this.set(line, '')
    let [from, to] = here; const edge = (i: number) => !T[i] || T[i].k === '#' || (T[i].k === 'p' && /^[;{}]$/.test(T[i].v) && !this.inRound(s, i))
    // The next line starts something new, even when a ; is missing
    const parts = (i: number) => !!T[i + 1] && T[i].line !== T[i + 1].line && T[i + 1].k === 'w' && !/^[,(=<>+\-*/&|]+$/.test(T[i].v)
    while (T[from].v !== '}' && !edge(from - 1) && !this.heads(s, from - 1) && !parts(from - 1)) from--
    while (!edge(to) && !parts(to) && !(T[to].v === ')' && this.heads(s, to)) && T[to + 1] && !(edge(to + 1) && T[to + 1].v === '}')) to++
    const part = T.slice(from, to + 1), has = (re: RegExp) => part.some(t => t.k === 'w' && re.test(t.v)), top = s.depth[from] === 0 && part[0].v !== '}'
    // The box stays when only its value is wrong
    const at = part.findIndex(t => t.v === '='), kind = part[at - 2]
    if (first && at > 1 && part[at - 1].k === 'w' && (TYPES.includes(kind.v) || kind.v in HEADER_OF) && kind.v !== 'const' && part.slice(0, at - 2).every(t => TYPES.includes(t.v)) && T[to].v === ';' && T[to].line === line) return this.set(line, put(this.lines[line - 1], part[0].col, T[to].end, `${kind.v} ${part[at - 1].v};`))
    if (part.some(t => TYPES.includes(t.v) || t.v in HEADER_OF || t.v === 'include') || top || (part[0].k === 'w' && part[1]?.k === 'w')) for (const t of part) if (t.k === 'w' && !TYPES.includes(t.v)) this.gone.add(t.v)
    // Only the brackets that belong to something outside these lines stay
    const marks: string[] = []; for (const t of part) if (t.k === 'p') { if (t.v === '{') marks.push('{'); else if (t.v === '}') { if (marks.at(-1) === '{') marks.pop(); else marks.push('}') } }
    const opens = marks.includes('{'), name = !again && (part.find(t => t.v === 'setup' || t.v === 'loop')?.v ?? ['setup', 'loop'].find(f => !T.some(t => t.v === f))), asks = has(/^if$/), other = has(/^else$/)
    let left = marks.filter(m => m === '}').join('')
    if (opens) left += top ? `void ${name || `bzLine${line}`}() {` : has(/^switch$/) ? ' switch (0) {' : has(/^(for|while|do)$/) ? ' while (millis()) {' : `${other && asks ? ' else' : ''} if (millis()) {`
    else if (left && has(/^while$/)) left += ' while (0);'
    else if (!top && asks) left += `${other ? ' else' : ''} if (millis())${T[to].v === ';' ? ' {}' : ''}`
    else if (!top && other) left += T[to].v === ';' ? ' else {}' : ' else'
    else if (!top && has(/^(for|while)$/) && T[to].v !== ';') left += ' while (millis())'
    else if (!left && !top) left = 'millis();'
    for (let l = T[from].line; l <= T[to].line; l++) {
      const row = part.filter(t => t.line === l); if (!row.length) continue
      this.set(l, put(this.lines[l - 1], row[0].col, row.at(-1)!.end, l === T[from].line ? left.trim() : '')); this.emptied.add(l)
    }
  }
  private inRound(s: Scan, i: number) { for (let j = i - 1; j >= 0 && s.tokens[i].line - s.tokens[j].line < 3; j--) { const c = s.pair.get(j); if (s.tokens[j].v === '(' && c !== undefined && c > i) return true } return false }
  /** Does the ) at i end the question of an if, for or while? */
  private heads(s: Scan, i: number) { const o = s.tokens[i]?.v === ')' ? s.pair.get(i) : undefined; return (o !== undefined && /^(if|for|while|switch)$/.test(s.tokens[o - 1]?.v ?? '')) || s.tokens[i]?.v === 'else' }

  /** Make this unknown name as a number, or write 0 in its place. Lines where that does not fit are emptied. */
  forget(name: string, line: number) {
    this.gone.add(name)
    for (let n = 0; n < 20; n++) {
      const s = scan(this.text), T = s.tokens, i = T.findIndex(t => t.line === line && t.k === 'w' && t.v === name); if (i < 0) { if (!n) this.empty(line); return }
      const call = T[i + 1]?.v === '(' ? s.pair.get(i + 1) : undefined, end = call ?? i, after = T[end + 1], before = T[i - 1]
      const fits = T[end].line === line && !(after?.k === 'w' && after.line === line) && !/^(=|[-+*/%&|^]=|\+\+|--|\.|->|::|\[|\(|\{)$/.test(after?.v ?? '') && !/^(\+\+|--|\.|->|::|&)$/.test(before?.v ?? '') && !(before?.k === 'w' && !/^(return|else|case)$/.test(before.v)) && s.depth[i] > 0
      if (!n && call === undefined && s.depth[i] > 0 && after?.k !== 'w' && !/^(\.|->|::|\[|\()$/.test(after?.v ?? '') && !/^(\.|->|::)$/.test(before?.v ?? '') && !s.names.some(x => x.name === name && x.global) && !this.made.has(name)) { this.made.add(name); this.includes.push(`int ${name};`); return }
      if (!fits) return this.empty(line)
      this.set(line, put(this.lines[line - 1], T[i].col, T[end].end, '0'))
    }
  }
  /** Close the { of this line where the lines stop being indented under it */
  close(line: number) {
    const level = indent(this.lines[line - 1]); let at = line
    while (at < this.lines.length && (!this.lines[at].trim() || indent(this.lines[at]) > level)) at++
    if (at < this.lines.length) this.set(at + 1, `} ${this.lines[at]}`); else this.set(at, `${this.lines[at - 1].replace(/\/\/.*$/, '')} }`)
  }
}

export async function allMistakes(code: string, { compile, first, board }: Tools): Promise<{ problems: CodeProblem[]; last: RawResult | null }> {
  const copy = new Copy(code), original = [...copy.lines], out: CodeProblem[] = [], began = Date.now(), fixed = new Set<number>(), guessed = new Set<number>()
  let last: RawResult | null = null, lost = false, braces = false, nameless = 0
  for (let round = 0; round < ROUNDS && (!round || Date.now() - began < LONGEST); round++) {
    const text = copy.text; let found: Seen[] = first(text).filter(p => p.fix || !out.some(q => q.title === p.title)), log = ''
    if (!found.length) {
      const above = copy.includes.length, r = await compile([...copy.includes, text].join('\n')); if (!round) last = r
      if ('program' in r) { if (!round) break; found = silentMistakes(text) }
      else if ('missing' in r) found = [missingLibrary(text, r.missing)]
      else { log = r.log.replace(/(sketch\.ino:)(\d+)/g, (_, f: string, n: string) => f + Math.max(1, +n - above)); const broken = brokenLibrary(text, log); found = broken ? [broken] : look(text, log, board) }
      if (!found.length) break
    }
    const s = scan(text), done = new Set<number>(), before = text + copy.includes.length, known = out.length
    // Sure repairs first. The other mistakes may be echoes of them: the next round tells.
    const sure = found.filter(p => p.fix)
    for (const p of sure.length ? sure : found.sort((a, b) => a.line - b.line)) {
      if (done.has(p.line) || (p.fix && done.has(p.fix.line))) continue
      const { word, ...problem } = p; if (p.fix && copy.foreign.has(p.fix.line)) delete problem.fix
      const L = p.line, guess = /^Did you mean (\w+)\?/.exec(p.help)?.[1], header = p.fix?.text.includes('\n') ? p.fix.text.split('\n')[0] : null
      const unknown = !!word && /does not know the word|before it is made|cannot be used here/.test(p.title), brace = /^The \{ on line|has an extra \}/.test(p.title)
      const vague = /^Banao could not understand/.test(p.title)
      if (vague && /this code/.test(p.title) && out.length) continue
      const orphan = unknown && !p.fix && nameless > 0 && !copy.gone.has(word!); if (orphan) nameless--
      const echo = orphan || copy.emptied.has(L) || (!!word && copy.gone.has(word)) || (lost && !p.fix && !guess && (unknown || vague)) || (braces && !p.fix && (STRUCTURE.test(p.title) || brace && balance(s) === 0))
        || (guessed.has(L) && !unknown && !p.fix) || (KINDS.test(p.title) && [...copy.made].some(n => new RegExp(`\\b${n}\\b`).test(copy.lines[L - 1]))) || (vague && [L - 1, L, L + 1].some(l => copy.emptied.has(l) || fixed.has(l))) || (/^not in Banao/.test(p.raw) && out.some(q => strip(q.title) === strip(p.title)))
      if (!echo && !out.some(q => q.title === p.title)) {
        const mate = out.filter(q => q.line === L && q.fix?.line === L)
        if (header) problem.fix = { ...p.fix!, text: `${header}\n${original[0]}` }
        // One press repairs everything on the line that has a sure repair
        else if (problem.fix && p.fix && mate.length && p.fix.line === L) { problem.fix = { label: 'Repair this line', line: L, text: p.fix.text }; for (const q of mate) q.fix = { ...problem.fix } }
        out.push(problem)
      }
      done.add(L)
      if (header) { if (!copy.includes.includes(header)) copy.includes.push(header) }
      else if (p.fix) { copy.set(p.fix.line, p.fix.text, true); fixed.add(p.fix.line); done.add(p.fix.line) }
      else if (/^no pin /.test(p.raw)) continue // the compiler does not mind
      else if (/name that starts with a number/.test(p.title)) copy.set(L, copy.lines[L - 1].replace(/\b\d+(?=[A-Za-z_])/, ''))
      else if (/starts a note with/.test(p.title)) copy.set(L, `${copy.lines[L - 1]} */`)
      else if (/^The \{ on line/.test(p.title)) { copy.close(L); braces = true; break }
      else if (/has an extra \}/.test(p.title)) { const t = s.tokens.findLast(t => t.line === L && t.v === '}')!; copy.set(L, put(copy.lines[L - 1], t.col, t.end, '')); braces = true; break }
      else if (/needs a part called (\w+)/.test(p.title)) { const name = /called (\w+)/.exec(p.title)![1], n = copy.lines.length; copy.set(n, `${copy.lines[n - 1].replace(/\/\/.*$/, '')} void ${name}() {}`) }
      else if (unknown && guess && !echo) { copy.set(L, copy.lines[L - 1].replace(new RegExp(`\\b${word}\\b`), guess)); guessed.add(L) }
      else if (unknown && !guessed.has(L)) copy.forget(word, L)
      else {
        if (/library/.test(p.title) && s.tokens.some(t => t.line === L && t.k === '#') || /^not in Banao/.test(p.raw)) lost = true
        if (/needs a name after/.test(p.title)) nameless++
        const never = /but (\w+) is never made/.exec(p.title)?.[1]; if (never) copy.forget(never, L); else copy.empty(L, /second part called/.test(p.title))
      }
    }
    if (copy.text + copy.includes.length === before && out.length === known) break
  }
  return { problems: out.sort((a, b) => a.line - b.line), last }
}
const balance = (s: Scan) => s.tokens.reduce((n, t) => t.k !== 'p' ? n : t.v === '{' ? n + 1 : t.v === '}' ? n - 1 : n, 0)
