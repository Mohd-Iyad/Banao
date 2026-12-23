// Pins that a Nano or a Mega does not have, or that cannot do what the code asks, said before the program runs and nothing happens
import type { AvrBoard } from './boards.ts'
import { type Scan, scan } from './scan.ts'
import type { CodeProblem } from './types.ts'

const NAME: Record<AvrBoard, string> = { uno: 'Uno', nano: 'Nano', mega: 'Mega' }
/** What needs a pin that can be HIGH or LOW */
const DIGITAL = ['pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'tone', 'noTone', 'pulseIn', 'attach', 'DHT']
/** The highest pin number. After the number pins come A0, A1 and so on. */
const LAST = { nano: 21, mega: 69 }
/** The only Mega pins where SoftwareSerial can listen */
const LISTENS = (n: number) => (n >= 10 && n <= 15) || (n >= 50 && n <= 53) || (n >= 62 && n <= 69)

export function avrMistakes(code: string, board: AvrBoard): CodeProblem[] {
  if (board === 'uno') return []
  const s: Scan = scan(code), { tokens: T } = s, out: CodeProblem[] = [], first = board === 'nano' ? 14 : 54
  const own = new Set(s.names.map(n => n.name)), value = new Map<string, number>()
  const read = (v: string | undefined) => v === undefined ? undefined : /^\d+$/.test(v) ? +v : !own.has(v) && /^A\d+$/.test(v) ? first + +v.slice(1) : undefined
  for (const t of T) { const d = t.k === '#' && /^#\s*define\s+(\w+)\s+(\w+)\s*$/.exec(t.v), n = d ? read(d[2]) : undefined; if (d && n !== undefined) value.set(d[1], n) }
  T.forEach((t, i) => { if (t.k === 'w' && own.has(t.v) && T[i + 1]?.v === '=' && /^[;,]$/.test(T[i + 3]?.v ?? '') && !value.has(t.v)) { const n = read(T[i + 2]?.v); if (n !== undefined) value.set(t.v, n) } })
  /** The number of the pin that stands here, if it is a plain number or a name that always means the same one */
  const pin = (i: number) => /^[,)]$/.test(T[i + 1]?.v ?? '') ? read(T[i]?.v) ?? value.get(T[i]?.v ?? '') : undefined
  const add = (line: number, title: string, help: string, raw: string) => { if (!out.some(p => p.line === line)) out.push({ line, title: `Line ${line}: ${title}`, help, raw }) }
  T.forEach((t, i) => {
    if (t.k !== 'w') return
    const j = (t.v === 'DHT' || t.v === 'SoftwareSerial') && T[i + 1]?.k === 'w' ? i + 2 : i + 1; if (T[j]?.v !== '(' || own.has(t.v)) return
    const n = pin(j + 1); if (n === undefined) return
    if (t.v === 'SoftwareSerial') { if (board === 'mega' && !LISTENS(n)) add(t.line, `SoftwareSerial cannot listen on pin ${n} of the Mega.`, 'Use Serial1, with TX on pin 18 and RX on pin 19. Or listen on pin 10, 11, 12, 13, 50, 51, 52 or 53.', `no pin change on ${n}`); return }
    if (!DIGITAL.includes(t.v) || (t.v === 'attach' && T[i - 1]?.v !== '.')) return
    if (n > LAST[board]) add(t.line, `the ${NAME[board]} board has no pin ${n}.`, board === 'nano' ? 'Use pins 2 to 13, or A0 to A5.' : 'Use pins 2 to 53, or A0 to A15.', `no pin ${n}`)
    else if (board === 'nano' && n >= 20) add(t.line, `pin A${n - first} can only measure.`, 'On a Nano, A6 and A7 work only with analogRead. Use another pin, like A5 or 2.', `analog only: A${n - first}`)
  })
  return out
}
