// Messages under the lines that have a problem. Editing the line takes its message away.
import { RangeSet, StateEffect, StateField, type ChangeDesc, type EditorState, type Text } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, WidgetType, gutterLineClass, type DecorationSet } from '@codemirror/view'
import type { CodeProblem } from '../compiler/types'

export const showProblems = StateEffect.define<CodeProblem[]>()
export type Fix = (view: EditorView, problem: CodeProblem) => void

interface Placed { problem: CodeProblem; at: number; fixAt: number | null }
const place = (doc: Text, problem: CodeProblem): Placed => {
  const { line, fix } = problem
  return { problem, at: doc.line(Math.max(1, Math.min(doc.lines, line))).from, fixAt: fix && fix.line >= 1 && fix.line <= doc.lines ? doc.line(fix.line).from : null }
}
/** The same problem after an edit, on its new line, or null if its line was edited */
function follow(p: Placed, old: Text, changes: ChangeDesc, doc: Text): Placed | null {
  let touched = false
  for (const at of [p.at, p.fixAt]) if (at !== null) { const { from, to } = old.lineAt(at); if (changes.touchesRange(from, to)) touched = true }
  if (touched) return null
  const at = changes.mapPos(p.at, 1), fixAt = p.fixAt === null ? null : changes.mapPos(p.fixAt, 1), line = doc.lineAt(at).number
  const fixLine = fixAt === null ? 0 : doc.lineAt(fixAt).number, { fix } = p.problem
  if (line === p.problem.line && (!fix || fixAt === null || fixLine === fix.line)) return { ...p, at, fixAt }
  return { problem: { ...p.problem, line, fix: fix && fixAt !== null ? { ...fix, line: fixLine } : undefined }, at, fixAt }
}

class Message extends WidgetType {
  constructor(readonly problem: CodeProblem, readonly fix: Fix | null) { super() }
  override eq(o: Message) { const a = this.problem, b = o.problem; return a === b || (a.line === b.line && a.title === b.title && a.help === b.help && a.raw === b.raw && a.fix?.text === b.fix?.text && a.fix?.line === b.fix?.line) }
  override get estimatedHeight() { return 110 }
  override ignoreEvent() { return true }
  override toDOM(view: EditorView) {
    const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e }
    const wrap = el('div', '', 'code-problem'), box = el('div', '', 'code-problem-box'), row = el('div', '', 'code-problem-row')
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', `Problem on line ${this.problem.line}`)
    box.append(el('b', this.problem.title), el('p', this.problem.help))
    const { fix } = this; if (this.problem.fix && fix) { const b = el('button', this.problem.fix.label, 'code-btn') as HTMLButtonElement; b.type = 'button'; b.onclick = () => fix(view, this.problem); row.append(b) }
    if (this.problem.raw) {
      const b = el('button', this.problem.raw.startsWith('Traceback') ? 'What Python said' : 'What the compiler said', 'code-link') as HTMLButtonElement, raw = el('pre', this.problem.raw); b.type = 'button'; raw.hidden = true; b.setAttribute('aria-expanded', 'false')
      b.onclick = () => { raw.hidden = !raw.hidden; b.setAttribute('aria-expanded', String(!raw.hidden)); view.requestMeasure() }
      row.append(b); box.append(row, raw)
    } else if (row.childElementCount) box.append(row)
    wrap.append(box)
    return wrap
  }
}

class Tint extends GutterMarker { constructor(override readonly elementClass: string) { super() } }
const BAD = new Tint('code-bad'), badLine = Decoration.line({ class: 'code-bad' })

interface Value { list: Placed[]; lines: DecorationSet; gutter: RangeSet<GutterMarker> }
const draw = (list: Placed[], doc: Text, fix: Fix | null): Value => {
  const sorted = [...list].sort((a, b) => a.at - b.at), starts = [...new Set(sorted.map(p => p.at))]
  return {
    list: sorted, gutter: RangeSet.of(starts.map(at => BAD.range(at))),
    lines: Decoration.set([...starts.map(at => badLine.range(at)), ...sorted.map(p => Decoration.widget({ widget: new Message(p.problem, fix), block: true, side: 1 }).range(doc.lineAt(p.at).to))], true),
  }
}

/** `fix`: null where the code cannot be changed, so there is no button for it */
export function problemBoxes(fix: Fix | null) {
  const field = StateField.define<Value>({
    create: s => draw([], s.doc, fix),
    update(value, tr) {
      let { list } = value
      if (tr.docChanged && list.length) list = list.map(p => follow(p, tr.startState.doc, tr.changes, tr.newDoc)).filter(p => p !== null)
      for (const e of tr.effects) if (e.is(showProblems)) list = e.value.map(p => place(tr.newDoc, p))
      return list === value.list ? value : draw(list, tr.newDoc, fix)
    },
    provide: f => [EditorView.decorations.from(f, v => v.lines), gutterLineClass.from(f, v => v.gutter)],
  })
  return { extension: field, list: (s: EditorState) => s.field(field).list.map(p => p.problem) }
}
