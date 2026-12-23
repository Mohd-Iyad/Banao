import { RangeSet, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutterLineClass, type DecorationSet } from '@codemirror/view'
import type { Lit } from './runningLine'

export const showRunning = StateEffect.define<Lit>()
const NAMES = ['code-on', 'code-was1', 'code-was2', 'code-was3']
class Tint extends GutterMarker { constructor(override readonly elementClass: string) { super() } }
const gutters = NAMES.map(n => new Tint(n)), lines = NAMES.map(n => Decoration.line({ class: n }))

/** Tints the line that is running now, and more softly the ones before it */
export const runningTint = StateField.define<{ lines: DecorationSet; gutter: RangeSet<GutterMarker> }>({
  create: () => ({ lines: Decoration.none, gutter: RangeSet.empty }),
  update(value, tr) {
    if (tr.docChanged) value = { lines: value.lines.map(tr.changes), gutter: value.gutter.map(tr.changes) }
    for (const e of tr.effects) if (e.is(showRunning)) {
      const at = [e.value.line, ...e.value.trail].flatMap((l, i) => l !== null && l >= 1 && l <= tr.newDoc.lines ? [{ i, pos: tr.newDoc.line(l).from }] : [])
      value = { lines: Decoration.set(at.map(({ i, pos }) => lines[i].range(pos)), true), gutter: RangeSet.of(at.map(({ i, pos }) => gutters[i].range(pos)), true) }
    }
    return value
  },
  provide: f => [EditorView.decorations.from(f, v => v.lines), gutterLineClass.from(f, v => v.gutter)],
})
