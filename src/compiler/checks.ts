// Mistakes that can be seen in the student's own text. gcc accepts many of them silently, or reports them in the wrong place.
import type { Scan, Token } from './scan.ts'
import type { CodeProblem } from './types.ts'
import { FUNCTIONS, KEYWORDS, MEMBERS, NUMBER_TYPES, TYPES } from './words.ts'

export type Found = Omit<CodeProblem, 'raw'>
const NEEDS_WORDS_NOT = ['pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'delay', 'delayMicroseconds', 'tone', 'map']

/** The same line with one piece replaced */
export const swap = (s: Scan, t: { line: number; col: number; end: number }, text: string, label: string): CodeProblem['fix'] =>
  ({ label, line: t.line, text: s.lines[t.line - 1].slice(0, t.col) + text + s.lines[t.line - 1].slice(t.end) })

/** Always a mistake, whatever gcc says */
export function checks(s: Scan): Found[] {
  const { tokens: T, pair, depth } = s, found: Found[] = [], v = (i: number) => T[i] && T[i].k !== 's' && T[i].k !== 'c' ? T[i].v : ''
  const add = (line: number, title: string, help: string, fix?: CodeProblem['fix']) => { found.push({ line, title, help, ...(fix && { fix }) }) }
  const mine = new Set(s.names.map(n => n.name)), joined = (a?: Token, b?: Token) => !!a && !!b && a.line === b.line && a.end === b.col
  /** End of the ( ) we are in */
  let round = -1
  for (let i = 0; i < T.length; i++) {
    const t = T[i], word = t.k === 'w', next = v(i + 1), prev = v(i - 1), L = t.line
    if (t.v === '=' && t.k === 'p' && joined(t, T[i + 1]) && (next === '>' || next === '<' || next === '!')) {
      const right = next + '=', what = next === '>' ? 'Greater than or equal' : next === '<' ? 'Less than or equal' : 'Not equal'
      // x =!y; can be meant, inside a question it cannot
      const asks = next !== '!' || inQuestion(s, i)
      if (asks) { add(L, `Line ${L} has =${next} in it.`, `${what} is written ${right}`, swap(s, { line: L, col: t.col, end: T[i + 1].end }, right, `Change to ${right}`)); i++; continue }
    }
    if ((t.v === 'if' || t.v === 'while') && word && next === '(') {
      const close = pair.get(i + 1); if (close === undefined) continue
      if (!TYPES.includes(v(i + 2))) for (let j = i + 2; j < close; j++) {
        if (pair.has(j) && '(['.includes(v(j))) { j = pair.get(j)!; continue }
        if (v(j) === '=' && !(joined(T[j], T[j + 1]) && '<>!'.includes(v(j + 1) || '?'))) add(T[j].line, `Line ${T[j].line} has one = in its question.`, 'To compare two things, use ==', swap(s, T[j], '==', 'Change to =='))
      }
      const after = close + 1, isDo = t.v === 'while' && prev === '}' && v((pair.get(i - 1) ?? 0) - 1) === 'do'
      if (v(after) === ';' && !isDo && (t.v === 'if' || v(after + 1) === '{')) add(T[after].line, `Line ${T[after].line}: take away the ; after the )`, `The ${t.v} needs to join on to the { } after it.`, swap(s, T[after], '', 'Take away the ;'))
    }
    if (word && t.v === 'for' && next === '(') {
      const close = pair.get(i + 1); if (close === undefined) continue
      const parts: number[] = [], commas: number[] = []; let range = false
      for (let j = i + 2; j < close; j++) { if (pair.has(j) && '([{'.includes(v(j))) j = pair.get(j)!; else if (v(j) === ';') parts.push(j); else if (v(j) === ',') commas.push(j); else if (v(j) === ':') range = true }
      if (parts.length !== 2 && !range) {
        const sure = !parts.length && commas.length === 2 && T[close].line === L
        let text = s.lines[L - 1]; if (sure) for (const c of [...commas].reverse()) text = text.slice(0, T[c].col) + ';' + text.slice(T[c].end)
        add(L, `Line ${L}: for needs ; between its three parts.`, 'For example: for (int i = 0; i < 3; i++)', sure ? { label: 'Use ;', line: L, text } : undefined)
      } else if (parts.length === 2) {
        const eq = T.slice(parts[0], parts[1]).findIndex(x => x.k === 'p' && x.v === '=')
        if (eq > 0) add(L, `Line ${L} has one = in the middle part of its for.`, 'The middle part is a question, such as i < 3')
        if (v(close + 1) === ';' && v(close + 2) === '{') add(T[close + 1].line, `Line ${T[close + 1].line}: take away the ; after the )`, 'The for needs to join on to the { } after it.', swap(s, T[close + 1], '', 'Take away the ;'))
      }
    }
    if (word && t.v === 'else' && next === '(') {
      const close = pair.get(i + 1)
      if (close !== undefined && v(close + 1) === '{') add(L, `Line ${L}: else cannot have a question after it.`, 'Write else if ( ) to ask another question, or only else.')
    }
    if (word && t.v === 'else' && next === ';' && v(i + 2) === '{') add(L, `Line ${L}: take away the ; after else`, 'The else needs to join on to the { } after it.', swap(s, T[i + 1], '', 'Take away the ;'))
    // void setup(); {
    if (word && depth[i] === 0 && next === '(' && T[i - 1]?.k === 'w' && TYPES.includes(prev)) {
      const close = pair.get(i + 1)
      if (close !== undefined && v(close + 1) === ';' && v(close + 2) === '{') add(T[close + 1].line, `Line ${T[close + 1].line}: take away the ; after the )`, `The name ${t.v} needs to join on to the { } after it.`, swap(s, T[close + 1], '', 'Take away the ;'))
    }
    if (t.v === '(' && t.k === 'p' && i > round) round = pair.get(i) ?? i
    const starts = depth[i] > 0 && i > round && (!T[i - 1] || /^[;{}]$/.test(prev) || prev === 'else')
    if (starts && word && !TYPES.includes(t.v)) {
      let e = i + 1; while (v(e) === '[' && pair.has(e)) e = pair.get(e)! + 1
      if (v(e) === '==') add(T[e].line, `Line ${T[e].line} compares with == but does nothing with the answer.`, `To put a value into ${t.v}, use one =`, swap(s, T[e], '=', 'Change to ='))
      const stop = T.findIndex((x, n) => n > i && x.k === 'p' && x.v === ';')
      if (stop > i + 1 && !KEYWORDS.includes(t.v) && T.slice(i, stop).every((x, n) => x.k === 'n' || (x.k === 'w' && !KEYWORDS.includes(x.v)) || (n > 0 && x.k === 'p' && /^([-+*/%[\]]|[<>]=?|!=)$/.test(x.v))) && !s.names.some(n => n.line === L && n.from > i && n.from < stop) && !T.slice(i, stop).some((x, n) => x.k === 'w' && T[i + n + 1]?.k === 'w'))
        add(L, `Line ${L} does nothing with its answer.`, 'Put a name and = in front of it, or the word return.')
      if (next === ';' && s.names.some(n => n.fn && n.name === t.v)) add(L, `Line ${L}: ${t.v} needs ( ) after it.`, `Without them, ${t.v} does not start.`, swap(s, t, `${t.v}()`, 'Add ( )'))
      // foo(1),  <new line>
      let c = i + 1; if (v(c) === '.') c += 2
      const close = v(c) === '(' ? pair.get(c) : undefined
      if (close !== undefined && v(close + 1) === ',' && T[close + 2]?.line !== T[close + 1].line) add(T[close + 1].line, `Line ${T[close + 1].line} has a , where a ; should be.`, 'Every instruction ends with ;', swap(s, T[close + 1], ';', 'Change to ;'))
    }
    if (depth[i] > 0 && t.k === 'p' && t.v === '(' && /^[;{}]$/.test(prev) && !TYPES.includes(next) && v((pair.get(i) ?? -2) + 1) === ';') add(L, `Line ${L} needs an instruction before the (`, 'For example: digitalWrite(LED, HIGH);')
    if (word && t.v in FUNCTIONS && !mine.has(t.v) && prev !== '.' && next !== '(' && ['w', 'p', 'n'].includes(T[i + 1]?.k ?? 'p') && !(TYPES.includes(prev)))
      if (/^([;,)]|[=!<>]=|[-+*/<>=]|&&|\|\|)?$/.test(next) || T[i + 1].line !== L) add(L, `Line ${L}: ${t.v} needs ( ) after it.`, `Put ${FUNCTIONS[t.v][2]} in there.`)
    if (t.v === 'Serial' && next === '.' && T[i + 2]?.v in MEMBERS.Serial && v(i + 3) !== '(' && (!T[i + 3] || T[i + 3].k === 'p' || T[i + 3].line !== L) && v(i + 3) !== ')') add(L, `Line ${L}: ${T[i + 2].v} needs ( ) after it.`, `Put ${MEMBERS.Serial[T[i + 2].v][2]} in there.`)
    if (t.k === 'c' && !t.open && t.v.replace(/\\(x[\da-fA-F]+|[0-7]+|.)/g, 'x').length > 3) add(L, `Line ${L} has words in single quotes.`, 'Words need double quotes: " "', t.v.includes('"') ? undefined : swap(s, t, `"${t.v.slice(1, -1)}"`, 'Use double quotes'))
    if (word && NUMBER_TYPES.includes(t.v) && T[i + 1]?.k === 'w' && v(i + 2) === '=' && T[i + 3]?.k === 's' && /^[;,]?$/.test(v(i + 4))) add(L, `Line ${L} puts words into a box for numbers.`, `${T[i + 1].v} is made with ${t.v}, which holds numbers. Take away the " marks, or use String to hold words.`)
    if (word && NEEDS_WORDS_NOT.includes(t.v) && next === '(') for (let j = i + 2; j < (pair.get(i + 1) ?? 0); j++) { if (pair.has(j) && v(j) === '(') j = pair.get(j)!; else if (T[j].k === 's' && /^[,)]$/.test(v(j + 1)) && /^[,(]$/.test(v(j - 1))) { add(T[j].line, `Line ${T[j].line}: ${t.v} cannot use words in " " marks.`, `Take away the " marks. ${t.v} needs ${FUNCTIONS[t.v][2]}.`); break } }
  }
  return found
}
/** Is token i inside the ( ) of an if or while? */
function inQuestion(s: Scan, i: number) {
  for (let j = i - 1; j >= 0; j--) { const t = s.tokens[j]; if (t.k === 'p' && /^[;{}]$/.test(t.v)) return false; if (t.k === 'w' && (t.v === 'if' || t.v === 'while')) { const c = s.pair.get(j + 1); return c === undefined || c > i } }
  return false
}
