// Finds the bracket a student forgot, using how the lines are indented when there is more than one possible place.
import { indent, type Scan } from './scan.ts'
import type { CodeProblem } from './types.ts'

type Found = Omit<CodeProblem, 'raw'>
const HEAD = /^\s*(\}\s*)?(if|else|for|while|switch|void|int|bool|boolean|float|long|byte|String)\b([^;{]*|\s*\([^{]*\)\s*:?)$/

const insert = (s: Scan, line: number, col: number, text: string) => ({ line, text: s.lines[line - 1].slice(0, col) + text + s.lines[line - 1].slice(col) })

export function bracketProblem(s: Scan): Found | null {
  const { tokens: T, pair } = s, first = (line: number) => T.findIndex(t => t.line === line)
  const unclosedBrace = (i: number): Found => ({ line: T[i].line, title: `The { on line ${T[i].line} has no closing }`, help: 'Every { needs a } after it.' })
  const open: number[] = []
  for (let i = 0; i < T.length; i++) {
    const t = T[i]; if (t.k !== 'p') continue
    if ((t.v === '(' || t.v === '[') && !pair.has(i)) return unclosedRound(s, T.findLastIndex((x, n) => n >= i && x.line === t.line && x.k === 'p' && '(['.includes(x.v) && !pair.has(n)))
    if ((t.v === ')' || t.v === ']') && !pair.has(i)) {
      const other = t.v === ')' ? '(' : '[', at = first(t.line), gap = T.slice(at, i).findIndex((x, n) => x.k === 'w' && 'wns'.includes(T[at + n + 1]?.k) && T[at + n + 1].line === t.line && at + n + 1 < i)
      if (t.v === ')' && gap >= 0) return { line: t.line, title: `Line ${t.line} is missing an opening (`, help: `Put a ( after ${T[at + gap].v}` }
      return { line: t.line, title: `Line ${t.line} has an extra ${t.v}`, help: `Every ${other} needs one ${t.v} and no more.` }
    }
  }
  if (!T.some((t, i) => t.k === 'p' && '{}'.includes(t.v) && !pair.has(i))) return null
  for (let i = 0; i < T.length; i++) {
    const t = T[i]; if (t.k !== 'p') continue
    if (t.v === '{') { open.push(i); continue }
    if (t.v !== '}') continue
    const o = open.pop(), mine = indent(s.lines[t.line - 1]), startsLine = first(t.line) === i
    const theirs = o === undefined ? -1 : indent(s.lines[T[o].line - 1])
    if (o !== undefined && (!startsLine || mine === theirs)) continue
    if (o !== undefined && mine < theirs) return unclosedBrace(o)
    // Too many }: maybe the line it belongs to never got its {
    const head = missingOpen(s, t.line, mine)
    return head ?? { line: t.line, title: `Line ${t.line} has an extra }`, help: 'Every { needs one } and no more.' }
  }
  return open.length ? unclosedBrace(open.at(-1)!) : null
}

function missingOpen(s: Scan, before: number, level: number): Found | null {
  for (let l = before - 1; l > 0; l--) {
    const text = s.lines[l - 1]; if (!text.trim() || indent(text) > level) continue
    const last = s.tokens.filter(t => t.line === l).at(-1)
    if (indent(text) < level || !last || !HEAD.test(text.slice(0, last.end)) || !(last.v === ')' || last.v === 'else' || last.v === ':')) return null
    const name = text.match(/(\w+)\s*\(/)?.[1] ?? 'it', what = /^\s*(\}\s*)?(if|else|for|while|switch)/.test(text) ? RegExp.$2 : name
    if (last.v === ':') return { line: l, title: `Line ${l} has a : where a { should be.`, help: `The { } hold everything that ${what} does.`, fix: { label: 'Change to {', line: l, text: text.slice(0, last.col).trimEnd() + ' {' + text.slice(last.end) } }
    return { line: l, title: `Line ${l} needs a { at the end.`, help: `The { } hold everything that ${what} does.`, fix: { label: 'Add {', ...insert(s, l, last.end, ' {') } }
  }
  return null
}

/** A ( or [ with no partner */
function unclosedRound(s: Scan, i: number): Found {
  const { tokens: T, pair } = s, t = T[i], close = t.v === '(' ? ')' : ']', row = T.filter(x => x.line === t.line)
  const title = `Line ${t.line} is missing a closing ${close}`, help = `Every ${t.v} needs a ${close} after it.`, last = row.at(-1)!
  const alone = row.filter(x => x.k === 'p' && x.v === t.v).length === 1 && !pair.has(i)
  if (alone && close === ')' && last.k === 'p' && (last.v === ';' || last.v === '{') && !(row[0].v === 'for')) {
    const before = row.at(-2)!
    return { line: t.line, title, help, fix: { label: 'Add )', ...insert(s, t.line, before.end, ')') } }
  }
  return { line: t.line, title, help }
}
