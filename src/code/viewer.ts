// The code to look at, not to type in: what the blocks make
import { cppLanguage } from '@codemirror/lang-cpp'
import { syntaxHighlighting } from '@codemirror/language'
import { EditorState, RangeSet, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutterLineClass, lineNumbers, type DecorationSet } from '@codemirror/view'
import type { CodeProblem } from '../compiler/types'
import { colours } from './colours'
import { problemBoxes, showProblems } from './problemBoxes'
import type { Lit } from './runningLine'
import { runningTint, showRunning } from './runningTint'
import { difference } from './text'

const showMarked = StateEffect.define<number[]>()
class Tint extends GutterMarker { override readonly elementClass = 'code-picked' }
const tint = new Tint(), line = Decoration.line({ class: 'code-picked' })
/** The lines of the block that was clicked */
const marked = StateField.define<{ lines: DecorationSet; gutter: RangeSet<GutterMarker> }>({
  create: () => ({ lines: Decoration.none, gutter: RangeSet.empty }),
  update(value, tr) {
    if (tr.docChanged) value = { lines: value.lines.map(tr.changes), gutter: value.gutter.map(tr.changes) }
    for (const e of tr.effects) if (e.is(showMarked)) {
      const at = e.value.filter(l => l >= 1 && l <= tr.newDoc.lines).map(l => tr.newDoc.line(l).from)
      value = { lines: Decoration.set(at.map(a => line.range(a)), true), gutter: RangeSet.of(at.map(a => tint.range(a)), true) }
    }
    return value
  },
  provide: f => [EditorView.decorations.from(f, v => v.lines), gutterLineClass.from(f, v => v.gutter)],
})

export function createViewer(parent: HTMLElement, label: string) {
  const boxes = problemBoxes(null), view = new EditorView({ parent, state: EditorState.create({ extensions: [
    lineNumbers(), EditorState.readOnly.of(true), EditorView.editable.of(false), EditorState.tabSize.of(2), cppLanguage, syntaxHighlighting(colours), marked, boxes.extension, runningTint,
    EditorView.contentAttributes.of({ 'aria-label': label, 'aria-readonly': 'true', tabindex: '0' }),
  ] }) })
  void document.fonts?.ready.then(() => view.requestMeasure())
  /** Scrolls only if none of these lines can be seen */
  const show = (lines: number[]) => {
    const box = view.scrollDOM.getBoundingClientRect(), seen = lines.some(n => { const b = view.lineBlockAt(view.state.doc.line(n).from), top = view.documentTop + b.top; return top >= box.top - 2 && top + 20 <= box.bottom })
    return seen || !lines.length ? [] : [EditorView.scrollIntoView(view.state.doc.line(lines[0]).from, { y: 'start', yMargin: 26 })]
  }
  const inside = (lines: number[]) => lines.filter(l => l >= 1 && l <= view.state.doc.lines)
  return {
    text(text: string) { const now = view.state.doc.toString(); if (text === now) return; const d = difference(now, text); view.dispatch({ changes: { from: d.from, to: d.to, insert: d.insert } }) },
    /** `look`: the lines to scroll to, when they are not the same as the marked ones */
    mark(lines: number[], look = lines) { view.dispatch({ effects: [showMarked.of(lines), ...show(inside(look))] }) },
    problems(list: CodeProblem[]) { view.dispatch({ effects: [showProblems.of(list), ...(list.length ? show(inside([Math.min(...list.map(p => p.line))])) : [])] }) },
    running(lit: Lit, follow: boolean) { view.dispatch({ effects: [showRunning.of(lit), ...(follow && lit.line !== null ? show(inside([lit.line])) : [])] }) },
    destroy() { view.destroy() },
  }
}
export type Viewer = ReturnType<typeof createViewer>
