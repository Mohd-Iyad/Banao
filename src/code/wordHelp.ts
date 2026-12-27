// One plain sentence about an Arduino word: when pointing at it, or when the cursor rests on it.
import { completionStatus } from '@codemirror/autocomplete'
import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { EditorView, ViewPlugin, closeHoverTooltips, hoverTooltip, showTooltip, type Tooltip, type ViewUpdate } from '@codemirror/view'
import { lang, project } from '../app/store'
import { pyWordAt } from '../python/words'
import { boardType } from '../parts/boards'
import { wordAt } from './suggest'
import type { Word } from './words'

const REST = 500
const box = (word: Word) => {
  const dom = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'); dom.className = 'code-help'
  b.textContent = word.word; p.textContent = word.help; dom.append(b, p)
  if (word.example) { const c = document.createElement('code'); c.textContent = word.example; dom.append(c) }
  return dom
}
type Tip = Tooltip & { word: Word }
const tipAt = (view: EditorView, pos: number): Tip | null => {
  const text = view.state.doc.toString(), at = lang.value === 'python' ? pyWordAt(text, pos) : wordAt(text, pos, boardType(project.value))
  return at && { pos: at.from, end: at.to, above: true, word: at.word, create: () => ({ dom: box(at.word) }) }
}

export const setHelp = StateEffect.define<Tip | null>()
const shown = StateField.define<Tip | null>({
  create: () => null,
  update(tip, tr) {
    if (tip && (tr.docChanged || (tr.selection && (tr.selection.main.head < tip.pos || tr.selection.main.head > tip.end!)))) tip = null
    for (const e of tr.effects) if (e.is(setHelp)) tip = e.value
    return tip
  },
  provide: f => showTooltip.from(f),
})
export const hasHelp = (view: EditorView) => view.state.field(shown) !== null

export const wordHelp = (speak: (text: string) => void): Extension => [
  shown,
  hoverTooltip((view, pos) => { const tip = tipAt(view, pos), old = view.state.field(shown); return old && old.pos === tip?.pos ? null : tip }, { hoverTime: 350 }),
  ViewPlugin.fromClass(class {
    timer = 0
    update(u: ViewUpdate) {
      if (!u.docChanged && !u.selectionSet && !u.focusChanged) return
      clearTimeout(this.timer); const { view } = u
      if (u.focusChanged && !view.hasFocus) { this.timer = window.setTimeout(() => { if (hasHelp(view)) view.dispatch({ effects: setHelp.of(null) }) }); return }
      if (u.docChanged || !u.selectionSet || !view.state.selection.main.empty) return
      this.timer = window.setTimeout(() => {
        if (!view.hasFocus || completionStatus(view.state) || hasHelp(view)) return
        const tip = tipAt(view, view.state.selection.main.head)
        if (tip) { view.dispatch({ effects: [closeHoverTooltips, setHelp.of(tip)] }); speak(`${tip.word.word}. ${tip.word.help}`) }
      }, REST)
    }
    destroy() { clearTimeout(this.timer) }
  }),
]
