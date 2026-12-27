// Turns a teacher's own circuit into an ordinary lesson, so that steps, ticks, help and certificates work like everywhere else
import { type Project, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { isBoard, isBread } from '../parts/boards'
import { fromFile, toFile } from '../save/file'
import { MOST_FILE, type OwnCircuit } from '../share/own'
import type { Lesson, Step } from './types'
import { whatIsAt } from './where'

type Task = Extract<Step, { kind: 'build' }>['tasks'][number]
/** So many wires fit on the page as one step */
const AT_ONCE = 6

const low = (s: string) => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s
/** "the **green LED, long leg**", "**pin 13** on the board", "hole **a5**" */
function named(p: Project, r: Ref): string {
  const [id, pin] = splitRef(r), part = p.parts.find(x => x.id === id), def = part && PARTS[part.type], q = def?.pins.find(x => x.id === pin), at = whatIsAt(p, r)
  if (at) return `the **${at}**`
  if (!part || !def || !q) return `**${pin}**`
  if (q.hole) return `hole **${pin}**`
  if (isBoard(part.type)) return `**${/^\d+$/.test(q.name) ? `pin ${q.name}` : low(q.name)}** on the board`
  return `**${q.name}** of the ${low(def.name)}`
}
/** What stands on the card: up to two kinds of parts, without the board and the breadboard */
export function showsOf(p: Project): string[] {
  const all = [...new Set(p.parts.map(x => x.type))], known = all.filter(t => Object.hasOwn(PARTS, t)), parts = known.filter(t => !isBoard(t) && !isBread(t))
  return (parts.length ? parts.sort((a, b) => +(a === 'resistor') - +(b === 'resistor')) : known).slice(0, 2)
}

function make(c: OwnCircuit): Lesson | null {
  const r = c.file ? fromFile(c.file) : null; if (!r?.ok) return null
  const p = r.project, wires = c.build ? p.wires : [], steps: Step[] = []
  const tasks = wires.map((w): Task => ({ say: `Connect ${named(p, w.from)} to ${named(p, w.to)}.`, need: { joined: [w.from, w.to] }, from: { at: { ref: w.from }, say: 'Click here first' }, to: { at: { ref: w.to }, say: 'Then click here' }, wire: [w.from, w.to] }))
  for (let i = 0; i < tasks.length; i += AT_ONCE) steps.push({ kind: 'build', intro: i ? 'Now the next wires.' : 'The parts are already in their places. You make the wires, one by one.', tasks: tasks.slice(i, i + AT_ONCE) })
  steps.push({ kind: 'run', say: 'Everything is ready. Click **Run** and watch what happens.', then: 'It is running. Watch what happens.', until: { running: true }, point: { at: { el: 'run' }, say: 'Click Run' }, pass: 'It runs. Look closely: what does each part do?' })
  const goal = c.check && c.answer ? fromFile(c.answer) : null
  if (c.say) steps.push({ kind: 'task', say: c.say, ...(goal?.ok && { goal: { project: goal.project, ...(c.check!.text && { text: true as const }) } }) })
  return { id: c.id, kind: 'lesson', n: 99, title: c.title, about: 'A circuit from your teacher', shows: c.shows.filter(t => Object.hasOwn(PARTS, t)), teaches: [], start: { ...p, wires: c.build ? [] : p.wires, meta: { ...p.meta, title: c.title } }, steps }
}
const made = new Map<string, Lesson | null>()
/** The same lesson every time, as long as the circuit does not change */
export function ownLesson(c: OwnCircuit): Lesson | null {
  const key = JSON.stringify([c.id, c.title, c.say, !!c.build, c.file?.length ?? 0, c.check, !!c.answer]); if (!made.has(key)) made.set(key, make(c)); return made.get(key)!
}
/** The code prints something, so the printed text could count in a check */
export const prints = (p: Project) => /\bSerial\s*\.\s*print/.test(p.code[0]?.text ?? '')
export type Ready = { ok: true; title: string; file: string; shows: string[]; wires: number; parts: number } | { ok: false; why: string }
/** Can this file be used in a class? Says why not in plain words. */
export function readyForClass(text: string): Ready {
  const r = fromFile(text); if (!r.ok) return r
  const p = r.project
  if (r.newer || r.unknownParts.length) return { ok: false, why: `This Banao does not know everything in this circuit${r.unknownParts.length ? `: ${r.unknownParts.join(', ')}` : ''}. Reload the page to get the newest Banao, then try again.` }
  if (!p.parts.length) return { ok: false, why: 'This project is empty. Put parts on the workbench first, then come back.' }
  // Blocks go if they make the file too big: students get the code
  const small = (q: Project) => JSON.stringify(JSON.parse(toFile(q))); let file = small(p)
  if (file.length > MOST_FILE && p.blocks) { const { blocks: _, ...rest } = p; file = small(rest) }
  if (file.length > MOST_FILE) return { ok: false, why: 'This circuit is too big for a class. Make its code shorter, or take some parts away.' }
  return { ok: true, title: p.meta.title === 'Untitled project' ? '' : p.meta.title, file, shows: showsOf(p), wires: p.wires.length, parts: p.parts.length }
}
